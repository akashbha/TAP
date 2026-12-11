import {createHash} from 'node:crypto';
import {readdirSync,statSync,existsSync,realpathSync} from 'node:fs';
import {resolve,join,basename,relative,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {connectDatabase,transaction,audit} from './db.mjs';
import {requireValue} from './security.mjs';
const id=value=>'local-'+createHash('sha256').update(value).digest('hex').slice(0,24);
const sort=new Intl.Collator('en',{numeric:true,sensitivity:'base'}).compare;
const title=name=>name.replace(/^\d+[.\s_-]+/,'').replace(/\.(mp4|webm)$/i,'').trim();
const groups=[{key:'docker-foundations',title:'Docker Foundations',art:'/assets/course-docker-foundations.svg',from:2,to:6,description:'Set up Docker, run containers, build images, work with persistent volumes and connect services with Compose.'},{key:'docker-swarm',title:'Docker Swarm & Registries',art:'/assets/course-docker-swarm.svg',from:7,to:11,description:'Orchestrate services with Swarm, manage their lifecycle and distribute images through container registries.'},{key:'kubernetes',title:'Kubernetes Essentials',art:'/assets/course-kubernetes.svg',from:12,to:17,description:'Understand Kubernetes, run your first pods, expose services and manage applications with declarative YAML.'},{key:'docker-advanced',title:'Docker Security & Advanced Topics',art:'/assets/course-docker-security.svg',from:18,to:22,description:'Explore Docker security, production practices, DevOps clips and practical Dockerfile and Compose reviews.'}];
export function importLocalCourses(db,{root,ownerId,batchIds=[]}){
 const folder=realpathSync(root);requireValue(statSync(folder).isDirectory(),400,'Choose the course folder.');const owner=db.prepare("SELECT id,role FROM users WHERE id=? AND active=1 AND role IN ('admin','trainer')").get(ownerId);requireValue(owner,400,'Choose an active course owner.');
 for(const batch of batchIds)requireValue(db.prepare('SELECT 1 FROM batches WHERE id=?').get(batch),400,'Batch not found.');
 const modules=readdirSync(folder,{withFileTypes:true}).filter(d=>d.isDirectory()&&/^\d+\./.test(d.name)).sort((a,b)=>sort(a.name,b.name));let count=0,bytes=0,chapters=0;const report=[];
 transaction(db,()=>{for(const group of groups){
  const selected=modules.filter(m=>{const n=parseInt(m.name);return n>=group.from&&n<=group.to});if(!selected.length)continue;const courseId=id('course:'+group.key);let lessonCount=0,moduleCount=0;
  db.prepare('INSERT OR IGNORE INTO courses(id,owner_id,title,category,description,image,color,published) VALUES(?,?,?,?,?,?,?,1)').run(courseId,ownerId,group.title,'DevOps & cloud',group.description,group.art,group.key==='kubernetes'?'lavender':'lime');
  selected.forEach((dir,position)=>{const path=join(folder,dir.name),clips=readdirSync(path,{withFileTypes:true}).filter(f=>f.isFile()&&/\.(mp4|webm)$/i.test(f.name)).sort((a,b)=>sort(a.name,b.name));if(!clips.length)return;const moduleId=id('module:'+dir.name);db.prepare('INSERT OR IGNORE INTO modules(id,course_id,title,position) VALUES(?,?,?,?)').run(moduleId,courseId,title(dir.name),position);moduleCount++;chapters++;
   clips.forEach((clip,index)=>{const path=realpathSync(join(folder,dir.name,clip.name));requireValue(path.startsWith(folder+sep),400,'A video resolves outside the selected folder.');const key=relative(folder,path).replaceAll('\\','/'),lessonId=id('lesson:'+key),assetId=id('media:'+key),subtitle=path.replace(/\.(mp4|webm)$/i,'.srt'),size=statSync(path).size;
    db.prepare('INSERT OR IGNORE INTO lessons(id,module_id,title,position,video_url,content) VALUES(?,?,?,?,?,?)').run(lessonId,moduleId,title(clip.name),index,`/api/media/${assetId}`,'Watch the lesson, save your notes, and mark it complete when you are ready to continue.');
    db.prepare('INSERT INTO media_assets(id,lesson_id,source_path,subtitle_path,mime_type,file_size,imported_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET source_path=excluded.source_path,subtitle_path=excluded.subtitle_path,file_size=excluded.file_size').run(assetId,lessonId,path,existsSync(subtitle)?subtitle:null,/\.webm$/i.test(path)?'video/webm':'video/mp4',size,Date.now());count++;lessonCount++;bytes+=size;
   });
  });for(const batch of batchIds)db.prepare('INSERT OR IGNORE INTO batch_courses(batch_id,course_id) VALUES(?,?)').run(batch,courseId);report.push({id:courseId,title:group.title,modules:moduleCount,lessons:lessonCount});
 }audit(db,owner,'media.imported','catalog','local-devops',{courses:report.length,modules:chapters,lessons:count});});
 return {courses:report,modules:chapters,lessons:count,bytes};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const args=process.argv.slice(2),value=key=>args[args.indexOf(key)+1],root=args.includes('--root')?value('--root'):null,ownerId=args.includes('--owner')?value('--owner'):null,batchIds=args.includes('--batches')?value('--batches').split(',').filter(Boolean):[];requireValue(root&&ownerId,400,'Usage: node server/import-courses.mjs --root "C:\\Docker Course" --owner trainer --batches december');const db=connectDatabase();try{console.log(JSON.stringify(importLocalCourses(db,{root,ownerId,batchIds}),null,2))}finally{db.close()}}
