import {randomUUID} from 'node:crypto';
import {requireValue,string,integer,date} from './security.mjs';
import {role,courseAccess,assessmentAccess} from './service.mjs';
import {transaction} from './db.mjs';
import {emitToAdmins,emitToBatch,emitToCourse} from './realtime.mjs';
import {notifyUsers} from './push.mjs';
import {resolveCourseImage} from './course-art.mjs';

export function discovery(db,now){
 const courses=db.prepare('SELECT id,title,category,description,image FROM courses WHERE published=1 ORDER BY category,title').all().map(c=>({...c,image:resolveCourseImage(c)}));
 const batches=db.prepare(`SELECT b.id,b.name,b.starts_on,u.name trainer,c.title,bc.course_id FROM batches b
 JOIN batch_courses bc ON bc.batch_id=b.id JOIN courses c ON c.id=bc.course_id LEFT JOIN users u ON u.id=b.trainer_id
 WHERE b.status='active' AND c.published=1 AND b.starts_on>=? ORDER BY b.starts_on,b.name,c.title`).all(new Date(now).toISOString().slice(0,10));
 const phone=(db.prepare("SELECT value FROM platform_settings WHERE key='whatsapp'").get()?.value||process.env.WHATSAPP_SUPPORT_NUMBER||'').replace(/^\+/,'');
 return {courses,batches,whatsapp:/^[1-9]\d{7,14}$/.test(phone)?'https://wa.me/'+phone+'?text=Hello%20Learnspace%2C%20I%20need%20help.':null};
}
function requirements(db,user,id){
 const lessons=db.prepare(`SELECT count(*) total,count(cp.lesson_id) done FROM modules m JOIN lessons l ON l.module_id=m.id
 LEFT JOIN completions cp ON cp.lesson_id=l.id AND cp.user_id=? WHERE m.course_id=?`).get(user.id,id);
 const pending=db.prepare(`SELECT title FROM assessments a WHERE course_id=? AND published=1 AND NOT EXISTS
 (SELECT 1 FROM attempts t WHERE t.assessment_id=a.id AND t.user_id=? AND t.submitted_at IS NOT NULL AND t.score>=a.pass_score)`).all(id,user.id);
 return {...lessons,pending:pending.map(a=>a.title),eligible:lessons.total>0&&lessons.total===lessons.done&&!pending.length};
}
export function streak(days,now){
 const values=[...new Set(days.map(day=>Math.floor(Date.parse(day)/86400000)))].sort((a,b)=>a-b);
 let last=-Infinity,run=0,longest=0;
 for(const day of values){run=day===last+1?run+1:1;longest=Math.max(run,longest);last=day}
 return {current:last>=Math.floor(now/86400000)-1?run:0,longest};
}
export function studyRoute(db,user,method,path,body,now,realtime){
 const get=(sql,...args)=>db.prepare(sql).get(...args),all=(sql,...args)=>db.prepare(sql).all(...args),run=(sql,...args)=>db.prepare(sql).run(...args);
 if(path==='/api/study'&&method==='GET'){
  const history=all(`SELECT u.name,h.started,h.ended,h.last_seen,CASE WHEN h.ended IS NOT NULL THEN 'Signed out' WHEN s.token_hash IS NULL OR h.expires<=? THEN 'Expired' ELSE 'Active' END status FROM access_history h JOIN users u ON h.user_id=u.id LEFT JOIN sessions s ON s.token_hash=h.session_key WHERE h.user_id=? OR ?='admin' ORDER BY started DESC LIMIT 100`,now,user.id,user.role);
  if(user.role!=='trainee'){
   const feedback=all(`SELECT u.name,c.title,f.rating,f.comment FROM course_feedback f JOIN users u ON u.id=f.user_id JOIN courses c ON c.id=f.course_id WHERE ?='admin' OR EXISTS(SELECT 1 FROM batches b JOIN enrollments e ON e.batch_id=b.id JOIN batch_courses bc ON bc.batch_id=b.id WHERE b.trainer_id=? AND e.user_id=u.id AND bc.course_id=c.id) ORDER BY f.updated DESC`,user.role,user.id);
   const requests=user.role==='admin'?all("SELECT r.*,u.name,b.name batch FROM seat_requests r JOIN users u ON u.id=r.user_id JOIN batches b ON b.id=r.batch_id WHERE r.status='pending'"):[];
   const assessments=all(`SELECT a.id,a.title,d.due_on FROM assessments a LEFT JOIN assessment_deadlines d ON a.id=d.assessment_id WHERE ?='admin' OR EXISTS(SELECT 1 FROM courses c WHERE c.id=a.course_id AND c.owner_id=?) ORDER BY a.title`,user.role,user.id);
   return {history,feedback,requests,assessments};
  }
  const courses=all('SELECT DISTINCT c.id,c.title FROM courses c JOIN batch_courses bc ON bc.course_id=c.id JOIN enrollments e ON e.batch_id=bc.batch_id WHERE c.published=1 AND e.user_id=?',user.id).map(c=>({...c,...requirements(db,user,c.id),feedback:get('SELECT rating,comment FROM course_feedback WHERE user_id=? AND course_id=?',user.id,c.id)}));
  const batches=all('SELECT b.id,b.name,b.starts_on FROM batches b JOIN enrollments e ON b.id=e.batch_id WHERE user_id=?',user.id);
  const boards=batches.map(b=>({...b,entries:all(`SELECT u.name, (SELECT count(*) FROM completions cp JOIN lessons l ON l.id=cp.lesson_id JOIN modules m ON m.id=l.module_id JOIN batch_courses bc ON bc.course_id=m.course_id JOIN courses c ON c.id=m.course_id WHERE bc.batch_id=? AND c.published=1 AND cp.user_id=u.id) points FROM enrollments e JOIN users u ON u.id=e.user_id WHERE e.batch_id=? AND u.active=1 ORDER BY points DESC,u.name`,b.id,b.id)}));
  const days=all("SELECT date(completed_at) day FROM completions WHERE user_id=? UNION SELECT date(submitted_at/1000,'unixepoch') FROM attempts WHERE user_id=? AND submitted_at IS NOT NULL",user.id,user.id);
  const sessions=all('SELECT s.title,s.starts_at FROM training_sessions s JOIN enrollments e ON e.batch_id=s.batch_id WHERE e.user_id=? ORDER BY s.starts_at',user.id);
  const deadlines=all('SELECT DISTINCT a.id,a.title,a.due_on FROM assignments a JOIN batch_courses bc ON bc.course_id=a.course_id JOIN courses c ON c.id=bc.course_id JOIN enrollments e ON e.batch_id=bc.batch_id WHERE a.published=1 AND c.published=1 AND e.user_id=?',user.id);
  const checkpoints=all(`SELECT DISTINCT a.id,a.title,d.due_on FROM assessments a JOIN assessment_deadlines d ON a.id=d.assessment_id JOIN batch_courses bc ON bc.course_id=a.course_id JOIN courses c ON c.id=bc.course_id JOIN enrollments e ON e.batch_id=bc.batch_id WHERE a.published=1 AND c.published=1 AND e.user_id=?`,user.id);
  return {history,courses,boards,sessions,checkpoints,deadlines,activityDays:days.map(r=>r.day).filter(Boolean),lessonCount:get('SELECT count(*) AS count FROM completions WHERE user_id=?',user.id).count,streak:streak(days.map(r=>r.day).filter(Boolean),now),focus:all('SELECT id,seconds,started FROM focus_sessions WHERE user_id=? ORDER BY started DESC LIMIT 20',user.id)};
 }
 if(path==='/api/study/support'&&method==='POST'){
  role(user,'admin');const phone=String(body.phone??'').trim().replace(/^\+/,'');
  requireValue(/^[1-9]\d{7,14}$/.test(phone),400,'Enter the support number with country code.');
  run("INSERT INTO platform_settings VALUES('whatsapp',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",phone);
  realtime?.emitToAllAuthenticated('discovery.updated',{kind:'support'});
  return {ok:true};
 }
 if(path==='/api/study/deadline'&&method==='POST'){
  role(user,'trainer','admin');const assessment=assessmentAccess(db,user,body.assessment,{edit:true});
  run('INSERT INTO assessment_deadlines VALUES(?,?) ON CONFLICT(assessment_id) DO UPDATE SET due_on=excluded.due_on',body.assessment,date(body.due,'Assessment deadline'));
  emitToCourse(db,realtime,assessment.course_id,'study.updated',{kind:'deadline',assessmentId:body.assessment});
  return {ok:true};
 }
 if(path==='/api/study/decision'&&method==='POST'){
  role(user,'admin');requireValue(['approved','declined'].includes(body.status),400,'Choose a decision.');
  return transaction(db,()=>{requireValue(run("UPDATE seat_requests SET status=? WHERE batch_id=? AND user_id=? AND status='pending'",body.status,body.batch,body.learner).changes,409,'Request already handled.');
   if(body.status==='approved'){run('INSERT OR IGNORE INTO enrollments VALUES(?,?)',body.batch,body.learner);void notifyUsers(db,[body.learner],{title:'Batch seat approved',body:'You have been enrolled in your requested batch.'});}
   emitToAdmins(db,realtime,'study.updated',{kind:'request',batchId:body.batch});
   if(body.status==='approved')emitToBatch(db,realtime,body.batch,'workspace.updated',{kind:'enrollment',batchId:body.batch,userId:body.learner});
   realtime?.emitToUsers([body.learner],'study.updated',{kind:'request.decision',status:body.status,batchId:body.batch});
   return {ok:true}});
 }
 role(user,'trainee');
 if(method==='POST'&&path==='/api/study/request'){
  requireValue(discovery(db,now).batches.some(b=>b.id===body.batch),404,'Batch unavailable.');
  requireValue(!get('SELECT 1 FROM enrollments WHERE user_id=? AND batch_id=?',user.id,body.batch),409,'Already enrolled.');
  run("INSERT OR IGNORE INTO seat_requests VALUES(?,?,'pending')",user.id,body.batch);
  emitToAdmins(db,realtime,'study.updated',{kind:'request',batchId:body.batch,userId:user.id});
  return get('SELECT status FROM seat_requests WHERE user_id=? AND batch_id=?',user.id,body.batch);
 }
 if(method==='POST'&&path==='/api/study/focus'){
  const target=body.target===undefined?1200:integer(body.target,'Focus target',60,5400);
  if(!body.id){
   if(!body.reset){
    const previous=get('SELECT * FROM focus_sessions WHERE user_id=? ORDER BY started DESC LIMIT 1',user.id);
    if(previous&&previous.seconds<target){run('UPDATE focus_sessions SET updated=? WHERE id=?',now,previous.id);realtime?.emitToUsers([user.id],'study.updated',{kind:'focus',id:previous.id,seconds:previous.seconds,target});return {id:previous.id,seconds:previous.seconds}}
   }
   const id=randomUUID();run('INSERT INTO focus_sessions VALUES(?,?,0,?,?)',id,user.id,now,now);realtime?.emitToUsers([user.id],'study.updated',{kind:'focus',id,seconds:0,target});return {id,seconds:0}
  }
  const row=get('SELECT * FROM focus_sessions WHERE id=? AND user_id=?',body.id,user.id);requireValue(row,404,'Session unavailable.');
  const elapsed=Math.max(0,Math.floor((now-row.updated)/1000));
  const seconds=Math.min(target,row.seconds+Math.min(elapsed,integer(body.seconds,'Study seconds',0,15)));
  run('UPDATE focus_sessions SET seconds=?,updated=? WHERE id=?',seconds,now,row.id);
  realtime?.emitToUsers([user.id],'study.updated',{kind:'focus',id:row.id,seconds,target});
  return {id:row.id,seconds};
 }
 if(method==='POST'&&['/api/study/certificate','/api/study/feedback'].includes(path)){
  const c=courseAccess(db,user,body.course);
  if(path.endsWith('/feedback')){run('INSERT INTO course_feedback VALUES(?,?,?,?,?) ON CONFLICT(user_id,course_id) DO UPDATE SET rating=excluded.rating,comment=excluded.comment,updated=excluded.updated',user.id,c.id,integer(body.rating,'Rating',1,5),string(body.comment??'','Feedback',{min:0,max:2000}),now);emitToCourse(db,realtime,c.id,'study.updated',{kind:'feedback',courseId:c.id});return {ok:true}}
  requireValue(requirements(db,user,c.id).eligible,409,'Complete all lessons and pass the published assessments first.');
  run('INSERT OR IGNORE INTO study_certificates VALUES(?,?,?,?)',randomUUID(),user.id,c.id,now);
  realtime?.emitToUsers([user.id],'study.updated',{kind:'certificate',courseId:c.id});
  return {...get('SELECT id,issued FROM study_certificates WHERE user_id=? AND course_id=?',user.id,c.id),name:user.name,title:c.title};
 }
 return null;
}

