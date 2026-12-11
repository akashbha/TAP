import {randomUUID} from 'node:crypto';
import {role,batchAccess,courseAccess,learnerAccess} from './service.mjs';
import {requireValue,string,integer,date,videoUrl} from './security.mjs';
import {transaction,audit} from './db.mjs';
import {batchAudienceIds,emitToBatch,emitToLearnerStaff} from './realtime.mjs';
import {notifyUsers} from './push.mjs';

function planAccess(db,user,id){
 const plan=db.prepare('SELECT * FROM learning_plans WHERE id=?').get(id);requireValue(plan,404,'Learning plan not found.');
 if(user.role==='admin')return plan;
 if(user.role==='trainee'){requireValue(plan.user_id===user.id,403,'This learning plan is not yours.');courseAccess(db,user,plan.course_id);return plan;}
 requireValue(db.prepare('SELECT 1 FROM enrollments e JOIN batches b ON b.id=e.batch_id JOIN batch_courses bc ON bc.batch_id=b.id WHERE e.user_id=? AND bc.course_id=? AND b.trainer_id=?').get(plan.user_id,plan.course_id,user.id),403,'Learning plan is outside your assigned batches.');return plan;
}
export function trainingRoute(db,{user,method,path,body,now,realtime}){
 let match;
 if(method==='POST'&&path==='/api/training/sessions'){
  role(user,'admin','trainer');batchAccess(db,user,body.batchId);const courseId=body.courseId||null;
  if(courseId){courseAccess(db,user,courseId);requireValue(db.prepare('SELECT 1 FROM batch_courses WHERE batch_id=? AND course_id=?').get(body.batchId,courseId),400,'Choose a course assigned to this batch.');}
  const title=string(body.title,'Session title'),description=string(body.description??'','Description',{min:0,max:5000}),minutes=integer(body.durationMinutes,'Duration in minutes',1,480);
  requireValue(typeof body.startsAt==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(body.startsAt),400,'Choose a valid start date and time.');date(body.startsAt.slice(0,10),'Start date');const startsAt=Date.parse(body.startsAt);requireValue(Number.isFinite(startsAt),400,'Choose a valid start date and time.');
  const location=videoUrl(body.locationUrl||''),id=randomUUID();
  transaction(db,()=>{db.prepare('INSERT INTO training_sessions VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,body.batchId,courseId,title,description,startsAt,minutes,location,user.id,now);audit(db,user,'session.scheduled','training_session',id,{batchId:body.batchId,title})});
  emitToBatch(db,realtime,body.batchId,'workspace.updated',{kind:'session',batchId:body.batchId,id});
  return {status:201,body:{id}};
 }
 if(method==='PUT'&&(match=path.match(/^\/api\/training\/sessions\/([^/]+)\/attendance$/))){
  role(user,'admin','trainer');const session=db.prepare('SELECT * FROM training_sessions WHERE id=?').get(match[1]);requireValue(session,404,'Session not found.');batchAccess(db,user,session.batch_id);requireValue(session.starts_at<=now,409,'Attendance can be recorded after the session starts.');
  requireValue(Array.isArray(body.records)&&body.records.length>0&&body.records.length<=1000,400,'Provide 1–1000 attendance records.');const seen=new Set();
  transaction(db,()=>{for(const item of body.records){requireValue(typeof item.userId==='string'&&!seen.has(item.userId),400,'Attendance records must identify unique trainees.');seen.add(item.userId);requireValue(db.prepare("SELECT 1 FROM enrollments e JOIN users u ON u.id=e.user_id WHERE e.batch_id=? AND e.user_id=? AND u.active=1 AND u.role='trainee'").get(session.batch_id,item.userId),400,'A trainee is not actively enrolled in this batch.');requireValue(['present','late','absent','excused'].includes(item.status),400,'Choose a valid attendance status.');const note=string(item.note??'','Attendance note',{min:0,max:1000});db.prepare('INSERT INTO attendance VALUES(?,?,?,?,?,?) ON CONFLICT(session_id,user_id) DO UPDATE SET status=excluded.status,note=excluded.note,marked_by=excluded.marked_by,marked_at=excluded.marked_at').run(session.id,item.userId,item.status,note,user.id,now);}audit(db,user,'attendance.recorded','training_session',session.id,{records:seen.size})});
  emitToBatch(db,realtime,session.batch_id,'workspace.updated',{kind:'attendance',batchId:session.batch_id,sessionId:session.id});
  return {status:200,body:{ok:true}};
 }
 if(method==='POST'&&path==='/api/training/announcements'){
  role(user,'admin','trainer');batchAccess(db,user,body.batchId);const title=string(body.title,'Title'),message=string(body.message,'Message',{max:10000}),priority=body.priority||'normal';requireValue(['normal','important'].includes(priority),400,'Invalid priority.');const id=randomUUID();transaction(db,()=>{db.prepare('INSERT INTO announcements VALUES(?,?,?,?,?,?,?)').run(id,body.batchId,title,message,priority,user.id,now);audit(db,user,'announcement.published','announcement',id,{batchId:body.batchId,title})});
  emitToBatch(db,realtime,body.batchId,'workspace.updated',{kind:'announcement',batchId:body.batchId,id,priority});
  if(priority==='important')void notifyUsers(db,batchAudienceIds(db,body.batchId).filter(uid=>uid!==user.id),{title:'Important batch update',body:title});
  return {status:201,body:{id}};
 }
 if(method==='POST'&&(match=path.match(/^\/api\/training\/announcements\/([^/]+)\/read$/))){
  const item=db.prepare('SELECT * FROM announcements WHERE id=?').get(match[1]);requireValue(item,404,'Announcement not found.');batchAccess(db,user,item.batch_id);db.prepare('INSERT OR IGNORE INTO announcement_reads VALUES(?,?,?)').run(item.id,user.id,now);
  realtime?.emitToUsers([user.id],'workspace.updated',{kind:'announcement.read',id:item.id});
  return {status:200,body:{ok:true}};
 }
 if(method==='POST'&&path==='/api/training/plans'){
  role(user,'admin','trainer');const learner=learnerAccess(db,user,body.userId),course=courseAccess(db,user,body.courseId);requireValue(learner.active,400,'Choose an active trainee.');requireValue(course.published,409,'Publish the course before assigning a learning plan.');
  const enrollment=user.role==='admin'?db.prepare('SELECT 1 FROM enrollments e JOIN batch_courses bc ON bc.batch_id=e.batch_id WHERE e.user_id=? AND bc.course_id=?').get(body.userId,body.courseId):db.prepare('SELECT 1 FROM enrollments e JOIN batches b ON b.id=e.batch_id JOIN batch_courses bc ON bc.batch_id=b.id WHERE e.user_id=? AND bc.course_id=? AND b.trainer_id=?').get(body.userId,body.courseId,user.id);
  requireValue(enrollment,403,'The trainee must have this course in a batch you manage.');const target=body.targetScore==null?null:integer(body.targetScore,'Target score',1,100);
  if(target!==null)requireValue(db.prepare('SELECT 1 FROM assessments WHERE course_id=? AND published=1').get(body.courseId),400,'Publish an assessment for this course before assigning a score target.');
  const title=string(body.title,'Plan title'),instructions=string(body.instructions,'Instructions',{max:10000}),due=date(body.dueOn,'Due date'),id=randomUUID();
  transaction(db,()=>{db.prepare('INSERT INTO learning_plans(id,user_id,course_id,created_by,title,instructions,target_score,due_on,created_at) VALUES(?,?,?,?,?,?,?,?,?)').run(id,body.userId,body.courseId,user.id,title,instructions,target,due,now);audit(db,user,'learning_plan.assigned','learning_plan',id,{userId:body.userId,courseId:body.courseId,targetScore:target})});
  emitToLearnerStaff(db,realtime,body.userId,'workspace.updated',{kind:'plan',id,userId:body.userId});
  return {status:201,body:{id}};
 }
 if(method==='PATCH'&&(match=path.match(/^\/api\/training\/plans\/([^/]+)$/))){
  role(user,'trainee');const plan=planAccess(db,user,match[1]),status=body.status;requireValue(['in_progress','submitted'].includes(status),400,'Choose a valid plan status.');
  const allowed=plan.status===status||(plan.status==='assigned'&&status==='in_progress')||(plan.status==='in_progress'&&status==='submitted');requireValue(allowed,409,'Start the plan, then submit it for trainer review.');const note=status==='submitted'?string(body.note,'Your progress note',{max:5000}):plan.learner_note;
  transaction(db,()=>{db.prepare('UPDATE learning_plans SET status=?,learner_note=? WHERE id=?').run(status,note,plan.id);audit(db,user,'learning_plan.progress','learning_plan',plan.id,{status})});
  emitToLearnerStaff(db,realtime,plan.user_id,'workspace.updated',{kind:'plan',id:plan.id,status});
  return {status:200,body:{ok:true}};
 }
 if(method==='POST'&&(match=path.match(/^\/api\/training\/plans\/([^/]+)\/resolve$/))){
  role(user,'admin','trainer');const plan=planAccess(db,user,match[1]);requireValue(plan.status==='submitted',409,'The trainee must submit the plan for review first.');
  const note=string(body.reviewNote,'Review note',{max:5000});let qualifying=null;
  if(plan.target_score!==null){qualifying=db.prepare('SELECT at.id FROM attempts at JOIN assessments a ON a.id=at.assessment_id WHERE at.user_id=? AND a.course_id=? AND at.started_at>=? AND at.submitted_at IS NOT NULL AND at.score>=? ORDER BY at.submitted_at DESC LIMIT 1').get(plan.user_id,plan.course_id,plan.created_at,plan.target_score);requireValue(qualifying,409,'A new assessment attempt must meet the target score before resolution.');}
  transaction(db,()=>{db.prepare("UPDATE learning_plans SET status='resolved',review_note=?,resolved_at=?,resolved_by=?,qualifying_attempt_id=? WHERE id=?").run(note,now,user.id,qualifying?.id??null,plan.id);audit(db,user,'learning_plan.resolved','learning_plan',plan.id,{qualifyingAttemptId:qualifying?.id??null})});
  emitToLearnerStaff(db,realtime,plan.user_id,'workspace.updated',{kind:'plan',id:plan.id,status:'resolved'});
  return {status:200,body:{ok:true}};
 }
 return null;
}
