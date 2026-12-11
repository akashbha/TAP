import test from 'node:test';
import assert from 'node:assert/strict';
import {connectDatabase} from '../server/db.mjs';
import {seedDemo,demoPassword} from '../server/seed.mjs';
import {createApi} from '../server/api.mjs';
import {createHttpServer} from '../server/index.mjs';

test('published course → trainee assessment/submission → trainer grading → admin report',async()=>{
 const db=connectDatabase(':memory:');await seedDemo(db);let now=Date.now();const dispatch=createApi(db,{clock:()=>now});
 const call=(auth,method,path,body={})=>dispatch({method,path,body,headers:auth||{}});
 const login=async email=>{const r=await call({'content-type':'application/json'},'POST','/api/auth/login',{email,password:demoPassword});assert.equal(r.status,200);return {'content-type':'application/json',cookie:r.headers['Set-Cookie'].split(';')[0],'x-csrf-token':r.body.csrf}};
 try{
  const admin=await login('admin@learnspace.local'),trainer=await login('trainer@learnspace.local'),learner=await login('trainee@learnspace.local'),outsider=await login('arjun@learnspace.local');
  const created=await call(trainer,'POST','/api/courses',{title:'Client onboarding',category:'Professional skills',description:'A course created through the real API.',published:true,modules:[{title:'Welcome',lessons:[{title:'First steps',content:'Read the onboarding checklist.'}]}]});assert.equal(created.status,201);
  const courseId=created.body.id;assert.equal((await call(admin,'POST','/api/batches/december/courses',{courseId})).status,201);
  const assessment=await call(trainer,'POST','/api/assessments',{courseId,title:'Onboarding check',passScore:60,published:true,questions:[{prompt:'Which action comes first?',options:['Guess','Read','Ignore','Delete'],correctIndex:1,explanation:'Read the checklist.'},{prompt:'Who can grade practical work?',options:['Visitors','Anonymous users','Assigned trainers','Anyone'],correctIndex:2,explanation:'The assigned trainer reviews submissions.'}]});assert.equal(assessment.status,201);
  const assignment=await call(trainer,'POST','/api/assignments',{courseId,title:'Your first plan',brief:'Describe your first task.',dueOn:'2027-03-20',maxScore:20});assert.equal(assignment.status,201);
  const workspace=(await call(learner,'GET','/api/workspace')).body;assert.ok(workspace.courses.some(c=>c.id===courseId));assert.ok(!workspace.assessments.find(a=>a.id===assessment.body.id).questions);
  const started=await call(learner,'POST',`/api/assessments/${assessment.body.id}/start`);assert.equal(started.body.questions.length,2);now+=12000;
  const attempt=await call(learner,'POST',`/api/attempts/${started.body.id}/submit`,{answers:[1,0],score:100});assert.equal(attempt.body.score,50);assert.equal(attempt.body.errors,1);assert.equal(attempt.body.seconds,12);
  const sent=await call(learner,'PUT',`/api/assignments/${assignment.body.id}/submission`,{response:'I will read the checklist and confirm the required outcome.'});assert.equal(sent.status,200);
  assert.equal((await call(outsider,'POST',`/api/submissions/${sent.body.id}/grade`,{score:20})).status,403);
  assert.equal((await call(trainer,'POST',`/api/submissions/${sent.body.id}/grade`,{score:17,feedback:'Good first plan.'})).status,200);
  const saved=(await call(learner,'GET','/api/workspace')).body;assert.equal(saved.submissions.find(s=>s.id===sent.body.id).score,17);
  assert.ok((await call(admin,'GET','/api/reports/attempts.csv?batchId=december')).body.includes('Onboarding check'));
  const staff=(await call(trainer,'GET','/api/workspace')).body;assert.ok(staff.attempts.some(a=>a.id===attempt.body.id&&a.score===50));
 }finally{db.close()}
});

test('real HTTP login, cookie, CSRF, workspace, file routes and logout',async()=>{
 const db=connectDatabase(':memory:');await seedDemo(db);const server=createHttpServer(createApi(db));await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base=`http://127.0.0.1:${server.address().port}`;
 const request=(path,options={})=>fetch(base+path,{...options,signal:AbortSignal.timeout(3000)});
 try{
  const page=await request('/');assert.equal(page.status,200);assert.match(page.headers.get('content-type'),/text\/html/);assert.match(await page.text(),/Learnspace/);
  const themeScript=await request('/theme-init.js');assert.equal(themeScript.status,200);assert.match(themeScript.headers.get('content-type'),/javascript/);assert.match(await themeScript.text(),/learnspace\.appearance/);
  for(const path of ['/login','/register','/app'])assert.equal((await request(path)).status,200);
  assert.equal((await request('/assets/does-not-exist.js')).status,404);
  const registered=await request('/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Self Learner',email:'self@example.com',password:'SelfTrainee2026!'})});assert.equal(registered.status,201);assert.match(registered.headers.get('set-cookie'),/HttpOnly/);assert.equal((await registered.json()).user.role,'trainee');
  const malformed=await request('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:'{invalid'});assert.equal(malformed.status,400);
  const signed=await request('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'trainee@learnspace.local',password:demoPassword})});assert.equal(signed.status,200);assert.match(signed.headers.get('set-cookie'),/HttpOnly/);assert.match(signed.headers.get('set-cookie'),/SameSite=Strict/);
  const session=await signed.json(),cookie=signed.headers.get('set-cookie').split(';')[0];
  const workspace=await request('/api/workspace',{headers:{Cookie:cookie}});assert.equal((await workspace.json()).user.role,'trainee');
  assert.equal((await request('/api/auth/logout',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:'{}'})).status,403);
  assert.equal((await request('/api/auth/logout',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json','X-CSRF-Token':session.csrf},body:'{}'})).status,200);
  assert.equal((await request('/api/workspace',{headers:{Cookie:cookie}})).status,401);
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));db.close()}
});
