import test from 'node:test';
import assert from 'node:assert/strict';
import {connectDatabase} from '../server/db.mjs';
import {seedDemo,demoPassword} from '../server/seed.mjs';
import {createApi} from '../server/api.mjs';
import {createHttpServer} from '../server/index.mjs';

const VALID_PNG='data:image/png;base64,'+Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0x00,0x00,0x00,0x0d]).toString('base64');
const SPOOFED_PNG='data:image/png;base64,'+Buffer.from('<svg onload=alert(1)>').toString('base64');

async function fixture(){
 const db=connectDatabase(':memory:');
 await seedDemo(db);
 let now=Date.now();
 const dispatch=createApi(db,{clock:()=>now});
 const call=(who,method,path,body={})=>dispatch({method,path,body,headers:who??{},ip:'198.51.100.77'});
 async function login(email,password=demoPassword){
  const r=await call({'content-type':'application/json'},'POST','/api/auth/login',{email,password});
  assert.equal(r.status,200);
  return {'content-type':'application/json',cookie:r.headers['Set-Cookie'].split(';')[0],'x-csrf-token':r.body.csrf};
 }
 const [admin,trainer,trainee,peer,other]=await Promise.all([
  login('admin@learnspace.local'),
  login('trainer@learnspace.local'),
  login('trainee@learnspace.local'),
  login('riya@learnspace.local'),
  login('omar@learnspace.local')
 ]);
 return {db,dispatch,call,login,admin,trainer,trainee,peer,other};
}

test('profile avatar upload validates binary signatures and propagates across auth, messaging and workspace',async()=>{
 const f=await fixture();
 try{
  // Rejects SVG XSS and spoofed magic bytes
  assert.equal((await f.call(f.trainee,'PUT','/api/me/profile',{avatarUrl:'data:image/svg+xml;base64,PHN2Zz4='})).status,400);
  assert.equal((await f.call(f.trainee,'PUT','/api/me/profile',{avatarUrl:SPOOFED_PNG})).status,400);

  // Accepts real PNG signature + name update
  const updated=await f.call(f.trainee,'PUT','/api/me/profile',{name:'Akash B.',avatarUrl:VALID_PNG});
  assert.equal(updated.status,200);
  assert.equal(updated.body.user.name,'Akash B.');
  assert.equal(updated.body.user.avatarUrl,VALID_PNG);

  // Persists across /auth/me, /messaging contacts, and /workspace
  assert.equal((await f.call(f.trainee,'GET','/api/auth/me')).body.user.avatarUrl,VALID_PNG);
  const msgIdx=(await f.call(f.trainer,'GET','/api/messaging')).body;
  assert.equal(msgIdx.contacts.find(c=>c.id==='trainee-akash').avatarUrl,VALID_PNG);

  // Removing photo reverts to empty string while keeping personal profile fields
  const cleared=await f.call(f.trainee,'PUT','/api/me/profile',{avatarUrl:''});
  assert.equal(cleared.status,200);
  assert.equal(cleared.body.user.avatarUrl,'');

  // Detailed personal info saves across trainee, trainer, and admin accounts and validates unsafe input
  const detailed=await f.call(f.trainee,'PUT','/api/me/profile',{
   headline:'Platform Reliability Trainee',
   department:'DevOps Track',
   location:'Bengaluru, IN',
   timezone:'Asia/Kolkata',
   phone:'+91 98765 43210',
   bio:'Building container lab notes every morning.',
   learningGoals:'Finish Kubernetes Essentials with 90%+ lab scores.',
   skills:['Docker','Kubernetes','Docker','Linux'],
   linkedinUrl:'https://www.linkedin.com/in/akash-demo',
   portfolioUrl:'https://github.com/akash-demo'
  });
  assert.equal(detailed.status,200);
  assert.equal(detailed.body.user.headline,'Platform Reliability Trainee');
  assert.equal(detailed.body.user.department,'DevOps Track');
  assert.equal(detailed.body.user.location,'Bengaluru, IN');
  assert.equal(detailed.body.user.timezone,'Asia/Kolkata');
  assert.equal(detailed.body.user.phone,'+91 98765 43210');
  assert.deepEqual(detailed.body.user.skills,['Docker','Kubernetes','Linux']);
  assert.equal(detailed.body.user.linkedinUrl,'https://www.linkedin.com/in/akash-demo');
  assert.ok(detailed.body.user.profileUpdatedAt);

  // Partial updates keep previously saved personal details intact
  const partial=await f.call(f.trainee,'PUT','/api/me/profile',{location:'Pune, IN'});
  assert.equal(partial.status,200);
  assert.equal(partial.body.user.location,'Pune, IN');
  assert.equal(partial.body.user.headline,'Platform Reliability Trainee');
  assert.deepEqual(partial.body.user.skills,['Docker','Kubernetes','Linux']);

  // Trainer & Admin can also update their personal details, and unsafe URLs/phones are rejected
  const trainerUp=await f.call(f.trainer,'PUT','/api/me/profile',{headline:'Lead Technical Coach',skills:['Mentoring','Docker']});
  assert.equal(trainerUp.status,200);
  assert.equal((await f.call(f.admin,'PUT','/api/me/profile',{portfolioUrl:'javascript:alert(1)'})).status,400);
  assert.equal((await f.call(f.admin,'PUT','/api/me/profile',{phone:'not-a-phone!'})).status,400);
  const adminWorkspace=(await f.call(f.admin,'GET','/api/workspace')).body;
  const savedTrainee=adminWorkspace.users.find(u=>u.id==='trainee-akash');
  assert.equal(savedTrainee.location,'Pune, IN');
  assert.deepEqual(savedTrainee.skills,['Docker','Kubernetes','Linux']);
 }finally{f.db.close()}
});

