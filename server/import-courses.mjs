import {createHash} from 'node:crypto';
import {readdirSync,statSync,existsSync,realpathSync,readFileSync,writeFileSync} from 'node:fs';
import {join,relative,sep,dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {connectDatabase,transaction,audit} from './db.mjs';
import {requireValue} from './security.mjs';

const id=value=>'local-'+createHash('sha256').update(value).digest('hex').slice(0,24);
const sort=new Intl.Collator('en',{numeric:true,sensitivity:'base'}).compare;
const title=name=>name.replace(/^\d+[.\s_-]+/,'').replace(/\.(mp4|webm)$/i,'').trim();
const encodeRel=rel=>rel.split('/').map(encodeURIComponent).join('/');
const srtToVtt=text=>'WEBVTT\n\n'+text.replace(/^\uFEFF/,'').replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g,'$1.$2');

const groups=[
 {key:'docker-foundations',title:'Docker Foundations',art:'/assets/course-docker-foundations.svg',from:2,to:6,description:'Set up Docker, run containers, build images, work with persistent volumes and connect services with Compose.'},
 {key:'docker-swarm',title:'Docker Swarm & Registries',art:'/assets/course-docker-swarm.svg',from:7,to:11,description:'Orchestrate services with Swarm, manage their lifecycle and distribute images through container registries.'},
 {key:'kubernetes',title:'Kubernetes Essentials',art:'/assets/course-kubernetes.svg',from:12,to:17,description:'Understand Kubernetes, run your first pods, expose services and manage applications with declarative YAML.'},
 {key:'docker-advanced',title:'Docker Security & Advanced Topics',art:'/assets/course-docker-security.svg',from:18,to:22,description:'Explore Docker security, production practices, DevOps clips and practical Dockerfile and Compose reviews.'}
];

export function importLocalCourses(db,{root,ownerId,batchIds=[],baseUrl='',skipModules=[],convertVtt=false}){
 const folder=realpathSync(root);
 requireValue(statSync(folder).isDirectory(),400,'Choose the course folder.');
 const owner=db.prepare("SELECT id,role FROM users WHERE id=? AND active=1 AND role IN ('admin','trainer')").get(ownerId);
 requireValue(owner,400,'Choose an active course owner.');
 for(const batch of batchIds)requireValue(db.prepare('SELECT 1 FROM batches WHERE id=?').get(batch),400,'Batch not found.');

 let cleanBase='';
 if(baseUrl){
  const parsed=new URL(baseUrl);
  requireValue(['http:','https:'].includes(parsed.protocol),400,'Base URL must use HTTP or HTTPS.');
  cleanBase=baseUrl.replace(/\/+$/,'');
 }

 const skipped=new Set(skipModules.map(n=>Number(n)).filter(Number.isInteger));
 const modules=readdirSync(folder,{withFileTypes:true})
  .filter(d=>d.isDirectory()&&/^\d+\./.test(d.name)&&!skipped.has(parseInt(d.name,10)))
  .sort((a,b)=>sort(a.name,b.name));

 let count=0,bytes=0,chapters=0,vttConverted=0;
 const report=[];

 transaction(db,()=>{
  for(const group of groups){
   const selected=modules.filter(m=>{const n=parseInt(m.name,10);return n>=group.from&&n<=group.to});
   if(!selected.length)continue;
   const courseId=id('course:'+group.key);
   let lessonCount=0,moduleCount=0;
   db.prepare('INSERT OR IGNORE INTO courses(id,owner_id,title,category,description,image,color,published) VALUES(?,?,?,?,?,?,?,1)')
    .run(courseId,ownerId,group.title,'DevOps & cloud',group.description,group.art,group.key==='kubernetes'?'lavender':'lime');

   selected.forEach((dir,position)=>{
    const dirPath=join(folder,dir.name);
    const clips=readdirSync(dirPath,{withFileTypes:true}).filter(f=>f.isFile()&&/\.(mp4|webm)$/i.test(f.name)).sort((a,b)=>sort(a.name,b.name));
    if(!clips.length)return;
    const moduleId=id('module:'+dir.name);
    db.prepare('INSERT OR IGNORE INTO modules(id,course_id,title,position) VALUES(?,?,?,?)').run(moduleId,courseId,title(dir.name),position);
    moduleCount++;chapters++;

    clips.forEach((clip,index)=>{
     const clipPath=realpathSync(join(folder,dir.name,clip.name));
     requireValue(clipPath.startsWith(folder+sep),400,'A video resolves outside the selected folder.');
     const key=relative(folder,clipPath).replaceAll('\\','/');
     const lessonId=id('lesson:'+key);
     const assetId=id('media:'+key);
     const srtPath=clipPath.replace(/\.(mp4|webm)$/i,'.srt');
     const vttPath=clipPath.replace(/\.(mp4|webm)$/i,'.vtt');
     const size=statSync(clipPath).size;

     if(convertVtt&&existsSync(srtPath)&&!existsSync(vttPath)){
      writeFileSync(vttPath,srtToVtt(readFileSync(srtPath,'utf8')),'utf8');
      vttConverted++;
     }

     if(cleanBase){
      const videoHref=`${cleanBase}/${encodeRel(key)}`;
      const hasSub=existsSync(vttPath)||existsSync(srtPath);
      const vttKey=key.replace(/\.(mp4|webm)$/i,'.vtt');
      const subHref=hasSub?`${cleanBase}/${encodeRel(vttKey)}`:'';
      db.prepare(`
       INSERT INTO lessons(id,module_id,title,position,video_url,subtitle_url,content) VALUES(?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET video_url=excluded.video_url,subtitle_url=excluded.subtitle_url
      `).run(lessonId,moduleId,title(clip.name),index,videoHref,subHref,'Watch the lesson, save your notes, and mark it complete when you are ready to continue.');
      db.prepare('DELETE FROM media_assets WHERE lesson_id=?').run(lessonId);
     }else{
      db.prepare('INSERT OR IGNORE INTO lessons(id,module_id,title,position,video_url,subtitle_url,content) VALUES(?,?,?,?,?,?,?)')
       .run(lessonId,moduleId,title(clip.name),index,`/api/media/${assetId}`,'','Watch the lesson, save your notes, and mark it complete when you are ready to continue.');
      db.prepare('INSERT INTO media_assets(id,lesson_id,source_path,subtitle_path,mime_type,file_size,imported_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET source_path=excluded.source_path,subtitle_path=excluded.subtitle_path,file_size=excluded.file_size')
       .run(assetId,lessonId,clipPath,existsSync(srtPath)?srtPath:null,/\.webm$/i.test(clipPath)?'video/webm':'video/mp4',size,Date.now());
     }
     count++;lessonCount++;bytes+=size;
    });
   });
   for(const batch of batchIds)db.prepare('INSERT OR IGNORE INTO batch_courses(batch_id,course_id) VALUES(?,?)').run(batch,courseId);
   report.push({id:courseId,title:group.title,modules:moduleCount,lessons:lessonCount});
  }
  audit(db,owner,'media.imported','catalog',cleanBase?'remote-r2':'local-devops',{courses:report.length,modules:chapters,lessons:count,baseUrl:cleanBase||undefined});
 });
 return {courses:report,modules:chapters,lessons:count,bytes,vttConverted};
}

