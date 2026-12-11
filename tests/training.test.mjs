import test from 'node:test';
import assert from 'node:assert/strict';
import {connectDatabase} from '../server/db.mjs';
import {seedDemo,demoPassword} from '../server/seed.mjs';
import {createApi} from '../server/api.mjs';
import {trainingData} from '../server/training-data.mjs';
import {routeForPath} from '../src/routes.js';

async function fixture(){
 const db=connectDatabase(':memory:');await seedDemo(db);db.exec('DELETE FROM attendance; DELETE FROM training_sessions; DELETE FROM announcement_reads; DELETE FROM announcements; DELETE FROM learning_plans;');let now=Date.now();const dispatch=createApi(db,{clock:()=>now});
 const call=(auth,method,path,body={})=>dispatch({method,path,body,headers:auth||{}});
 async function login(email){const r=await call({'content-type':'application/json'},'POST','/api/auth/login',{email,password:demoPassword});assert.equal(r.status,200);return {'content-type':'application/json',cookie:r.headers['Set-Cookie'].split(';')[0],'x-csrf-token':r.body.csrf};}
 const admin=await login('admin@learnspace.local'),trainer=await login('trainer@learnspace.local'),trainee=await login('trainee@learnspace.local'),outsider=await login('arjun@learnspace.local'),other=await login('omar@learnspace.local');
 return {db,call,admin,trainer,trainee,outsider,other,now:()=>now,advance:ms=>{now+=ms},session:body=>call(trainer,'POST','/api/training/sessions',{batchId:'december',courseId:'data',title:'Dataset workshop',startsAt:new Date(now-3600000).toISOString(),durationMinutes:60,...body}),plan:body=>call(trainer,'POST','/api/training/plans',{userId:'trainee-akash',courseId:'data',title:'Practise data checks',instructions:'Review the checks and explain your approach.',dueOn:'2027-02-20',...body})};
}
test('public, login and workspace paths resolve consistently',()=>{
 assert.equal(routeForPath('/'),'landing');assert.equal(routeForPath('/login'),'login');assert.equal(routeForPath('/register'),'register');assert.equal(routeForPath('/forgot-password'),'forgot');assert.equal(routeForPath('/reset-password'),'reset');assert.equal(routeForPath('/verify-email'),'verify');assert.equal(routeForPath('/invite'),'invite');assert.equal(routeForPath('/app'),'app');assert.equal(routeForPath('/app/courses'),'app');assert.equal(routeForPath('/application'),'landing');
});
test('sessions enforce role, batch, assigned course, meeting URL and future-attendance boundaries',async()=>{const f=await fixture();try{
 assert.equal((await f.call(f.trainee,'POST','/api/training/sessions',{})).status,403);
 assert.equal((await f.session({batchId:'january'})).status,403);
 assert.equal((await f.session({locationUrl:'javascript:alert(1)'})).status,400);
 assert.equal((await f.session({startsAt:'tomorrow'})).status,400);
 assert.equal((await f.session({durationMinutes:0})).status,400);
 const session=await f.session({startsAt:new Date(f.now()+3600000).toISOString()});assert.equal(session.status,201);
 assert.equal((await f.call(f.trainer,'PUT',`/api/training/sessions/${session.body.id}/attendance`,{records:[{userId:'trainee-akash',status:'present'}]})).status,409);
 const workspace=(await f.call(f.trainee,'GET','/api/workspace')).body;
 assert.ok(workspace.training.sessions.some(s=>s.id===session.body.id));assert.equal(workspace.training.sessions[0].roster,undefined);
 assert.equal((await f.call(f.other,'GET','/api/workspace')).body.training.sessions.some(s=>s.id===session.body.id),false);
 assert.equal((await f.call(f.outsider,'PUT',`/api/training/sessions/${session.body.id}/attendance`,{records:[]})).status,403);
}finally{f.db.close()}});
test('attendance is transactional, belongs to batch members and excludes excused and unmarked from rate',async()=>{const f=await fixture();try{
 const created=await f.session(),id=created.body.id;assert.equal(created.status,201);
 const mark=records=>f.call(f.trainer,'PUT',`/api/training/sessions/${id}/attendance`,{records});
 assert.equal((await mark([{userId:'trainee-akash',status:'present'},{userId:'trainee-omar',status:'present'}])).status,400);
 assert.equal(f.db.prepare('SELECT count(*) n FROM attendance WHERE session_id=?').get(id).n,0);
 assert.equal((await mark([{userId:'trainee-akash',status:'present'},{userId:'trainee-akash',status:'absent'}])).status,400);
 assert.equal((await f.call(f.trainee,'PUT',`/api/training/sessions/${id}/attendance`,{records:[]})).status,403);
 assert.equal((await mark([{userId:'trainee-akash',status:'present',note:'Good discussion.'},{userId:'trainee-riya',status:'late'},{userId:'trainee-dev',status:'absent'},{userId:'trainee-neha',status:'excused'}])).status,200);
 const user=f.db.prepare('SELECT * FROM users WHERE id=?').get('trainer');const result=trainingData(f.db,user);
 assert.equal(result.summary.attendanceRate,67);assert.equal(result.sessions.find(s=>s.id===id).recorded,4);
 const own=(await f.call(f.trainee,'GET','/api/workspace')).body.training.sessions.find(s=>s.id===id);assert.equal(own.attendance.note,'Good discussion.');assert.equal(own.roster,undefined);
 await mark([{userId:'trainee-akash',status:'absent',note:'Corrected after review.'}]);assert.equal(f.db.prepare('SELECT count(*) n FROM attendance WHERE session_id=?').get(id).n,4);
 assert.equal(trainingData(f.db,user).summary.attendanceRate,33);
}finally{f.db.close()}});
test('announcements stay within the batch and read status belongs to each viewer',async()=>{const f=await fixture();try{
 const result=await f.call(f.trainer,'POST','/api/training/announcements',{batchId:'december',title:'Prepare for the workshop',message:'Bring one question.',priority:'important'});assert.equal(result.status,201);const id=result.body.id;
 assert.equal((await f.call(f.trainer,'POST','/api/training/announcements',{batchId:'january',title:'No',message:'No'})).status,403);
 const own=(await f.call(f.trainee,'GET','/api/workspace')).body.training.announcements.find(a=>a.id===id);assert.equal(own.read,false);
 assert.equal((await f.call(f.other,'POST',`/api/training/announcements/${id}/read`)).status,403);
 assert.equal((await f.call(f.trainee,'POST',`/api/training/announcements/${id}/read`)).status,200);await f.call(f.trainee,'POST',`/api/training/announcements/${id}/read`);
 assert.equal(f.db.prepare('SELECT count(*) n FROM announcement_reads WHERE announcement_id=?').get(id).n,1);
 assert.equal((await f.call(f.trainee,'GET','/api/workspace')).body.training.announcements.find(a=>a.id===id).read,true);
 assert.equal((await f.call(f.trainer,'GET','/api/workspace')).body.training.announcements.find(a=>a.id===id).read,false);
}finally{f.db.close()}});
test('learning plans require scoped learners/courses and ordered learner submission before trainer review',async()=>{const f=await fixture();try{
 assert.equal((await f.plan({userId:'trainee-omar'})).status,403);
 assert.equal((await f.plan({targetScore:101})).status,400);
 assert.equal((await f.plan({courseId:'communication',targetScore:80})).status,400);
 f.db.prepare("UPDATE courses SET published=0 WHERE id='communication'").run();assert.equal((await f.plan({courseId:'communication',targetScore:null})).status,409);
 const result=await f.plan({targetScore:null});assert.equal(result.status,201);const id=result.body.id;
 assert.equal((await f.call(f.trainee,'PATCH',`/api/training/plans/${id}`,{status:'submitted',note:'Skipping ahead.'})).status,409);
 assert.equal((await f.call(f.other,'PATCH',`/api/training/plans/${id}`,{status:'in_progress'})).status,403);
 assert.equal((await f.call(f.trainee,'PATCH',`/api/training/plans/${id}`,{status:'resolved'})).status,400);
 assert.equal((await f.call(f.trainer,'POST',`/api/training/plans/${id}/resolve`,{reviewNote:'Reviewed.'})).status,409);
 assert.equal((await f.call(f.trainee,'PATCH',`/api/training/plans/${id}`,{status:'in_progress'})).status,200);
 assert.equal((await f.call(f.trainee,'PATCH',`/api/training/plans/${id}`,{status:'submitted',note:''})).status,400);
 assert.equal((await f.call(f.trainee,'PATCH',`/api/training/plans/${id}`,{status:'submitted',note:'I reviewed the checks and practised on a small dataset.'})).status,200);
 assert.equal((await f.call(f.outsider,'POST',`/api/training/plans/${id}/resolve`,{reviewNote:'No access.'})).status,403);
 assert.equal((await f.call(f.trainer,'POST',`/api/training/plans/${id}/resolve`,{reviewNote:'Your explanation now covers duplicate IDs and missing values.'})).status,200);
 const saved=f.db.prepare('SELECT * FROM learning_plans WHERE id=?').get(id);assert.equal(saved.status,'resolved');assert.equal(saved.resolved_by,'trainer');assert.equal(saved.qualifying_attempt_id,null);
 assert.equal((await f.call(f.trainee,'PATCH',`/api/training/plans/${id}`,{status:'in_progress'})).status,409);
 await f.call(f.admin,'DELETE','/api/batches/december/enrollments/trainee-akash');assert.equal((await f.call(f.trainee,'GET','/api/workspace')).body.training.plans.length,0);assert.equal((await f.call(f.trainee,'PATCH',`/api/training/plans/${id}`,{status:'in_progress'})).status,403);
}finally{f.db.close()}});
test('score-target plans require a fresh qualifying attempt, persist its evidence and retain audit history',async()=>{const f=await fixture();try{
 const oldOpen=await f.call(f.trainee,'POST','/api/assessments/data-checkpoint/start');f.advance(1000);
 const id=(await f.plan({targetScore:80})).body.id;
 await f.call(f.trainee,'PATCH',`/api/training/plans/${id}`,{status:'in_progress'});await f.call(f.trainee,'PATCH',`/api/training/plans/${id}`,{status:'submitted',note:'I have practised the lesson.'});
 assert.equal((await f.call(f.trainer,'POST',`/api/training/plans/${id}/resolve`,{reviewNote:'Old 80% score does not qualify.'})).status,409);
 const oldAnswers=f.db.prepare('SELECT correct_index FROM questions WHERE assessment_id=? ORDER BY position').all('data-checkpoint').map(q=>q.correct_index);await f.call(f.trainee,'POST',`/api/attempts/${oldOpen.body.id}/submit`,{answers:oldAnswers});assert.equal((await f.call(f.trainer,'POST',`/api/training/plans/${id}/resolve`,{reviewNote:'Started before assignment, so it must not qualify.'})).status,409);
 f.advance(1000);const started=await f.call(f.trainee,'POST','/api/assessments/data-checkpoint/start');f.advance(20000);
 const answers=f.db.prepare('SELECT correct_index FROM questions WHERE assessment_id=? ORDER BY position').all('data-checkpoint').map(q=>q.correct_index);
 assert.equal((await f.call(f.trainee,'POST',`/api/attempts/${started.body.id}/submit`,{answers})).body.score,100);
 assert.equal((await f.call(f.trainer,'POST',`/api/training/plans/${id}/resolve`,{reviewNote:'The fresh assessment confirms the improvement.'})).status,200);
 assert.equal(f.db.prepare('SELECT qualifying_attempt_id FROM learning_plans WHERE id=?').get(id).qualifying_attempt_id,started.body.id);
 assert.equal(f.db.prepare("SELECT count(*) n FROM audit_logs WHERE entity_id=? AND action='learning_plan.resolved'").get(id).n,1);
 f.advance(1000);const later=await f.call(f.trainee,'POST','/api/assessments/data-checkpoint/start');f.advance(10000);const laterAnswers=[...answers];laterAnswers[0]=(laterAnswers[0]+1)%4;await f.call(f.trainee,'POST',`/api/attempts/${later.body.id}/submit`,{answers:laterAnswers});const plan=(await f.call(f.trainee,'GET','/api/workspace')).body.training.plans.find(p=>p.id===id);assert.equal(plan.qualifyingAttempt.id,started.body.id);assert.equal(plan.qualifyingAttempt.score,100);
}finally{f.db.close()}});
test('filtered reports use inclusive UTC days, match search and enforce scope and date validation',async()=>{const f=await fixture();try{
 const result=await f.call(f.trainer,'GET','/api/reports/attempts.csv?batchId=december&courseId=data&q=Akash');assert.equal(result.status,200);assert.ok(result.body.includes('Akash'));assert.ok(!result.body.includes('Riya'));
 const attempt=f.db.prepare("SELECT submitted_at FROM attempts WHERE user_id='trainee-akash' ORDER BY submitted_at DESC LIMIT 1").get(),day=new Date(attempt.submitted_at).toISOString().slice(0,10);
 const singleDay=await f.call(f.trainer,'GET',`/api/reports/attempts.csv?from=${day}&to=${day}&q=Akash`);assert.equal(singleDay.status,200);assert.equal(singleDay.body.split('\r\n').length,2);
 assert.equal((await f.call(f.trainer,'GET','/api/reports/attempts.csv?from=2026-02-30')).status,400);
 assert.equal((await f.call(f.trainer,'GET','/api/reports/attempts.csv?from=2027-02-20&to=2027-02-01')).status,400);
 assert.equal((await f.call(f.outsider,'GET','/api/reports/attempts.csv?courseId=data')).status,403);
 assert.equal((await f.call(f.trainee,'GET','/api/reports/attempts.csv')).status,403);
}finally{f.db.close()}});
