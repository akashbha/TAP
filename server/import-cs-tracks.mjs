import {pathToFileURL} from 'node:url';
import {tracks} from './cs-tracks.mjs';
import {connectDatabase,transaction} from './db.mjs';

export function importTracks(db,owner,batch){
 return transaction(db,()=>{
  const result=[];
  for(const track of tracks){
   const id='learnspace-cs-'+track.key;
   if(db.prepare('SELECT 1 FROM courses WHERE id=?').get(id))continue;
   if(!db.prepare("SELECT 1 FROM users WHERE id=? AND active=1 AND role IN ('trainer','admin')").get(owner))throw Error('Choose an active trainer or administrator as the course owner.');
   const image=track.art.startsWith('/assets/')?track.art:'/assets/course-'+track.art+'.webp';
   db.prepare('INSERT INTO courses(id,owner_id,title,category,description,image,color,published) VALUES(?,?,?,?,?,?,?,1)').run(id,owner,track.title,track.category,track.description,image,track.color);
   for(const [i,[title,notes,exercise,lecture,url]] of track.lessons.entries()){
    const module=id+'-module-'+(i+1),lesson=id+'-lesson-'+(i+1);
    db.prepare('INSERT INTO modules VALUES(?,?,?,?)').run(module,id,title,i);
    db.prepare('INSERT INTO lessons(id,module_id,title,position,content) VALUES(?,?,?,0,?)').run(lesson,module,title,notes+'\n\nPractice\n'+exercise+'\n\nSave your solution in the Notes tab.');
    db.prepare('INSERT INTO lecture_references VALUES(?,?,?,?,?)').run(lesson,track.provider,lecture,url,track.source);
   }
   const checkpoint=id+'-checkpoint';
   db.prepare('INSERT INTO assessments VALUES(?,?,?,?,80,1)').run(checkpoint,id,owner,track.title+' checkpoint');
   for(const [i,[prompt,options,answer,explanation]] of track.questions.entries())
    db.prepare('INSERT INTO questions VALUES(?,?,?,?,?,?,?)').run(checkpoint+'-'+i,checkpoint,i,prompt,JSON.stringify(options),answer,explanation);
   if(batch)db.prepare('INSERT INTO batch_courses VALUES(?,?)').run(batch,id);
   result.push(id);
  }
  return result;
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [owner,batch]=process.argv.slice(2);if(!owner)throw Error('Usage: node server/import-cs-tracks.mjs OWNER_ID [BATCH_ID]');
 const db=connectDatabase();try{console.log('Courses added:',importTracks(db,owner,batch).length)}finally{db.close()}
}
