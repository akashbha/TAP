import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,sep,basename} from 'node:path';
import {connectDatabase} from '../server/db.mjs';
import {seedDemo,demoPassword} from '../server/seed.mjs';
import {createApi} from '../server/api.mjs';
import {createHttpServer,resolveDemoMode} from '../server/index.mjs';

async function fixture(){const db=connectDatabase(':memory:');await seedDemo(db);let time=Date.now();const dispatch=createApi(db,{clock:()=>time});
 async function login(email){const r=await dispatch({method:'POST',path:'/api/auth/login',headers:{'content-type':'application/json'},body:{email,password:demoPassword}});assert.equal(r.status,200);return {cookie:r.headers['Set-Cookie'].split(';')[0],'x-csrf-token':r.body.csrf,'content-type':'application/json'}}
 const admin=await login('admin@learnspace.local'),trainer=await login('trainer@learnspace.local'),trainee=await login('trainee@learnspace.local'),other=await login('omar@learnspace.local');
 const request=(who,method,path,body={})=>dispatch({method,path,headers:who??{},body});
 return {db,dispatch,request,admin,trainer,trainee,other,advance:ms=>{time+=ms}};
}
test('anonymous access, CSRF and cross-origin writes are refused',async()=>{const f=await fixture();try{
 assert.equal((await f.request(null,'GET','/api/workspace')).status,401);
 assert.equal((await f.request({...f.admin,'x-csrf-token':''},'POST','/api/batches',{name:'x'})).status,403);
 assert.equal((await f.request({...f.admin,origin:'https://evil.example',host:'localhost:4173'},'POST','/api/batches',{})).status,403);
 assert.equal((await f.request(f.trainee,'POST','/api/users',{})).status,403);
}finally{f.db.close()}});
test('role dashboards contain only allowed data and never send answer keys to trainees',async()=>{const f=await fixture();try{
 const admin=(await f.request(f.admin,'GET','/api/workspace')).body,trainer=(await f.request(f.trainer,'GET','/api/workspace')).body,trainee=(await f.request(f.trainee,'GET','/api/workspace')).body;
 assert.equal(admin.batches.length,2);assert.equal(trainer.batches.length,1);assert.equal(trainer.learners.length,6);assert.ok(!trainer.users);assert.ok(!trainer.audit);
 assert.equal(trainee.progress.data,7);assert.equal(trainee.attempts.length,3);assert.ok(!JSON.stringify(trainee).includes('correct_index'));assert.ok(!trainee.assessments[0].questions);assert.ok(!JSON.stringify(trainee).includes('password_hash'));
 assert.equal((await f.request(f.trainer,'GET','/api/reports/attempts.csv?batchId=january')).status,403);
 assert.equal((await f.request(f.other,'POST','/api/assessments/data-checkpoint/start')).status,403);
}finally{f.db.close()}});
test('server grades answers, ignores forged scores and refuses duplicate or foreign submissions',async()=>{const f=await fixture();try{
 const started=await f.request(f.trainee,'POST','/api/assessments/data-checkpoint/start');assert.equal(started.status,201);assert.equal(started.body.questions.length,10);assert.ok(!JSON.stringify(started.body).includes('correctIndex'));
 assert.equal((await f.request(f.trainee,'GET',`/api/attempts/${started.body.id}`)).status,409);
 assert.equal((await f.request(f.other,'POST',`/api/attempts/${started.body.id}/submit`,{answers:[]})).status,403);
 assert.equal((await f.request(f.trainee,'POST',`/api/attempts/${started.body.id}/submit`,{answers:[0]})).status,400);
 f.advance(75000);const answers=f.db.prepare('SELECT correct_index FROM questions ORDER BY position').all().map(q=>q.correct_index);answers[0]=(answers[0]+1)%4;
 const result=await f.request(f.trainee,'POST',`/api/attempts/${started.body.id}/submit`,{answers,score:100,errors:0,seconds:1});assert.equal(result.status,200);assert.equal(result.body.score,90);assert.equal(result.body.errors,1);assert.equal(result.body.seconds,75);assert.equal(result.body.questions[0].correctIndex,1);
 assert.equal((await f.request(f.trainee,'POST',`/api/attempts/${started.body.id}/submit`,{answers})).status,409);
}finally{f.db.close()}});
test('lesson completion is ordered, idempotent and notes are per user and lesson',async()=>{const f=await fixture();try{
 const w=(await f.request(f.trainee,'GET','/api/workspace')).body,lessons=w.courses.find(c=>c.id==='data').lessonItems;
 assert.equal((await f.request(f.trainee,'POST',`/api/lessons/${lessons[9].id}/complete`)).status,409);
 const video='/api/lessons/'+lessons[7].id;
 assert.equal((await f.request(f.trainee,'POST',video+'/complete')).status,409);
 await f.request(f.trainee,'GET',video+'/watch');
 assert.equal((await f.request(f.trainee,'PUT',video+'/watch',{duration:20,frontier:20})).status,409);
 f.advance(20000);
 assert.equal((await f.request(f.trainee,'PUT',video+'/watch',{duration:20,frontier:20})).status,200);
 assert.equal((await f.request(f.trainee,'POST',video+'/complete')).status,200);
 await f.request(f.trainee,'POST',`/api/lessons/${lessons[7].id}/complete`);
 assert.equal((await f.request(f.trainee,'GET','/api/workspace')).body.progress.data,8);
 await f.request(f.trainee,'PUT',`/api/lessons/${lessons[7].id}/notes`,{content:'Check the source date format.'});
 const refreshed=(await f.request(f.trainee,'GET','/api/workspace')).body;assert.equal(refreshed.notes[lessons[7].id],'Check the source date format.');assert.equal(Object.keys((await f.request(f.other,'GET','/api/workspace')).body.notes).length,0);
}finally{f.db.close()}});
test('study tools preserve enrollment scope, elapsed focus time, feedback and sign-outs',async()=>{
 const f=await fixture();
 try{
  const study=(who,method='GET',suffix='',body)=>f.request(who,method,'/api/study'+suffix,body);
  const learner=(await study(f.trainee)).body;
  assert.equal(learner.boards.length,1);
  assert.equal(learner.boards[0].entries.length,6);
  const session=(await study(f.trainee,'POST','/focus',{})).body;
  f.advance(5000);
  assert.equal((await study(f.trainee,'POST','/focus',{id:session.id,seconds:15})).body.seconds,5);
  const fresh=(await study(f.trainee,'POST','/focus',{target:1500,reset:true})).body;
  assert.notEqual(fresh.id,session.id);assert.equal(fresh.seconds,0);
  assert.equal((await study(f.other,'POST','/focus',{id:session.id,seconds:10})).status,404);
  assert.equal((await study(f.trainee,'POST','/certificate',{course:'data'})).status,409);
  assert.equal((await study(f.trainee,'POST','/feedback',{course:'data',rating:4,comment:'Useful labs'})).status,200);
  assert.equal((await study(f.trainer)).body.feedback[0].comment,'Useful labs');
  assert.equal((await study(f.other,'POST','/feedback',{course:'data',rating:4,comment:''})).status,403);
  f.db.prepare("UPDATE batches SET starts_on='2099-01-01' WHERE id='january'").run();
  assert.ok((await f.request(null,'GET','/api/discovery')).body.batches.some(b=>b.id==='january'));
  assert.equal((await study(f.trainee,'POST','/request',{batch:'january'})).body.status,'pending');
  const r=(await study(f.admin)).body.requests[0];
  assert.equal((await study(f.admin,'POST','/decision',{batch:r.batch_id,learner:r.user_id,status:'approved'})).status,200);
  assert.equal((await study(f.trainee)).body.boards.length,2);
  f.db.prepare("INSERT OR IGNORE INTO completions(user_id,lesson_id) SELECT ?,l.id FROM lessons l JOIN modules m ON l.module_id=m.id WHERE m.course_id='data'").run(r.user_id);
  f.db.prepare("INSERT OR IGNORE INTO video_coverage(user_id,lesson_id,source,duration,ranges) SELECT ?,l.id,l.video_url,60,'[[0,60]]' FROM lessons l JOIN modules m ON l.module_id=m.id WHERE m.course_id='data' AND l.video_url<>''").run(r.user_id);
  const cert=(await study(f.trainee,'POST','/certificate',{course:'data'})).body;
  assert.ok(cert.id);assert.equal((await study(f.trainee,'POST','/certificate',{course:'data'})).body.id,cert.id);
  await f.request(f.trainee,'POST','/api/auth/logout');
  assert.ok((await study(f.admin)).body.history.some(h=>h.ended&&h.status==='Signed out'));
 }finally{f.db.close()}
});
test('assignments persist files, enforce visibility and store trainer grades',async()=>{const f=await fixture();try{
 const sent=await f.request(f.trainee,'PUT','/api/assignments/dataset-exploration/submission',{response:'Inspect and validate.',file:{name:'notes.txt',base64:Buffer.from('My assignment').toString('base64')}});assert.equal(sent.status,200);
 assert.equal((await f.request(f.other,'GET',`/api/submissions/${sent.body.id}/file`)).status,403);
 const file=await f.request(f.trainer,'GET',`/api/submissions/${sent.body.id}/file`);assert.equal(file.body.toString(),'My assignment');
 assert.equal((await f.request(f.trainer,'POST',`/api/submissions/${sent.body.id}/grade`,{score:101})).status,400);
 assert.equal((await f.request(f.trainer,'POST',`/api/submissions/${sent.body.id}/grade`,{score:85,feedback:'Clear reasoning.'})).status,200);
 const submission=(await f.request(f.trainee,'GET','/api/workspace')).body.submissions[0];assert.equal(submission.score,85);assert.equal(submission.feedback,'Clear reasoning.');
 assert.equal((await f.request(f.trainee,'PUT','/api/assignments/dataset-exploration/submission',{response:'Replace graded work'})).status,409);
}finally{f.db.close()}});
test('admin creates users and batches, assigns courses and enrollment grants access',async()=>{const f=await fixture();try{
 const user=await f.request(f.admin,'POST','/api/users',{name:'New learner',email:'new@example.com',password:'A-long-password-2026',role:'trainee'});assert.equal(user.status,201);
 const batch=await f.request(f.admin,'POST','/api/batches',{name:'New cohort',trainerId:'trainer',startsOn:'2027-02-01'});assert.equal(batch.status,201);
 assert.equal((await f.request(f.admin,'POST',`/api/batches/${batch.body.id}/courses`,{courseId:'data'})).status,201);
 assert.equal((await f.request(f.admin,'POST',`/api/batches/${batch.body.id}/enrollments`,{userId:user.body.id})).status,201);
 const login=await f.dispatch({method:'POST',path:'/api/auth/login',headers:{'content-type':'application/json'},body:{email:'new@example.com',password:'A-long-password-2026'}});const auth={cookie:login.headers['Set-Cookie'].split(';')[0]};
 assert.equal((await f.request(auth,'GET','/api/workspace')).body.courses[0].id,'data');
 await f.request(f.admin,'PATCH',`/api/users/${user.body.id}`,{active:false});assert.equal((await f.request(auth,'GET','/api/workspace')).status,401);
 assert.equal((await f.request(f.admin,'PATCH','/api/users/admin',{active:false})).status,400);
}finally{f.db.close()}});
test('trainers cannot edit another owner course; course creation rolls back invalid modules',async()=>{const f=await fixture();try{
 assert.equal((await f.request(f.trainer,'PATCH','/api/courses/problem',{title:'Unauthorized'})).status,403);
 const before=f.db.prepare('SELECT COUNT(*) n FROM courses').get().n;
 assert.equal((await f.request(f.trainer,'POST','/api/courses',{title:'Invalid',category:'Data',description:'A course',modules:[{title:'Empty',lessons:[]}]})).status,400);assert.equal(f.db.prepare('SELECT COUNT(*) n FROM courses').get().n,before);
 const created=await f.request(f.trainer,'POST','/api/courses',{title:'New course',category:'Data',description:'A real new course',modules:[{title:'Start',lessons:[{title:'Hello',videoUrl:'https://example.com/lesson.mp4',content:'Lesson text'}]}]});assert.equal(created.status,201);
 assert.equal((await f.request(f.trainee,'GET','/api/workspace')).body.courses.some(c=>c.id===created.body.id),false);
}finally{f.db.close()}});
test('logout revokes sessions, sessions expire and bad login is rate limited',async()=>{const f=await fixture();try{
 await f.request(f.trainee,'POST','/api/auth/logout');assert.equal((await f.request(f.trainee,'GET','/api/auth/me')).status,401);f.advance(25*3600000);assert.equal((await f.request(f.admin,'GET','/api/auth/me')).status,401);
 const request=()=>f.dispatch({method:'POST',path:'/api/auth/login',headers:{'content-type':'application/json'},body:{email:'nobody@example.com',password:'wrong'}});for(let i=0;i<10;i++)assert.equal((await request()).status,401);assert.equal((await request()).status,429);
}finally{f.db.close()}});
test('SQLite records survive database reopen',async()=>{const directory=mkdtempSync(join(tmpdir(),'learnspace-test-'));try{
 let db=connectDatabase(join(directory,'portal.db'));await seedDemo(db);db.prepare("UPDATE users SET name='Persisted name' WHERE id='trainee-akash'").run();db.close();db=connectDatabase(join(directory,'portal.db'));assert.equal(db.prepare("SELECT name FROM users WHERE id='trainee-akash'").get().name,'Persisted name');db.close();
}finally{const safe=resolve(directory);assert.ok(safe.startsWith(resolve(tmpdir())+sep)&&basename(safe).startsWith('learnspace-test-'));rmSync(safe,{recursive:true,force:true})}});
test('CSV exports are scoped and actual HTTP health responds',async()=>{const f=await fixture();let server;try{
 const report=await f.request(f.trainer,'GET','/api/reports/attempts.csv');assert.equal(report.status,200);assert.ok(report.body.includes('Akash'));assert.ok(!report.body.includes('Omar'));
 server=createHttpServer(f.dispatch);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const response=await fetch(`http://127.0.0.1:${server.address().port}/api/health`,{signal:AbortSignal.timeout(3000)});assert.equal(response.status,200);assert.equal((await response.json()).status,'ok');
}finally{if(server)await new Promise(resolve=>server.close(resolve));f.db.close()}});

