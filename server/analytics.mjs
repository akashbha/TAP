import {learnerAccess,publicUser,workspace} from './service.mjs';

// Derive this view from the caller's scoped workspace, never the target's workspace.
export function progressDetail(db,user,id,now=Date.now()){
 const target=learnerAccess(db,user,id),data=workspace(db,user,now);
 const own=user.role==='trainee';
 const member=own?null:data.learners.find(l=>l.id===id);
 const ids=new Set(own?data.courses.map(c=>c.id):member.courseProgress.map(c=>c.courseId));
 const completed=new Set(db.prepare('SELECT lesson_id FROM completions WHERE user_id=?').all(id).map(l=>l.lesson_id));
 const courses=data.courses.filter(c=>ids.has(c.id)).map(c=>({id:c.id,title:c.title,total:c.total,image:c.image,color:c.color,completed:c.lessonItems.filter(l=>completed.has(l.id)).length,modules:c.moduleItems.map(m=>({id:m.id,title:m.title,total:m.lessons.length,completed:m.lessons.filter(l=>completed.has(l.id)).length}))}));
 const attempts=data.attempts.filter(a=>a.userId===id&&ids.has(a.courseId));
 const assignments=data.assignments.filter(a=>ids.has(a.course_id)).map(a=>({id:a.id,title:a.title,courseId:a.course_id,dueOn:a.due_on,maxScore:a.max_score,submission:data.submissions.find(s=>s.userId===id&&s.assignmentId===a.id)||null}));
 const sessions=data.training.sessions.filter(s=>own||s.roster?.some(r=>r.id===id)).map(s=>({id:s.id,title:s.title,startsAt:s.starts_at,batchName:s.batch_name,attendance:own?s.attendance:s.roster.find(r=>r.id===id)}));
 return {learner:publicUser(target),batches:data.batches.filter(b=>own||b.traineeIds.includes(id)).map(b=>({id:b.id,name:b.name})),courses,attempts,assignments,sessions,plans:data.training.plans.filter(p=>p.user_id===id),assessments:data.assessments.filter(a=>ids.has(a.course_id)).map(a=>({id:a.id,title:a.title,courseId:a.course_id,passScore:a.pass_score}))};
}
