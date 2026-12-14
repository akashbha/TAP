import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
import {connectDatabase} from '../server/db.mjs';
import {seedDemo,demoPassword} from '../server/seed.mjs';
import {importLocalCourses,importR2Catalog} from '../server/import-courses.mjs';
import {byteRange} from '../server/media.mjs';
import {createApi} from '../server/api.mjs';
import {createHttpServer} from '../server/index.mjs';
async function fixture(){const root=mkdtempSync(join(tmpdir(),'learnspace-media-')),dir=join(root,'2. Docker setup');mkdirSync(dir);writeFileSync(join(dir,'10. Last lesson.mp4'),'0123456789abcdef');writeFileSync(join(dir,'2. First lesson.mp4'),'fedcba9876543210');writeFileSync(join(dir,'2. First lesson.srt'),'1\n00:00:01,000 --> 00:00:03,000\nWelcome to Docker.\n');const db=connectDatabase(':memory:');await seedDemo(db);const report=importLocalCourses(db,{root,ownerId:'trainer',batchIds:['december']}),dispatch=createApi(db);
 const login=async name=>{const r=await dispatch({method:'POST',path:'/api/auth/login',headers:{'content-type':'application/json'},body:{email:name+'@learnspace.local',password:demoPassword}});return {cookie:r.headers['Set-Cookie'].split(';')[0],'x-csrf-token':r.body.csrf,'content-type':'application/json'}};
 const trainee=await login('trainee'),other=await login('omar'),trainer=await login('trainer');const call=(auth,method,path,body={})=>dispatch({method,path,headers:auth,body});
 return {root,db,report,dispatch,trainee,other,trainer,call,cleanup(){db.close();assert.ok(resolve(root).startsWith(resolve(tmpdir())+sep));rmSync(root,{recursive:true,force:true})}};
}
test('local import preserves natural lesson order and is idempotent without exposing source paths',async()=>{const f=await fixture();try{assert.equal(f.report.lessons,2);assert.equal(f.report.modules,1);assert.equal(importLocalCourses(f.db,{root:f.root,ownerId:'trainer',batchIds:['december']}).lessons,2);assert.equal(f.db.prepare('SELECT COUNT(*) n FROM media_assets').get().n,2);
 const data=(await f.call(f.trainee,'GET','/api/workspace')).body,course=data.courses.find(c=>c.title==='Docker Foundations');assert.deepEqual(course.lessonItems.map(l=>l.title),['First lesson','Last lesson']);assert.ok(course.lessonItems[0].subtitle_url.endsWith('/captions.vtt'));assert.equal(course.lessonItems[0].localMedia,true);assert.ok(!JSON.stringify(data).includes('source_path'));assert.ok(!JSON.stringify(data).includes(f.root));assert.ok(!(await f.call(f.other,'GET','/api/workspace')).body.courses.some(c=>c.id===course.id));
}finally{f.cleanup()}});
test('byte range parsing supports seek and suffix requests and rejects invalid or multipart ranges',()=>{assert.deepEqual(byteRange('bytes=2-5',16),{start:2,end:5});assert.deepEqual(byteRange('bytes=12-',16),{start:12,end:15});assert.deepEqual(byteRange('bytes=-4',16),{start:12,end:15});assert.deepEqual(byteRange('bytes=0-100',16),{start:0,end:15});for(const value of ['bytes=20-','bytes=8-2','bytes=0-1,3-4','bytes=-0','nonsense','bytes=-'])assert.equal(byteRange(value,16),false);assert.equal(byteRange(null,16),null)});
test('authenticated HTTP media supports range, HEAD, captions and enrollment checks',async()=>{const f=await fixture(),server=createHttpServer(f.dispatch);await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,asset=f.db.prepare('SELECT id FROM media_assets ORDER BY id LIMIT 1').get(),video='/api/media/'+asset.id,request=(path,options={})=>fetch(base+path,{...options,signal:AbortSignal.timeout(3000)});try{
 assert.equal((await request(video)).status,401);assert.equal((await request(video,{headers:f.other})).status,403);const head=await request(video,{method:'HEAD',headers:f.trainee});assert.equal(head.status,200);assert.equal(head.headers.get('content-length'),'16');assert.equal(head.headers.get('accept-ranges'),'bytes');assert.equal(await head.text(),'');
 const partial=await request(video,{headers:{...f.trainee,range:'bytes=2-5'}});assert.equal(partial.status,206);assert.equal(partial.headers.get('content-range'),'bytes 2-5/16');assert.equal((await partial.arrayBuffer()).byteLength,4);assert.match(partial.headers.get('cache-control'),/private/);
 assert.equal((await request(video,{headers:{...f.trainee,range:'bytes=200-'}})).status,416);
 const captionAsset=f.db.prepare('SELECT id FROM media_assets WHERE subtitle_path IS NOT NULL').get(),captions=await request('/api/media/'+captionAsset.id+'/captions.vtt',{headers:f.trainee});assert.equal(captions.status,200);const text=await captions.text();assert.match(text,/^WEBVTT/);assert.match(text,/00:00:01\.000 --> 00:00:03\.000/);assert.match(text,/Welcome to Docker/);
}finally{server.closeAllConnections();await new Promise(r=>server.close(r));f.cleanup()}});
test('playback is private, scoped, validated and independent from lesson completion',async()=>{const f=await fixture();try{const asset=f.db.prepare('SELECT lesson_id FROM media_assets LIMIT 1').get(),url='/api/lessons/'+asset.lesson_id+'/playback';assert.equal((await f.call(f.trainee,'PUT',url,{position:12.5,duration:120})).status,200);assert.equal((await f.call(f.other,'PUT',url,{position:12,duration:120})).status,403);assert.equal((await f.call(f.trainer,'PUT',url,{position:12,duration:120})).status,403);assert.equal((await f.call(f.trainee,'PUT',url,{position:130,duration:120})).status,400);const data=(await f.call(f.trainee,'GET','/api/workspace')).body;assert.equal(data.playback[asset.lesson_id].position,12.5);assert.equal(f.db.prepare('SELECT COUNT(*) n FROM completions WHERE lesson_id=?').get(asset.lesson_id).n,0);assert.ok(!(await f.call(f.other,'GET','/api/workspace')).body.playback[asset.lesson_id]);
}finally{f.cleanup()}});

