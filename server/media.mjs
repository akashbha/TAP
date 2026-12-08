import {recordCoverage} from './learning-tools.mjs';
import {createReadStream} from 'node:fs';
import {readFile,stat} from 'node:fs/promises';
import {movieDuration} from './mp4-duration.mjs';
import {pipeline} from 'node:stream/promises';
import {courseAccess,role} from './service.mjs';
import {requireValue,HttpError} from './security.mjs';
export async function mediaRoute(db,{user,method,path,body,now}){
 let match;
 if((method==='PUT'||method==='GET')&&(match=path.match(/^\/api\/lessons\/([^/]+)\/watch$/))){
  role(user,'trainee');const lesson=db.prepare('SELECT m.course_id,l.video_url FROM lessons l JOIN modules m ON m.id=l.module_id WHERE l.id=?').get(match[1]);
  requireValue(lesson?.video_url,404,'Video unavailable.');courseAccess(db,user,lesson.course_id);
  const key=[user.id,match[1]];
  db.prepare('INSERT OR IGNORE INTO watch_credit VALUES(?,?,0,0,?)').run(...key,now);
  const row=db.prepare('SELECT * FROM watch_credit WHERE user_id=? AND lesson_id=?').get(...key);
  if(method==='GET')return {status:200,body:{frontier:row.frontier}};
  const {frontier,duration}=body;
  if(!row.duration){const asset=db.prepare('SELECT source_path FROM media_assets WHERE lesson_id=?').get(match[1]);if(asset){const actual=await movieDuration(asset.source_path).catch(()=>null);requireValue(actual&&Math.abs(actual-duration)<.5,409,'The local video duration could not be verified.');}}
  requireValue(Number.isFinite(duration)&&duration>0&&duration<=86400&&Number.isFinite(frontier)&&frontier>=0&&frontier<=duration+.05,400,'Invalid video coverage.');
  requireValue(!row.duration||Math.abs(row.duration-duration)<.25,409,'Video duration changed. Reload the lesson.');
  requireValue(frontier<=row.frontier+Math.min(40,(now-row.updated)/1000*2+.5),409,'Play the video from the last watched point.');
  db.prepare('UPDATE watch_credit SET frontier=max(frontier,?),duration=?,updated=? WHERE user_id=? AND lesson_id=?').run(frontier,duration,now,...key);
  return {status:200,body:{frontier:Math.max(row.frontier,frontier)}};
 }
 if(['GET','HEAD'].includes(method)&&(match=path.match(/^\/api\/media\/([a-zA-Z0-9-]+)(\/captions\.vtt)?$/))){
  const asset=db.prepare('SELECT a.*,m.course_id FROM media_assets a JOIN lessons l ON l.id=a.lesson_id JOIN modules m ON m.id=l.module_id WHERE a.id=?').get(match[1]);requireValue(asset,404,'Video not found.');courseAccess(db,user,asset.course_id);
  if(match[2]){requireValue(asset.subtitle_path,404,'Captions are not available.');let text;try{text=await readFile(asset.subtitle_path,'utf8')}catch{throw new HttpError(404,'Caption file is unavailable.')}return {status:200,body:'WEBVTT\n\n'+text.replace(/^\uFEFF/,'').replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g,'$1.$2'),headers:{'Content-Type':'text/vtt; charset=utf-8'}};}
  return {status:200,body:null,stream:{path:asset.source_path,type:asset.mime_type}};
 }
 if(method==='PUT'&&(match=path.match(/^\/api\/lessons\/([^/]+)\/playback$/))){role(user,'trainee');const lesson=db.prepare('SELECT l.id,l.video_url,m.course_id FROM lessons l JOIN modules m ON m.id=l.module_id WHERE l.id=?').get(match[1]);requireValue(lesson,404,'Lesson not found.');courseAccess(db,user,lesson.course_id);
  const position=body.position,duration=body.duration;requireValue(Number.isFinite(position)&&Number.isFinite(duration)&&position>=0&&duration>0&&duration<=86400&&position<=duration+1,400,'Send a valid playback position and duration.');
  recordCoverage(db,user.id,lesson,duration,body.ranges);
  db.prepare('INSERT INTO lesson_playback(user_id,lesson_id,position_seconds,duration_seconds,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id,lesson_id) DO UPDATE SET position_seconds=excluded.position_seconds,duration_seconds=excluded.duration_seconds,updated_at=excluded.updated_at').run(user.id,lesson.id,Math.min(position,duration),duration,now);return {status:200,body:{ok:true}};
 }
 return null;
}
export function byteRange(header,size){
 if(!header)return null;const match=/^bytes=(\d*)-(\d*)$/.exec(header);if(!match||!size||(!match[1]&&!match[2]))return false;
 let start,end;
 if(!match[1]){const suffix=Number(match[2]);if(!Number.isSafeInteger(suffix)||suffix<=0)return false;start=Math.max(0,size-suffix);end=size-1;}
 else{start=Number(match[1]);end=match[2]?Math.min(Number(match[2]),size-1):size-1;}
 return Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&start<size&&end>=start?{start,end}:false;
}
export async function streamMedia(req,res,stream,headers={}){
 let info;try{info=await stat(stream.path)}catch{throw new HttpError(404,'This video file is unavailable. Check the local course folder.');}requireValue(info.isFile(),404,'Video file is unavailable.');
 const range=byteRange(req.headers.range,info.size),common={...headers,'Content-Type':stream.type,'Accept-Ranges':'bytes','Cache-Control':'private, no-store'};
 if(range===false){res.writeHead(416,{...common,'Content-Range':`bytes */${info.size}`,'Content-Length':0});res.end();return;}
 const start=range?.start??0,end=range?.end??info.size-1,length=range?end-start+1:info.size;
 res.writeHead(range?206:200,{...common,'Content-Length':length,...(range?{'Content-Range':`bytes ${start}-${end}/${info.size}`}:{})});
 if(req.method==='HEAD'||!length){res.end();return;}
 try{await pipeline(createReadStream(stream.path,{start,end}),res)}catch(error){if(!['ERR_STREAM_PREMATURE_CLOSE','ECONNRESET','ERR_STREAM_DESTROYED'].includes(error.code))throw error;}
}