export function importR2Catalog(db,{baseUrl,ownerId,batchIds=[],catalogPath=resolve(dirname(fileURLToPath(import.meta.url)),'r2-catalog.json')}){
 const parsed=new URL(baseUrl);
 requireValue(['http:','https:'].includes(parsed.protocol),400,'R2_PUBLIC_URL must use HTTP or HTTPS.');
 const cleanBase=baseUrl.replace(/\/+$/,'');
 const owner=db.prepare("SELECT id,role FROM users WHERE id=? AND active=1 AND role IN ('admin','trainer')").get(ownerId);
 requireValue(owner,400,'Choose an active course owner.');
 for(const batch of batchIds)requireValue(db.prepare('SELECT 1 FROM batches WHERE id=?').get(batch),400,'Batch not found.');
 requireValue(existsSync(catalogPath),404,'R2 catalog manifest not found.');
 const catalog=JSON.parse(readFileSync(catalogPath,'utf8'));
 let lessons=0,modules=0;
 transaction(db,()=>{
  for(const course of catalog){
   db.prepare('INSERT OR IGNORE INTO courses(id,owner_id,title,category,description,image,color,published) VALUES(?,?,?,?,?,?,?,1)')
    .run(course.id,ownerId,course.title,course.category,course.description,course.image,course.color||'lime');
   for(const mod of course.modules){
    db.prepare('INSERT OR IGNORE INTO modules(id,course_id,title,position) VALUES(?,?,?,?)').run(mod.id,course.id,mod.title,mod.position);
    modules++;
    for(const les of mod.lessons){
     const videoHref=`${cleanBase}/${les.videoPath}`;
     const subHref=les.subtitlePath?`${cleanBase}/${les.subtitlePath}`:'';
     db.prepare(`
      INSERT INTO lessons(id,module_id,title,position,video_url,subtitle_url,content) VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET video_url=excluded.video_url,subtitle_url=excluded.subtitle_url
     `).run(les.id,mod.id,les.title,les.position,videoHref,subHref,les.content||'');
     lessons++;
    }
   }
   for(const batch of batchIds)db.prepare('INSERT OR IGNORE INTO batch_courses(batch_id,course_id) VALUES(?,?)').run(batch,course.id);
  }
  audit(db,owner,'media.imported','catalog','r2-manifest',{courses:catalog.length,modules,lessons,baseUrl:cleanBase});
 });
 return {courses:catalog.length,modules,lessons};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const args=process.argv.slice(2);
 const value=key=>{const idx=args.indexOf(key);return idx>=0?args[idx+1]:null};
 const root=value('--root');
 const ownerId=value('--owner');
 const batchIds=value('--batches')?value('--batches').split(',').filter(Boolean):[];
 const baseUrl=value('--base-url')||'';
 const skipModules=value('--skip')?value('--skip').split(',').filter(Boolean):[];
 const convertVtt=args.includes('--convert-vtt');
 requireValue(root&&ownerId,400,'Usage: node server/import-courses.mjs --root "C:\\Docker Course" --owner trainer --batches december [--base-url https://pub-xxxx.r2.dev] [--skip 19,20] [--convert-vtt]');
 const db=connectDatabase();
 try{
  console.log(JSON.stringify(importLocalCourses(db,{root,ownerId,batchIds,baseUrl,skipModules,convertVtt}),null,2));
 }finally{
  db.close();
 }
}