test('trainer edits imported lesson content while preserving its protected media source',async()=>{const f=await fixture();try{const asset=f.db.prepare('SELECT id,lesson_id FROM media_assets LIMIT 1').get(),path='/api/lessons/'+asset.lesson_id,videoUrl='/api/media/'+asset.id;assert.equal((await f.call(f.trainer,'PUT',path,{title:'Docker practice preparation',videoUrl,content:'Review the setup requirements, then watch the video.'})).status,200);const row=f.db.prepare('SELECT title,video_url FROM lessons WHERE id=?').get(asset.lesson_id);assert.equal(row.title,'Docker practice preparation');assert.equal(row.video_url,videoUrl);assert.equal((await f.call(f.trainer,'PUT',path,{title:'Bad source',videoUrl:'file:///C:/private.mp4',content:'no'})).status,400);assert.equal(f.db.prepare('SELECT title FROM lessons WHERE id=?').get(asset.lesson_id).title,'Docker practice preparation');}finally{f.cleanup()}});

test('remote R2 import converts SRT to VTT, respects skipModules, and persists HTTP subtitle_url',async()=>{
 const f=await fixture();
 try{
  const report=importLocalCourses(f.db,{root:f.root,ownerId:'trainer',batchIds:['december'],baseUrl:'https://pub-demo.r2.dev',skipModules:[19,20],convertVtt:true});
  assert.ok(report.lessons>=1);
  assert.ok(report.vttConverted>=1);
  const lessons=f.db.prepare("SELECT video_url,subtitle_url FROM lessons WHERE video_url LIKE 'https://pub-demo.r2.dev/%'").all();
  assert.ok(lessons.length>=1);
  assert.match(lessons[0].video_url,/\.mp4$/);
  assert.match(lessons[0].subtitle_url,/^https:\/\/pub-demo\.r2\.dev\/.*\.vtt$/);
  const w=await f.call(f.trainer,'GET','/api/workspace');
  const firstLesson=w.body.courses.flatMap(c=>c.lessonItems).find(l=>l.video_url===lessons[0].video_url);
  assert.equal(firstLesson.subtitle_url,lessons[0].subtitle_url);
  assert.equal((await f.call(f.trainer,'PUT','/api/lessons/'+firstLesson.id,{title:firstLesson.title,videoUrl:firstLesson.video_url,subtitleUrl:'https://cdn.example.com/custom.vtt',content:'Updated'})).status,200);
  assert.equal((await f.call(f.trainer,'PUT','/api/lessons/'+firstLesson.id,{title:firstLesson.title,videoUrl:firstLesson.video_url,subtitleUrl:'javascript:alert(1)',content:'Bad'})).status,400);
 }finally{f.cleanup()}
});

test('importR2Catalog populates published R2 courses, videos, and VTT subtitles without local media files',async()=>{
 const db=connectDatabase(':memory:');
 try{
  await seedDemo(db);
  const report=importR2Catalog(db,{baseUrl:'https://pub-0ba9841285ff4a6e9e663febfd599df6.r2.dev',ownerId:'trainer',batchIds:['december']});
  assert.equal(report.courses,4);
  assert.equal(report.lessons,121);
  const row=db.prepare("SELECT video_url,subtitle_url FROM lessons WHERE video_url LIKE 'https://pub-0ba9841285ff4a6e9e663febfd599df6.r2.dev/%' LIMIT 1").get();
  assert.ok(row.video_url.endsWith('.mp4'));
  assert.ok(row.subtitle_url.endsWith('.vtt'));
 }finally{db.close()}
});
