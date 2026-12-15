import test from 'node:test';
import assert from 'node:assert/strict';
import {connectDatabase} from '../server/db.mjs';
import {seedDemo,demoPassword} from '../server/seed.mjs';
import {createApi} from '../server/api.mjs';
import {createHttpServer} from '../server/index.mjs';

async function sseFixture(){
 const db=connectDatabase(':memory:');
 await seedDemo(db);
 const dispatch=createApi(db);
 assert.ok(dispatch.realtime,'dispatch.realtime should be exposed on dispatch');
 const server=createHttpServer(dispatch);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const baseUrl=`http://127.0.0.1:${server.address().port}`;
 async function login(email){
  const r=await fetch(`${baseUrl}/api/auth/login`,{
   method:'POST',
   headers:{'content-type':'application/json'},
   body:JSON.stringify({email,password:demoPassword}),
   signal:AbortSignal.timeout(3000)
  });
  assert.equal(r.status,200);
  const body=await r.json();
  return {
   cookie:r.headers.get('set-cookie').split(';')[0],
   'x-csrf-token':body.csrf,
   'content-type':'application/json'
  };
 }
 async function request(auth,method,path,body){
  const res=await fetch(`${baseUrl}${path}`,{
   method,
   headers:auth??{},
   body:body===undefined?undefined:JSON.stringify(body),
   signal:AbortSignal.timeout(3000)
  });
  const text=await res.text();
  return {status:res.status,body:text?JSON.parse(text):null};
 }
 async function connectStream(auth){
  const controller=new AbortController();
  const res=await fetch(`${baseUrl}/api/events`,{
   headers:{cookie:auth.cookie},
   signal:controller.signal
  });
  assert.equal(res.status,200);
  assert.match(res.headers.get('content-type')||'',/text\/event-stream/);
  const events=[];
  const waiters=[];
  let ended=false;
  const done=(async()=>{
   const reader=res.body.getReader();
   const decoder=new TextDecoder();
   let buffer='';
   try{
    while(true){
     const {value,done}=await reader.read();
     if(done)break;
     buffer+=decoder.decode(value,{stream:true}).replace(/\r\n/g,'\n');
     let idx;
     while((idx=buffer.indexOf('\n\n'))!==-1){
      const chunk=buffer.slice(0,idx);
      buffer=buffer.slice(idx+2);
      if(!chunk.trim()||chunk.startsWith(':'))continue;
      let event='message',dataLines=[];
      for(const line of chunk.split('\n')){
       if(line.startsWith('event:'))event=line.slice(6).trim();
       else if(line.startsWith('data:'))dataLines.push(line.slice(5).trim());
      }
      const parsed={event,data:dataLines.length?JSON.parse(dataLines.join('\n')):{}};
      const waiterIdx=waiters.findIndex(w=>w.predicate(parsed));
      if(waiterIdx!==-1){
       const [w]=waiters.splice(waiterIdx,1);
       w.resolve(parsed);
      }else{
       events.push(parsed);
      }
     }
    }
   }catch{}
   finally{ended=true}
  })();
  function waitFor(predicate,timeoutMs=2500){
   const existing=events.findIndex(predicate);
   if(existing!==-1)return Promise.resolve(events.splice(existing,1)[0]);
   return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{
     const i=waiters.indexOf(entry);
     if(i!==-1)waiters.splice(i,1);
     reject(new Error('Timed out waiting for SSE event'));
    },timeoutMs);
    const entry={
     predicate,
     resolve:ev=>{clearTimeout(timer);resolve(ev)}
    };
    waiters.push(entry);
   });
  }
  async function close(){
   controller.abort();
   await done.catch(()=>{});
  }
  const connected=await waitFor(e=>e.event==='connected');
  return {events,connected,waitFor,isEnded:()=>ended,close};
 }
 return {db,server,baseUrl,login,request,connectStream};
}

