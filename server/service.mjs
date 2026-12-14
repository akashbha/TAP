import {requireValue} from './security.mjs';
import {trainingData} from './training-data.mjs';
import {learnerData} from './learner-data.mjs';
import {assessmentResults, unresolvedAssessments} from '../shared/quiz-results.mjs';
import {resolveCourseImage} from './course-art.mjs';

// Used for both list and detail access. Membership and course assignment
// must coincide in the same batch managed by the requesting trainer.
const learnerCourses = `
 SELECT DISTINCT e.user_id, bc.course_id
 FROM enrollments e
 JOIN batch_courses bc ON bc.batch_id = e.batch_id
 JOIN batches b ON b.id = e.batch_id
 WHERE (? IS NULL OR b.trainer_id = ?)`;

export function requireLearnerCourseAccess(db, user, learnerId, courseId) {
 if (user.role === 'admin') return;
 if (user.role === 'trainee') {
   requireValue(user.id === learnerId, 403, 'This record belongs to another learner.');
   courseAccess(db, user, courseId);
   return;
 }
 const row = db.prepare(learnerCourses + ' AND e.user_id = ? AND bc.course_id = ? LIMIT 1')
   .get(user.id, user.id, learnerId, courseId);
 requireValue(row, 403, 'This record is outside your assigned batches.');
}
export function parseSkills(raw){
 if(!raw)return [];
 try{const list=JSON.parse(raw);return Array.isArray(list)?list.map(v=>String(v).trim()).filter(Boolean).slice(0,12):[]}catch{return []}
}
export const publicUser=user=>({
 id:user.id,name:user.name,email:user.email,role:user.role,active:Boolean(user.active),
 emailVerified:user.email_verified===undefined?true:Boolean(user.email_verified),
 avatarUrl:user.avatar_url||'',
 headline:user.headline||'',
 bio:user.bio||'',
 phone:user.phone||'',
 location:user.location||'',
 timezone:user.timezone||'',
 department:user.department||'',
 learningGoals:user.learning_goals||'',
 skills:parseSkills(user.skills_json),
 linkedinUrl:user.linkedin_url||'',
 portfolioUrl:user.portfolio_url||'',
 profileUpdatedAt:user.profile_updated_at||null
});
export function role(user,...roles){requireValue(roles.includes(user.role),403,'Your role does not allow this action.')}
export function batchAccess(db,user,id){
 requireValue(typeof id==='string'&&id.length>0,400,'Choose a batch.');
 const batch=db.prepare('SELECT * FROM batches WHERE id=?').get(id);requireValue(batch,404,'Batch not found.');
 requireValue(user.role==='admin'||(user.role==='trainer'&&batch.trainer_id===user.id)||(user.role==='trainee'&&db.prepare('SELECT 1 FROM enrollments WHERE batch_id=? AND user_id=?').get(id,user.id)),403,'You do not have access to this batch.');return batch;
}
export function courseAccess(db,user,id,{edit=false}={}){
 requireValue(typeof id==='string'&&id.length>0,400,'Choose a course.');
 const course=db.prepare('SELECT * FROM courses WHERE id=?').get(id);requireValue(course,404,'Course not found.');
 if(user.role==='admin')return course;
 if(user.role==='trainer'){
  requireValue(course.owner_id===user.id||(!edit&&db.prepare('SELECT 1 FROM batch_courses bc JOIN batches b ON b.id=bc.batch_id WHERE bc.course_id=? AND b.trainer_id=?').get(id,user.id)),403,edit?'Only the course owner can edit it.':'Course is outside your assigned batches.');return course;
 }
 requireValue(!edit&&course.published&&db.prepare('SELECT 1 FROM batch_courses bc JOIN enrollments e ON e.batch_id=bc.batch_id WHERE bc.course_id=? AND e.user_id=?').get(id,user.id),403,'You are not enrolled in this published course.');return course;
}
export function learnerAccess(db,user,id){
 requireValue(typeof id==='string'&&id.length>0,400,'Choose a trainee.');
 const learner=db.prepare("SELECT * FROM users WHERE id=? AND role='trainee'").get(id);requireValue(learner,404,'Trainee not found.');
 requireValue(user.role==='admin'||user.id===id||(user.role==='trainer'&&db.prepare('SELECT 1 FROM enrollments e JOIN batches b ON b.id=e.batch_id WHERE e.user_id=? AND b.trainer_id=?').get(id,user.id)),403,'Trainee is outside your assigned batches.');return learner;
}
export function assessmentAccess(db,user,id,{edit=false}={}){
 requireValue(typeof id==='string'&&id.length>0,400,'Choose an assessment.');
 const item=db.prepare('SELECT * FROM assessments WHERE id=?').get(id);requireValue(item,404,'Assessment not found.');courseAccess(db,user,item.course_id,{edit});
 requireValue(user.role!=='trainee'||item.published,403,'Assessment is not published.');return item;
}
export function assignmentAccess(db,user,id,{edit=false}={}){
 requireValue(typeof id==='string'&&id.length>0,400,'Choose an assignment.');
 const item=db.prepare('SELECT * FROM assignments WHERE id=?').get(id);requireValue(item,404,'Assignment not found.');courseAccess(db,user,item.course_id,{edit});
 requireValue(user.role!=='trainee'||item.published,403,'Assignment is not published.');return item;
}
export function submissionAccess(db,user,id){
 const submission=db.prepare('SELECT * FROM submissions WHERE id=?').get(id);requireValue(submission,404,'Submission not found.');
 const assignment = assignmentAccess(db, user, submission.assignment_id);
 requireLearnerCourseAccess(db, user, submission.user_id, assignment.course_id);
 return submission;
}
export function serializeCourse(db,user,course){
 const modules=db.prepare('SELECT * FROM modules WHERE course_id=? ORDER BY position').all(course.id).map(module=>({...module,lessons:db.prepare('SELECT l.*,r.provider,r.lecture_title,r.lecture_url,r.source_url FROM lessons l LEFT JOIN lecture_references r ON r.lesson_id=l.id WHERE l.module_id=? ORDER BY l.position').all(module.id).map(l=>{const asset=db.prepare('SELECT id,subtitle_path,file_size FROM media_assets WHERE lesson_id=?').get(l.id);const subtitle_url=asset?.subtitle_path?`/api/media/${asset.id}/captions.vtt`:(l.subtitle_url||'');return {...l,subtitle_url,...(asset?{localMedia:true,video_bytes:asset.file_size}:{})}})}));
 return {...course,image:resolveCourseImage(course),canEdit:user.role==='admin'||course.owner_id===user.id,published:Boolean(course.published),moduleItems:modules,modules:modules.map(m=>[m.title,...m.lessons.map(l=>l.title)]),lessonItems:modules.flatMap(m=>m.lessons),total:modules.reduce((n,m)=>n+m.lessons.length,0)};
}
export function userCourses(db,user){
 const rows=user.role==='admin'?db.prepare('SELECT * FROM courses ORDER BY created_at,rowid').all():user.role==='trainer'?db.prepare('SELECT DISTINCT c.* FROM courses c LEFT JOIN batch_courses bc ON bc.course_id=c.id LEFT JOIN batches b ON b.id=bc.batch_id WHERE c.owner_id=? OR b.trainer_id=? ORDER BY c.created_at,c.rowid').all(user.id,user.id):db.prepare('SELECT DISTINCT c.* FROM courses c JOIN batch_courses bc ON bc.course_id=c.id JOIN enrollments e ON e.batch_id=bc.batch_id WHERE e.user_id=? AND c.published=1 ORDER BY c.created_at,c.rowid').all(user.id);
 return rows.map(c=>serializeCourse(db,user,c));
}
export function serializeAttempt(db,attempt,{review=false}={}){
 const assessment=db.prepare('SELECT title,pass_score,course_id FROM assessments WHERE id=?').get(attempt.assessment_id);
 const row={id:attempt.id,assessmentId:attempt.assessment_id,userId:attempt.user_id,title:assessment.title,courseId:assessment.course_id,passScore:assessment.pass_score,score:attempt.score,errors:attempt.errors,seconds:attempt.seconds,correct:attempt.correct,total:attempt.total,submittedAt:attempt.submitted_at};
 if(review&&attempt.submitted_at){const answers=JSON.parse(attempt.answers_json);row.answers=answers;row.questions=db.prepare('SELECT * FROM questions WHERE assessment_id=? ORDER BY position').all(attempt.assessment_id).map(q=>({id:q.id,prompt:q.prompt,options:JSON.parse(q.options_json),correctIndex:q.correct_index,explanation:q.explanation}));}
 return row;
}
export const serializeSubmission=row=>({id:row.id,assignmentId:row.assignment_id,userId:row.user_id,response:row.response,fileName:row.file_name,fileType:row.file_type,hasFile:Boolean(row.file_name),submittedAt:row.submitted_at,score:row.score,feedback:row.feedback,gradedAt:row.graded_at});
export function workspace(db,user,now=Date.now()){
 const courses=userCourses(db,user),courseIds=new Set(courses.map(c=>c.id));
 const assessments=db.prepare('SELECT a.*,c.title course_title,(SELECT COUNT(*) FROM questions q WHERE q.assessment_id=a.id) question_count FROM assessments a JOIN courses c ON c.id=a.course_id ORDER BY a.title').all().filter(a=>courseIds.has(a.course_id)&&(user.role!=='trainee'||a.published));
 const assignments=db.prepare('SELECT a.*,c.title course_title FROM assignments a JOIN courses c ON c.id=a.course_id ORDER BY a.due_on').all().filter(a=>courseIds.has(a.course_id)&&(user.role!=='trainee'||a.published));
 if(user.role==='trainee'){
  const progress=Object.fromEntries(courses.map(c=>[c.id,db.prepare('SELECT COUNT(*) n FROM completions cp JOIN lessons l ON l.id=cp.lesson_id JOIN modules m ON m.id=l.module_id WHERE cp.user_id=? AND m.course_id=?').get(user.id,c.id).n]));
  const notes=Object.fromEntries(db.prepare('SELECT lesson_id,content FROM notes WHERE user_id=?').all(user.id).map(n=>[n.lesson_id,n.content]));
  const attempts=db.prepare('SELECT * FROM attempts WHERE user_id=? AND submitted_at IS NOT NULL ORDER BY submitted_at').all(user.id).filter(a=>assessments.some(q=>q.id===a.assessment_id)).map(a=>serializeAttempt(db,a));
  const submissions=db.prepare('SELECT id,assignment_id,user_id,response,file_name,file_type,submitted_at,score,feedback,graded_at FROM submissions WHERE user_id=?').all(user.id).filter(s=>assignments.some(a=>a.id===s.assignment_id)).map(serializeSubmission);
  const batches=db.prepare('SELECT b.id,b.name FROM batches b JOIN enrollments e ON e.batch_id=b.id WHERE e.user_id=?').all(user.id);
  const playback=Object.fromEntries(db.prepare('SELECT lesson_id,position_seconds,duration_seconds FROM lesson_playback WHERE user_id=?').all(user.id).filter(p=>courses.some(c=>c.lessonItems.some(l=>l.id===p.lesson_id))).map(p=>[p.lesson_id,{position:p.position_seconds,duration:p.duration_seconds}]));
  return {user:publicUser(user),courses,assessments,assignments,progress,notes,attempts,submissions,batches,playback,training:trainingData(db,user,now),learning:learnerData(db,user,courses,now)};
 }
 const batches=(user.role==='admin'?db.prepare('SELECT b.*,u.name trainer_name FROM batches b LEFT JOIN users u ON u.id=b.trainer_id ORDER BY b.starts_on').all():db.prepare('SELECT b.*,u.name trainer_name FROM batches b LEFT JOIN users u ON u.id=b.trainer_id WHERE b.trainer_id=? ORDER BY b.starts_on').all(user.id));
 const batchIds=new Set(batches.map(b=>b.id));
 const enrollments=db.prepare('SELECT * FROM enrollments').all().filter(e=>batchIds.has(e.batch_id));
 const learnerIds=new Set(enrollments.map(e=>e.user_id));
 const users=db.prepare('SELECT id,name,email,role,active,email_verified,avatar_url,headline,bio,phone,location,timezone,department,learning_goals,skills_json,linkedin_url,portfolio_url,profile_updated_at,created_at FROM users ORDER BY name').all().map(u=>({...publicUser(u),created_at:u.created_at}));
 const trainerId = user.role === 'admin' ? null : user.id;
 const assignedCourses = new Map();
 for (const row of db.prepare(learnerCourses).all(trainerId, trainerId)) {
   if (!assignedCourses.has(row.user_id)) assignedCourses.set(row.user_id, new Set());
   assignedCourses.get(row.user_id).add(row.course_id);
 }
 const allowed = (uid, cid) => assignedCourses.get(uid)?.has(cid) === true;
 const attempts=db.prepare('SELECT at.*,a.course_id FROM attempts at JOIN assessments a ON a.id=at.assessment_id WHERE at.submitted_at IS NOT NULL ORDER BY at.submitted_at').all().filter(a=>user.role==='admin'||(learnerIds.has(a.user_id)&&allowed(a.user_id,a.course_id))).map(a=>({...serializeAttempt(db,a),name:users.find(u=>u.id===a.user_id)?.name}));
 const submissions=db.prepare('SELECT s.id,s.assignment_id,s.user_id,s.response,s.file_name,s.file_type,s.submitted_at,s.score,s.feedback,s.graded_at,a.course_id,a.title assignment_title,a.max_score FROM submissions s JOIN assignments a ON a.id=s.assignment_id ORDER BY s.submitted_at DESC').all().filter(s=>user.role==='admin'||allowed(s.user_id,s.course_id)).map(s=>({...serializeSubmission(s),name:users.find(u=>u.id===s.user_id)?.name,assignmentTitle:s.assignment_title,maxScore:s.max_score}));
 const resultsByLearner = assessmentResults(attempts);
 const learners=users.filter(u=>u.role==='trainee'&&(user.role==='admin'||learnerIds.has(u.id))).map(u=>{
  const scores=attempts.filter(a=>a.userId===u.id),latest=scores.at(-1);
  const assigned=courses.filter(c=>allowed(u.id,c.id));
  const courseProgress=assigned.map(c=>({courseId:c.id,total:c.total,completed:db.prepare('SELECT COUNT(*) n FROM completions cp JOIN lessons l ON l.id=cp.lesson_id JOIN modules m ON m.id=l.module_id WHERE cp.user_id=? AND m.course_id=?').get(u.id,c.id).n}));
  const completed=courseProgress.reduce((sum,c)=>sum+c.completed,0);
  return {...u,batchIds:enrollments.filter(e=>e.user_id===u.id).map(e=>e.batch_id),average:scores.length?Math.round(scores.reduce((n,a)=>n+a.score,0)/scores.length):null,latestScore:latest?.score??null,latestPassScore:latest?.passScore??null,unresolvedCount:unresolvedAssessments(resultsByLearner.get(u.id)).length,attemptCount:scores.length,completed,total:assigned.reduce((n,c)=>n+c.total,0),courseProgress};
 });
 const average=rows=>rows.length?Math.round(rows.reduce((n,a)=>n+a.score,0)/rows.length):null;
 batches.forEach(batch=>{batch.traineeIds=enrollments.filter(e=>e.batch_id===batch.id).map(e=>e.user_id);batch.courseIds=db.prepare('SELECT course_id FROM batch_courses WHERE batch_id=?').all(batch.id).map(c=>c.course_id);const batchAttempts=attempts.filter(a=>batch.traineeIds.includes(a.userId)&&batch.courseIds.includes(a.courseId));batch.average=average(batchAttempts);batch.attemptCount=batchAttempts.length;});
 const trend=[...new Set(attempts.map(a=>new Date(a.submittedAt).toISOString().slice(0,10)))].map(day=>({day,score:average(attempts.filter(a=>new Date(a.submittedAt).toISOString().startsWith(day)))}));
 assessments.forEach(a=>{a.questions=db.prepare('SELECT * FROM questions WHERE assessment_id=? ORDER BY position').all(a.id).map(q=>({id:q.id,prompt:q.prompt,options:JSON.parse(q.options_json),correctIndex:q.correct_index,explanation:q.explanation}));a.canEdit=user.role==='admin'||courses.find(c=>c.id===a.course_id)?.owner_id===user.id;});
 return {user:publicUser(user),courses,assessments,assignments,batches,learners,attempts,submissions,trend,training:trainingData(db,user,now),
  summary:{trainees:learners.filter(u=>u.active).length,batches:batches.length,courses:courses.length,average:average(attempts),needsAttention:learners.filter(l=>l.unresolvedCount>0).length,pendingReviews:submissions.filter(s=>s.score===null).length,attempts:attempts.length},
  ...(user.role==='admin'?{users,audit:db.prepare('SELECT a.*,u.name actor_name FROM audit_logs a LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.id DESC LIMIT 100').all(),invitations:db.prepare('SELECT i.id,i.email,i.name,i.role,i.batch_id batchId,b.name batchName,u.name inviterName,i.expires_at expiresAt,i.accepted_at acceptedAt,i.revoked_at revokedAt,i.created_at createdAt FROM invitations i LEFT JOIN batches b ON b.id=i.batch_id LEFT JOIN users u ON u.id=i.invited_by ORDER BY i.created_at DESC LIMIT 100').all(),emailDeliveries:db.prepare('SELECT id,recipient,template,subject,provider,status,error,created_at createdAt FROM email_deliveries ORDER BY created_at DESC LIMIT 30').all()}:{} )};
}