test('individual progress endpoints isolate one trainee and enforce current trainer scope',async()=>{const f=await fixture();try{
 const own=await f.request(f.trainee,'GET','/api/me/progress');assert.equal(own.status,200);assert.equal(own.body.learner.id,'trainee-akash');assert.equal(own.body.courses.find(c=>c.id==='data').completed,7);assert.equal(own.body.courses.reduce((n,c)=>n+c.completed,0),13);assert.equal(own.body.attempts.length,3);
 assert.ok(own.body.attempts.every(a=>a.userId==='trainee-akash'));assert.ok(!JSON.stringify(own.body).includes('password_hash'));assert.ok(!JSON.stringify(own.body).includes('correct_index'));
 const staff=await f.request(f.trainer,'GET','/api/learners/trainee-akash/progress');assert.equal(staff.status,200);assert.equal(staff.body.batches.length,1);assert.equal(staff.body.batches[0].id,'december');assert.ok(staff.body.attempts.every(a=>a.userId==='trainee-akash'));assert.ok(!JSON.stringify(staff.body).includes('trainee-riya'));
 assert.equal((await f.request(f.trainer,'GET','/api/learners/trainee-omar/progress')).status,403);
 assert.equal((await f.request(f.trainee,'GET','/api/learners/trainee-riya/progress')).status,403);
 assert.equal((await f.request(f.admin,'GET','/api/me/progress')).status,403);
 const workspace=(await f.request(f.trainer,'GET','/api/workspace')).body;assert.equal(workspace.learners.find(l=>l.id==='trainee-akash').courseProgress.reduce((n,c)=>n+c.completed,0),13);
}finally{f.db.close()}});
test('progress and CSV filters cannot expose another cohort or a learner’s other assigned courses',async()=>{const f=await fixture();try{
 f.db.prepare('INSERT INTO enrollments(batch_id,user_id) VALUES(?,?)').run('january','trainee-akash');
 f.db.prepare("DELETE FROM batch_courses WHERE batch_id='december' AND course_id='problem'").run();
 const trainer=(await f.request(f.trainer,'GET','/api/learners/trainee-akash/progress')).body,own=(await f.request(f.trainee,'GET','/api/me/progress')).body;
 assert.ok(!trainer.courses.some(c=>c.id==='problem'));assert.ok(own.courses.some(c=>c.id==='problem'));
 const mine=await f.request(f.trainee,'GET','/api/me/attempts.csv?userId=trainee-riya&assessmentId=data-checkpoint');assert.equal(mine.status,200);assert.ok(mine.body.includes('Akash'));assert.ok(!mine.body.includes('Riya'));assert.equal(mine.body.trim().split('\n').length,4);
 const staff=await f.request(f.trainer,'GET','/api/reports/attempts.csv?userId=trainee-akash&assessmentId=data-checkpoint');assert.equal(staff.status,200);assert.equal(staff.body.trim().split('\n').length,4);
 assert.equal((await f.request(f.trainer,'GET','/api/reports/attempts.csv?userId=trainee-omar')).status,403);
 assert.equal((await f.request(f.other,'GET','/api/me/attempts.csv?assessmentId=data-checkpoint')).status,403);
 assert.equal((await f.request(f.trainee,'GET','/api/me/attempts.csv?from=2026-13-01')).status,400);
}finally{f.db.close()}});

