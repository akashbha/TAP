import test from 'node:test';
import assert from 'node:assert/strict';
import {connectDatabase} from '../server/db.mjs';
import {seedDemo} from '../server/seed.mjs';
import {importTracks} from '../server/import-cs-tracks.mjs';
import {workspace} from '../server/service.mjs';
import {studyRoute} from '../server/study.mjs';

test('course import is atomic and repeatable; references, questions and certificate requirements stay scoped',async()=>{
 const db=connectDatabase(':memory:');
 try{
  await seedDemo(db);
  assert.throws(()=>importTracks(db,'trainer','unknown-batch'));
  assert.equal(db.prepare('SELECT count(*) n FROM lecture_references').get().n,0);
  const ids=importTracks(db,'trainer','december');
  assert.equal(ids.length,3);
  assert.deepEqual(importTracks(db,'trainer','december'),[]);
  const learner=db.prepare("SELECT * FROM users WHERE id='trainee-akash'").get();
  const data=workspace(db,learner);
  for(const id of ids){
   const course=data.courses.find(c=>c.id===id);
   assert.equal(course.lessonItems.length,3);
   assert.ok(course.lessonItems.every(l=>l.lecture_url.startsWith('https://')&&l.provider&&!l.video_url&&l.content.includes('Practice')));
   assert.equal(data.assessments.find(a=>a.course_id===id).question_count,5);
   assert.equal(studyRoute(db,learner,'GET','/api/study',{},Date.now()).courses.find(c=>c.id===id).eligible,false);
  }
  const other=db.prepare("SELECT * FROM users WHERE id='trainee-omar'").get();
  assert.ok(workspace(db,other).courses.every(c=>!ids.includes(c.id)));
 }finally{db.close()}
});