test('SSE endpoint enforces auth, scopes direct/batch/study events and revokes closed sessions',async()=>{
 const f=await sseFixture();
 const streams=[];
 try{
  const unauth=await fetch(`${f.baseUrl}/api/events`,{signal:AbortSignal.timeout(3000)});
  assert.equal(unauth.status,401);

  const [admin,trainer,trainee,other]=await Promise.all([
   f.login('admin@learnspace.local'),
   f.login('trainer@learnspace.local'),
   f.login('trainee@learnspace.local'),
   f.login('omar@learnspace.local')
  ]);
  const [adminStream,trainerStream,traineeStream,traineeTab2,otherStream]=await Promise.all([
   f.connectStream(admin),
   f.connectStream(trainer),
   f.connectStream(trainee),
   f.connectStream(trainee),
   f.connectStream(other)
  ]);
  streams.push(adminStream,trainerStream,traineeStream,traineeTab2,otherStream);
  assert.equal(traineeStream.connected.data.userId,'trainee-akash');

  // 1. Direct message updates only the two participants (never admins or outsiders)
  const dm=await f.request(trainee,'POST','/api/messaging/direct',{recipientId:'trainer'});
  assert.equal(dm.status,200);
  const msg=await f.request(trainee,'POST',`/api/messaging/conversations/${dm.body.id}/messages`,{text:'Realtime ping',clientId:'rt-1'});
  assert.equal(msg.status,201);
  const trainerEv=await trainerStream.waitFor(e=>e.event==='messaging.updated'&&e.data.conversationId===dm.body.id);
  assert.equal(trainerEv.data.kind,'direct');
  await traineeTab2.waitFor(e=>e.event==='messaging.updated'&&e.data.conversationId===dm.body.id);
  await new Promise(r=>setTimeout(r,80));
  assert.ok(!adminStream.events.some(e=>e.event==='messaging.updated'&&e.data.conversationId===dm.body.id),'admin must not receive private DM SSE events');
  assert.ok(!otherStream.events.some(e=>e.event==='messaging.updated'),'uninvolved trainee must not receive private DM SSE events');

  // Read receipt pushes messaging.read to sender without waiting for polling
  const readRes=await f.request(trainer,'PUT',`/api/messaging/conversations/${dm.body.id}/read`,{lastMessageId:msg.body.id});
  assert.equal(readRes.status,200);
  const readEv=await traineeStream.waitFor(e=>e.event==='messaging.read'&&e.data.conversationId===dm.body.id);
  assert.equal(readEv.data.lastMessageId,msg.body.id);

  // Batch chat updates enrolled trainees, trainer and admins only
  const room=await f.request(trainer,'POST','/api/messaging/batches/december');
  assert.equal(room.status,200);
  const batchMsg=await f.request(trainer,'POST',`/api/messaging/conversations/${room.body.id}/messages`,{text:'Batch live message',clientId:'batch-1'});
  assert.equal(batchMsg.status,201);
  // Pin authorization & validation: trainees cannot pin/unpin batch announcements, invalid IDs rejected
  assert.equal((await f.request(trainer,'PUT','/api/messaging/pin',{id:'bad',pin:true})).status,400);
  assert.equal((await f.request(trainee,'PUT','/api/messaging/pin',{id:batchMsg.body.id,pin:true})).status,403);
  assert.equal((await f.request(trainer,'PUT','/api/messaging/pin',{id:batchMsg.body.id,pin:true})).status,200);
  assert.equal((await f.request(trainee,'PUT','/api/messaging/pin',{id:batchMsg.body.id,pin:false})).status,403);
  assert.equal((await f.request(trainee,'PUT','/api/messaging/pin',{id:msg.body.id,pin:true})).status,200);
  assert.equal((await f.request(trainer,'PUT','/api/messaging/pin',{id:msg.body.id,pin:false})).status,200);
  await traineeStream.waitFor(e=>e.event==='messaging.updated'&&e.data.conversationId===room.body.id&&e.data.kind==='batch');
  await adminStream.waitFor(e=>e.event==='messaging.updated'&&e.data.conversationId===room.body.id&&e.data.kind==='batch');
  await new Promise(r=>setTimeout(r,80));
  assert.ok(!otherStream.events.some(e=>e.event==='messaging.updated'&&e.data.conversationId===room.body.id));

  // 2. Batch announcement notifies batch audience only
  const ann=await f.request(trainer,'POST','/api/training/announcements',{
   batchId:'december',
   title:'Live sync check',
   message:'Starting class early today.',
   priority:'important'
  });
  assert.equal(ann.status,201);
  await traineeStream.waitFor(e=>e.event==='workspace.updated'&&e.data.kind==='announcement');
  await adminStream.waitFor(e=>e.event==='workspace.updated'&&e.data.kind==='announcement');
  await new Promise(r=>setTimeout(r,80));
  assert.ok(!otherStream.events.some(e=>e.event==='workspace.updated'&&e.data.kind==='announcement'),'outside-batch learner must not receive batch announcement event');

  // 3. Cross-tab focus study sync reaches same learner, not trainer
  const focusRes=await f.request(trainee,'POST','/api/study/focus',{target:1200});
  assert.equal(focusRes.status,200);
  const focusEv=await traineeTab2.waitFor(e=>e.event==='study.updated'&&e.data.kind==='focus');
  assert.equal(focusEv.data.id,focusRes.body.id);
  assert.ok(!trainerStream.events.some(e=>e.event==='study.updated'&&e.data.kind==='focus'));

  // 4. Seat request & approval updates admin and requesting trainee
  const futureBatch=await f.request(admin,'POST','/api/batches',{name:'Spring Sync Cohort',trainerId:'trainer',startsOn:'2028-02-01'});
  assert.equal(futureBatch.status,201);
  assert.equal((await f.request(admin,'POST',`/api/batches/${futureBatch.body.id}/courses`,{courseId:'data'})).status,201);
  await traineeStream.waitFor(e=>e.event==='discovery.updated'&&e.data.kind==='batch');
  const reqRes=await f.request(other,'POST','/api/study/request',{batch:futureBatch.body.id});
  assert.equal(reqRes.status,200);
  await adminStream.waitFor(e=>e.event==='study.updated'&&e.data.kind==='request'&&e.data.batchId===futureBatch.body.id);
  const decRes=await f.request(admin,'POST','/api/study/decision',{batch:futureBatch.body.id,learner:'trainee-omar',status:'approved'});
  assert.equal(decRes.status,200);
  await otherStream.waitFor(e=>e.event==='workspace.updated'&&e.data.kind==='enrollment'&&e.data.batchId===futureBatch.body.id);
  await otherStream.waitFor(e=>e.event==='study.updated'&&e.data.kind==='request.decision'&&e.data.status==='approved');

  // 4. Logout pushes session.revoked and closes that session's open streams
  const logoutRes=await f.request(trainee,'POST','/api/auth/logout');
  assert.equal(logoutRes.status,200);
  await traineeStream.waitFor(e=>e.event==='session.revoked');
  await new Promise(r=>setTimeout(r,60));
  assert.equal(traineeStream.isEnded(),true);

  // 5. Admin deactivating a user pushes session.revoked to that user's stream
  const deact=await f.request(admin,'PATCH','/api/users/trainee-omar',{active:false});
  assert.equal(deact.status,200);
  await otherStream.waitFor(e=>e.event==='session.revoked');
  await new Promise(r=>setTimeout(r,60));
  assert.equal(otherStream.isEnded(),true);
 }finally{
  await Promise.all(streams.map(s=>s.close()));
  await new Promise(resolve=>f.server.close(resolve));
  f.db.close();
 }
});