test('messaging contact scope, private threads, unread counts and receipts are enforced',async()=>{const f=await fixture();try{
 const index=(await f.request(f.trainee,'GET','/api/messaging')).body;assert.ok(index.contacts.some(c=>c.id==='trainer'));assert.ok(!index.contacts.some(c=>c.id==='admin'));assert.ok(!index.contacts.some(c=>c.id==='trainee-omar'));assert.ok(!JSON.stringify(index).includes('password_hash'));
 const c=await f.request(f.trainee,'POST','/api/messaging/direct',{recipientId:'trainer'});assert.equal(c.status,200);const base='/api/messaging/conversations/'+c.body.id;
 const sent=await f.request(f.trainee,'POST',base+'/messages',{text:'Can you review my Docker notes?',clientId:'same-message',senderId:'admin'});assert.equal(sent.status,201);
 const duplicate=await f.request(f.trainee,'POST',base+'/messages',{text:'Can you review my Docker notes?',clientId:'same-message'});assert.equal(duplicate.body.id,sent.body.id);assert.equal(f.db.prepare('SELECT COUNT(*) n FROM messages').get().n,1);
 assert.equal((await f.request(f.other,'GET',base+'/messages')).status,403);assert.equal((await f.request(f.admin,'GET',base+'/messages')).status,403);
 const trainerIndex=(await f.request(f.trainer,'GET','/api/messaging')).body;assert.equal(trainerIndex.unread,1);
 const thread=(await f.request(f.trainer,'GET',base+'/messages')).body;assert.equal(thread.messages[0].senderId,'trainee-akash');assert.equal(thread.messages[0].text,'Can you review my Docker notes?');
 await f.request(f.trainer,'PUT',base+'/read',{lastMessageId:sent.body.id});assert.equal((await f.request(f.trainer,'GET','/api/messaging')).body.unread,0);assert.equal((await f.request(f.trainee,'GET',base+'/messages')).body.messages[0].read,true);
 assert.equal((await f.request(f.trainee,'POST','/api/messaging/direct',{recipientId:'trainee-omar'})).status,403);
 assert.equal((await f.request(f.trainee,'POST','/api/messaging/direct',{recipientId:'admin'})).status,403);
 const adminDm=await f.request(f.admin,'POST','/api/messaging/direct',{recipientId:'trainee-omar'});assert.equal(adminDm.status,200);
 assert.equal((await f.request(f.other,'POST','/api/messaging/conversations/'+adminDm.body.id+'/messages',{text:'Reply to admin',clientId:'reply-admin'})).status,201);
 assert.equal((await f.request(f.trainer,'POST','/api/messaging/direct',{recipientId:'admin'})).status,200);
 assert.equal((await f.request(f.trainee,'POST',base+'/messages',{text:' ',clientId:'empty'})).status,400);
 assert.equal((await f.request(f.trainee,'PUT',base+'/read',{lastMessageId:999999})).status,400);
}finally{f.db.close()}});
test('batch chat is shared only with current batch members, trainer and administrators',async()=>{const f=await fixture();try{
 const room=await f.request(f.trainer,'POST','/api/messaging/batches/december');assert.equal(room.status,200);const base='/api/messaging/conversations/'+room.body.id;
 assert.equal((await f.request(f.trainer,'POST',base+'/messages',{text:'Welcome to this week’s practice.',clientId:'welcome'})).status,201);
 assert.equal((await f.request(f.trainee,'GET',base+'/messages')).body.messages.length,1);assert.equal((await f.request(f.admin,'GET',base+'/messages')).status,200);assert.equal((await f.request(f.other,'GET',base+'/messages')).status,403);
 assert.equal((await f.request(f.other,'POST','/api/messaging/batches/december')).status,403);
 f.db.prepare("DELETE FROM enrollments WHERE batch_id='december' AND user_id='trainee-akash'").run();assert.equal((await f.request(f.trainee,'GET',base+'/messages')).status,403);
 assert.ok(!(await f.request(f.trainee,'GET','/api/messaging')).body.conversations.some(c=>c.id===room.body.id));
}finally{f.db.close()}});
test('messages page without overlap and return new messages using monotonic cursors',async()=>{const f=await fixture();try{
 const c=(await f.request(f.trainee,'POST','/api/messaging/direct',{recipientId:'trainer'})).body,insert=f.db.prepare('INSERT INTO messages(conversation_id,sender_id,body,client_id,created_at) VALUES(?,?,?,?,?)');
 for(let i=0;i<115;i++)insert.run(c.id,'trainer','Message '+i,'page-'+i,Date.now()+i);
 const base='/api/messaging/conversations/'+c.id+'/messages',latest=(await f.request(f.trainee,'GET',base)).body;assert.equal(latest.messages.length,50);assert.equal(latest.hasMore,true);assert.equal(latest.messages.at(-1).text,'Message 114');
 const older=(await f.request(f.trainee,'GET',base+'?before='+latest.messages[0].id)).body;assert.equal(older.messages.length,50);assert.ok(older.messages.at(-1).id<latest.messages[0].id);
 const after=(await f.request(f.trainee,'GET',base+'?after=0')).body;assert.equal(after.messages.length,100);assert.equal(after.hasMore,true);assert.ok(after.messages[0].id<after.messages.at(-1).id);
 assert.equal((await f.request(f.trainee,'GET',base+'?after=bad')).status,400);assert.equal((await f.request(f.trainee,'GET',base+'?after=1&before=2')).status,400);
}finally{f.db.close()}});
test('send limits, current contact access and deactivated accounts protect private chat',async()=>{const f=await fixture();try{
 const c=(await f.request(f.trainee,'POST','/api/messaging/direct',{recipientId:'trainer'})).body,base='/api/messaging/conversations/'+c.id;
 for(let i=0;i<30;i++)assert.equal((await f.request(f.trainee,'POST',base+'/messages',{text:'Message '+i,clientId:'rate-'+i})).status,201);
 assert.equal((await f.request(f.trainee,'POST',base+'/messages',{text:'One more',clientId:'rate-31'})).status,429);
 f.advance(61000);assert.equal((await f.request(f.trainee,'POST',base+'/messages',{text:'After a minute',clientId:'rate-later'})).status,201);
 f.db.prepare("UPDATE users SET active=0 WHERE id='trainer'").run();assert.equal((await f.request(f.trainee,'GET',base+'/messages')).status,403);
}finally{f.db.close()}});
test('coverage, sign-off, public verification and course evidence',async()=>{
 const f=await fixture();
 try{
  const user='trainee-akash',batch='december',course='data';
  const award=()=>f.request(f.trainer,'POST','/api/tools/award',{batch,course,learner:user});
  assert.equal((await award()).status,409);
  assert.equal((await f.request(f.trainee,'POST','/api/tools/award',{batch,course,learner:user})).status,403);
  assert.equal((await f.request(f.trainer,'POST','/api/tools/practical-award',{batch,learner:user})).status,409);
  const lessons=f.db.prepare('SELECT l.* FROM lessons l JOIN modules m ON m.id=l.module_id WHERE m.course_id=? ORDER BY m.position,l.position').all(course);
  for(const l of lessons){
   if(l.video_url){
    const watch='/api/lessons/'+l.id+'/watch';
    await f.request(f.trainee,'GET',watch);
    f.advance(30000);
    assert.equal((await f.request(f.trainee,'PUT',watch,{duration:30,frontier:30})).status,200);
   }
   if(l.video_url)await f.request(f.trainee,'PUT','/api/lessons/'+l.id+'/playback',{duration:30,position:30,ranges:[[0,30]]});
   assert.equal((await f.request(f.trainee,'POST','/api/lessons/'+l.id+'/complete')).status,200);
  }
  for(const a of f.db.prepare('SELECT id FROM assessments WHERE course_id=? AND published=1').all(course))f.db.prepare('INSERT INTO attempts(id,assessment_id,user_id,started_at,submitted_at,score) VALUES(?,?,?,1,2,100)').run('test-'+a.id,a.id,user);
  const issued=await award();assert.equal(issued.status,200);
  const code=issued.body.certs[0].code;
  assert.equal((await f.request(null,'GET','/api/verify/'+code)).body.holder,issued.body.certs[0].holder);
  assert.equal((await award()).body.certs[0].code,code);
  const unsure=await f.request(f.trainee,'POST','/api/tools/ask',{course,question:'zzzxxyy'});
  assert.deepEqual(unsure.body.hits,[]);
  assert.equal((await f.request(f.trainee,'GET','/api/push')).body.key.length,87);
 }finally{f.db.close()}
});
test('trainee self-registration enforces trainee role, validation, uniqueness and rate limits',async()=>{const f=await fixture();try{
 const reg=(body,ip='203.0.113.10')=>f.dispatch({method:'POST',path:'/api/auth/register',headers:{'content-type':'application/json'},body,ip});
 assert.equal((await reg({name:'Staff attempt',email:'staff@example.com',password:'ValidPassw0rd!',role:'admin'})).status,403);
 assert.equal((await reg({name:'Short',email:'short@example.com',password:'short'})).status,400);
 const created=await reg({name:'Maya Lin',email:'Maya@Example.com',password:'StrongTrainee2026'});
 assert.equal(created.status,201);
 assert.equal(created.body.user.role,'trainee');
 assert.equal(created.body.user.email,'maya@example.com');
 assert.ok(created.body.csrf);
 const auth={cookie:created.headers['Set-Cookie'].split(';')[0],'x-csrf-token':created.body.csrf,'content-type':'application/json'};
 const ws=await f.request(auth,'GET','/api/workspace');
 assert.equal(ws.status,200);assert.equal(ws.body.courses.length,0);
 assert.equal((await reg({name:'Duplicate',email:'MAYA@example.com',password:'StrongTrainee2026'})).status,409);
 for(let i=0;i<10;i++)assert.equal((await reg({name:`Rate ${i}`,email:`rate${i}@example.com`,password:'StrongTrainee2026'},'203.0.113.99')).status,201);
 assert.equal((await reg({name:'Blocked',email:'blocked@example.com',password:'StrongTrainee2026'},'203.0.113.99')).status,429);
 f.advance(16*60000);
 assert.equal((await reg({name:'Allowed again',email:'allowed@example.com',password:'StrongTrainee2026'},'203.0.113.99')).status,201);
}finally{f.db.close()}});
test('resolveDemoMode requires a demo-seeded database and honors DEMO_MODE overrides',async()=>{
 const unseeded=connectDatabase(':memory:');
 const seeded=connectDatabase(':memory:');
 await seedDemo(seeded);
 try{
  assert.equal(resolveDemoMode(unseeded,{argv:['node','server/index.mjs','--demo'],env:{DEMO_MODE:'true'}}),false);
  assert.equal(resolveDemoMode(seeded,{argv:['node','server/index.mjs','--demo'],env:{NODE_ENV:'production'}}),false);
  assert.equal(resolveDemoMode(seeded,{argv:['node','server/index.mjs','--demo'],env:{NODE_ENV:'production',DEMO_MODE:'true'}}),true);
  assert.equal(resolveDemoMode(seeded,{argv:['node','server/index.mjs','--demo'],env:{NODE_ENV:'development',DEMO_MODE:'false'}}),false);
  assert.equal(resolveDemoMode(seeded,{argv:['node','server/index.mjs','--demo'],env:{NODE_ENV:'development'}}),true);
 }finally{unseeded.close();seeded.close()}
});