test('password change from settings validates current password, updates hash and revokes other open sessions',async()=>{
 const f=await fixture();
 const server=createHttpServer(f.dispatch);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base=`http://127.0.0.1:${server.address().port}`;
 try{
  const tab1=await f.login('trainee@learnspace.local');
  const tab2=await f.login('trainee@learnspace.local');

  const controller=new AbortController();
  const sseTab2=await fetch(`${base}/api/events`,{headers:{cookie:tab2.cookie},signal:controller.signal});
  assert.equal(sseTab2.status,200);

  assert.equal((await f.call(tab1,'PUT','/api/me/password',{currentPassword:'wrong-password',newPassword:'ValidNewPass2026!'})).status,401);
  assert.equal((await f.call(tab1,'PUT','/api/me/password',{currentPassword:demoPassword,newPassword:demoPassword})).status,400);
  assert.equal((await f.call(tab1,'PUT','/api/me/password',{currentPassword:demoPassword,newPassword:'short'})).status,400);

  const ok=await f.call(tab1,'PUT','/api/me/password',{currentPassword:demoPassword,newPassword:'SettingsPass2026!'});
  assert.equal(ok.status,200);

  // Current tab stays authenticated; second session is revoked and notified via SSE
  assert.equal((await f.call(tab1,'GET','/api/auth/me')).status,200);
  assert.equal((await f.call(tab2,'GET','/api/auth/me')).status,401);
  const sseText=await sseTab2.text();
  assert.match(sseText,/event:\s*session\.revoked/);
  controller.abort();

  assert.equal((await f.call({'content-type':'application/json'},'POST','/api/auth/login',{email:'trainee@learnspace.local',password:demoPassword})).status,401);
  await f.login('trainee@learnspace.local','SettingsPass2026!');
 }finally{
  await new Promise(resolve=>server.close(resolve));
  f.db.close();
 }
});

test('threaded lesson Q&A enforces course access, nested replies, trainer moderation and cascade delete',async()=>{
 const f=await fixture();
 try{
  const ws=(await f.call(f.trainee,'GET','/api/workspace')).body;
  const lessonId=ws.courses.find(c=>c.id==='data').lessonItems[0].id;
  await f.call(f.trainee,'PUT','/api/me/profile',{avatarUrl:VALID_PNG});

  // Unenrolled learner cannot view or post in 'data' course discussions
  assert.equal((await f.call(f.other,'GET','/api/courses/data/discussions')).status,403);
  assert.equal((await f.call(f.other,'POST','/api/courses/data/discussions',{lessonId,title:'Bypass',body:'Should fail'})).status,403);

  // Enrolled trainee asks a lesson question (propagates avatar & lesson metadata)
  const created=await f.call(f.trainee,'POST','/api/courses/data/discussions',{lessonId,title:'How should we handle null timestamps?',body:'Do we drop or mark missing timestamps first?'});
  assert.equal(created.status,201);
  assert.equal(created.body.thread.authorAvatarUrl,VALID_PNG);
  const tid=created.body.id;

  // Peer posts reply; trainer posts nested reply & marks accepted answer + pins thread
  const r1=await f.call(f.peer,'POST',`/api/discussions/${tid}/replies`,{body:'I flag them before imputation.'});
  assert.equal(r1.status,201);
  const r2=await f.call(f.trainer,'POST',`/api/discussions/${tid}/replies`,{body:'Always log null counts and preserve raw columns before transforming.',parentReplyId:r1.body.id});
  assert.equal(r2.status,201);

  // Trainees cannot pin or accept answers; peers cannot delete other learners' threads
  assert.equal((await f.call(f.peer,'PATCH',`/api/discussions/${tid}`,{pinned:true})).status,403);
  assert.equal((await f.call(f.peer,'PATCH',`/api/discussions/${tid}`,{answerReplyId:r2.body.id})).status,403);
  assert.equal((await f.call(f.peer,'DELETE',`/api/discussions/${tid}`,{})).status,403);

  assert.equal((await f.call(f.trainer,'PATCH',`/api/discussions/${tid}`,{pinned:true,answerReplyId:r2.body.id})).status,200);
  const listed=(await f.call(f.trainee,'GET',`/api/courses/data/discussions?lessonId=${encodeURIComponent(lessonId)}`)).body;
  assert.equal(listed.threads.length,1);
  assert.equal(listed.threads[0].pinned,true);
  assert.equal(listed.threads[0].resolved,true);
  assert.equal(listed.threads[0].replies.length,2);
  assert.equal(listed.threads[0].replies[1].isAnswer,true);
  assert.equal(listed.threads[0].replies[1].parentReplyId,r1.body.id);

  // Delete thread cleans up replies via cascade
  assert.equal((await f.call(f.trainee,'DELETE',`/api/discussions/${tid}`,{})).status,200);
  assert.equal((await f.call(f.trainee,'GET','/api/courses/data/discussions')).body.threads.length,0);
 }finally{f.db.close()}
});
