import {readFile} from 'node:fs/promises';
import {userCourses} from './service.mjs';
import {string} from './security.mjs';
const ignored=new Set('what are does how can could you teach explain about the and from this lesson course please tell why when where with would should into how do for'.split(' '));
export async function lessonAnswer(db,user,question){
 const terms=[...new Set(string(question,'Question',{max:400}).toLowerCase().match(/[a-z0-9]+/g)||[])].filter(w=>w.length>1&&!ignored.has(w));
 const score=text=>terms.reduce((n,w)=>n+(text.toLowerCase().includes(w)?1:0),0);
 const candidates=userCourses(db,user).flatMap(c=>c.lessonItems.map(l=>({lesson:l,course:c.title,rank:score(l.title)*4+score(l.content||'')+score(c.title)}))).filter(v=>v.rank).sort((a,b)=>b.rank-a.rank);
 const top=candidates[0];if(!top)return {answer:'I couldn’t find a matching lesson in your assigned material. Try the module title or ask your trainer in Messages.'};
 const l=top.lesson,source=top.course+' / '+l.title;
 const asset=db.prepare('SELECT subtitle_path FROM media_assets WHERE lesson_id=?').get(l.id);
 if(asset?.subtitle_path){
  const captions=await readFile(asset.subtitle_path,'utf8').catch(()=>'');
  const cues=captions.trim().split(/\r?\n\s*\r?\n/).map(block=>{const lines=block.split(/\r?\n/),pos=lines.findIndex(line=>line.includes('-->'));return {at:lines[pos]?.split(',')[0],text:lines.slice(pos+1).join(' ').replace(/<[^>]*>/g,'')}}).filter(v=>v.at&&v.text);
  if(cues.length){const best=cues.reduce((b,c,i)=>score(c.text)>score(cues[b].text)?i:b,0);return {answer:source+' · '+cues[best].at+'\nFrom the lesson captions: '+cues.slice(best,best+5).map(c=>c.text).join(' ').slice(0,800)}}
 }
 return {answer:source+'\n'+(l.content?.slice(0,800)||'Open the video lesson for the trainer’s explanation.')};
}
