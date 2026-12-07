import {role,courseAccess} from './service.mjs';
import {integer} from './security.mjs';
import {transaction,audit} from './db.mjs';

export function learnerRoute(db,{user,method,path,body,now}){
 let match;
 if(['PUT','DELETE'].includes(method)&&(match=path.match(/^\/api\/me\/bookmarks\/([^/]+)$/))){
  role(user,'trainee');const courseId=match[1];
  if(method==='PUT')courseAccess(db,user,courseId);
  transaction(db,()=>{
   if(method==='PUT')db.prepare('INSERT OR IGNORE INTO course_bookmarks VALUES(?,?,?)').run(user.id,courseId,now);
   else db.prepare('DELETE FROM course_bookmarks WHERE user_id=? AND course_id=?').run(user.id,courseId);
   audit(db,user,method==='PUT'?'course.saved':'course.unsaved','course',courseId);
  });return {status:200,body:{ok:true}};
 }
 if(method==='PUT'&&path==='/api/me/learning-goal'){
  role(user,'trainee');const target=integer(body.weeklyLessonGoal,'Weekly lesson goal',1,50);
  transaction(db,()=>{db.prepare('INSERT INTO learner_preferences VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET weekly_lesson_goal=excluded.weekly_lesson_goal,updated_at=excluded.updated_at').run(user.id,target,now);audit(db,user,'learning_goal.updated','user',user.id,{weeklyLessonGoal:target})});return {status:200,body:{ok:true}};
 }
 return null;
}
