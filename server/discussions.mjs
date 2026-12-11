import {randomUUID} from 'node:crypto';
import {audit,transaction} from './db.mjs';
import {courseAccess} from './service.mjs';
import {requireValue,string} from './security.mjs';
import {emitToCourse} from './realtime.mjs';
import {notifyUsers} from './push.mjs';

function canModerateCourse(db,user,course){
 if(user.role==='admin'||course.owner_id===user.id)return true;
 if(user.role!=='trainer')return false;
 return Boolean(db.prepare('SELECT 1 FROM batch_courses bc JOIN batches b ON b.id=bc.batch_id WHERE bc.course_id=? AND b.trainer_id=?').get(course.id,user.id));
}

function serializeReply(r,canMod,viewerId){
 return {
  id:r.id,
  threadId:r.thread_id,
  parentReplyId:r.parent_reply_id||null,
  authorId:r.author_id,
  authorName:r.author_name,
  authorRole:r.author_role,
  authorAvatarUrl:r.author_avatar||'',
  body:r.body,
  isAnswer:Boolean(r.is_answer),
  canDelete:canMod||r.author_id===viewerId,
  createdAt:r.created_at
 };
}

function loadThreads(db,user,course,lessonId=''){
 const canMod=canModerateCourse(db,user,course);
 const where=lessonId?'t.course_id=? AND t.lesson_id=?':'t.course_id=?';
 const params=lessonId?[course.id,lessonId]:[course.id];
 const rows=db.prepare(`
  SELECT t.*,u.name author_name,u.role author_role,u.avatar_url author_avatar,l.title lesson_title,m.title module_title
  FROM lesson_threads t
  JOIN users u ON u.id=t.author_id
  JOIN lessons l ON l.id=t.lesson_id
  JOIN modules m ON m.id=l.module_id
  WHERE ${where}
  ORDER BY t.pinned DESC,t.updated_at DESC
 `).all(...params);
 const repliesByThread=new Map();
 if(rows.length){
  const allReplies=db.prepare(`
   SELECT r.*,u.name author_name,u.role author_role,u.avatar_url author_avatar
   FROM lesson_replies r
   JOIN lesson_threads t ON t.id=r.thread_id
   JOIN users u ON u.id=r.author_id
   WHERE t.course_id=?
   ORDER BY r.created_at ASC
  `).all(course.id);
  for(const r of allReplies){
   if(!repliesByThread.has(r.thread_id))repliesByThread.set(r.thread_id,[]);
   repliesByThread.get(r.thread_id).push(serializeReply(r,canMod,user.id));
  }
 }
 return {
  canModerate:canMod,
  threads:rows.map(t=>({
   id:t.id,
   courseId:t.course_id,
   lessonId:t.lesson_id,
   lessonTitle:t.lesson_title,
   moduleTitle:t.module_title,
   authorId:t.author_id,
   authorName:t.author_name,
   authorRole:t.author_role,
   authorAvatarUrl:t.author_avatar||'',
   title:t.title,
   body:t.body,
   pinned:Boolean(t.pinned),
   resolved:Boolean(t.resolved),
   canResolve:canMod||t.author_id===user.id,
   canDelete:canMod||t.author_id===user.id,
   createdAt:t.created_at,
   updatedAt:t.updated_at,
   replies:repliesByThread.get(t.id)||[]
  }))
 };
}

export function discussionsRoute(db,{user,method,path,body,now,url,realtime}){
 let match;
 if((match=path.match(/^\/api\/courses\/([^/]+)\/discussions$/))){
  const course=courseAccess(db,user,match[1]);
  if(method==='GET'){
   const lessonId=url.searchParams.get('lessonId')||'';
   if(lessonId){
    requireValue(db.prepare('SELECT 1 FROM lessons l JOIN modules m ON m.id=l.module_id WHERE l.id=? AND m.course_id=?').get(lessonId,course.id),404,'Lesson not found in this course.');
   }
   return {status:200,body:loadThreads(db,user,course,lessonId)};
  }
  if(method==='POST'){
   const lessonId=string(body.lessonId,'Lesson',{max:200});
   requireValue(db.prepare('SELECT 1 FROM lessons l JOIN modules m ON m.id=l.module_id WHERE l.id=? AND m.course_id=?').get(lessonId,course.id),404,'Lesson not found in this course.');
   const title=string(body.title,'Question title',{min:1,max:200});
   const text=string(body.body,'Question details',{min:1,max:4000});
   requireValue(db.prepare('SELECT COUNT(*) n FROM lesson_threads WHERE author_id=? AND created_at>?').get(user.id,now-60000).n<15,429,'Please wait a moment before posting more questions.');
   const id=randomUUID();
   transaction(db,()=>{
    db.prepare('INSERT INTO lesson_threads(id,course_id,lesson_id,author_id,title,body,pinned,resolved,created_at,updated_at) VALUES(?,?,?,?,?,?,0,0,?,?)').run(id,course.id,lessonId,user.id,title,text,now,now);
    audit(db,user,'discussion.created','lesson_thread',id,{courseId:course.id,lessonId});
   });
   emitToCourse(db,realtime,course.id,'discussion.updated',{courseId:course.id,lessonId,threadId:id});
   const result=loadThreads(db,user,course,lessonId);
   return {status:201,body:{id,thread:result.threads.find(t=>t.id===id)}};
  }
 }

 if(method==='POST'&&(match=path.match(/^\/api\/discussions\/([^/]+)\/replies$/))){
  const thread=db.prepare('SELECT * FROM lesson_threads WHERE id=?').get(match[1]);
  requireValue(thread,404,'Discussion thread not found.');
  courseAccess(db,user,thread.course_id);
  const text=string(body.body,'Reply',{min:1,max:4000});
  const parentId=body.parentReplyId?string(body.parentReplyId,'Parent reply',{max:200}):null;
  if(parentId){
   requireValue(db.prepare('SELECT 1 FROM lesson_replies WHERE id=? AND thread_id=?').get(parentId,thread.id),400,'Parent reply does not belong to this thread.');
  }
  requireValue(db.prepare('SELECT COUNT(*) n FROM lesson_replies WHERE author_id=? AND created_at>?').get(user.id,now-60000).n<30,429,'Please wait a moment before posting more replies.');
  const id=randomUUID();
  transaction(db,()=>{
   db.prepare('INSERT INTO lesson_replies(id,thread_id,author_id,parent_reply_id,body,is_answer,created_at) VALUES(?,?,?,?,?,0,?)').run(id,thread.id,user.id,parentId,text,now);
   db.prepare('UPDATE lesson_threads SET updated_at=? WHERE id=?').run(now,thread.id);
   audit(db,user,'discussion.replied','lesson_thread',thread.id,{replyId:id});
  });
  emitToCourse(db,realtime,thread.course_id,'discussion.updated',{courseId:thread.course_id,lessonId:thread.lesson_id,threadId:thread.id,replyId:id});
  if(thread.author_id!==user.id){
   void notifyUsers(db,[thread.author_id],{title:`New reply: ${thread.title}`,body:`${user.name}: ${text.slice(0,110)}`});
  }
  return {status:201,body:{id}};
 }

 if(method==='PATCH'&&(match=path.match(/^\/api\/discussions\/([^/]+)$/))){
  const thread=db.prepare('SELECT * FROM lesson_threads WHERE id=?').get(match[1]);
  requireValue(thread,404,'Discussion thread not found.');
  const course=courseAccess(db,user,thread.course_id);
  const canMod=canModerateCourse(db,user,course);
  if(body.pinned!==undefined){
   requireValue(canMod,403,'Only instructors or admins can pin discussions.');
   requireValue(typeof body.pinned==='boolean',400,'Pinned must be true or false.');
  }
  if(body.resolved!==undefined){
   requireValue(canMod||thread.author_id===user.id,403,'Only instructors, admins, or the author can resolve this thread.');
   requireValue(typeof body.resolved==='boolean',400,'Resolved must be true or false.');
  }
  if(body.answerReplyId!==undefined){
   requireValue(canMod,403,'Only instructors or admins can mark an accepted answer.');
   if(body.answerReplyId!==null){
    requireValue(typeof body.answerReplyId==='string'&&db.prepare('SELECT 1 FROM lesson_replies WHERE id=? AND thread_id=?').get(body.answerReplyId,thread.id),404,'Reply not found in this thread.');
   }
  }
  transaction(db,()=>{
   if(body.answerReplyId!==undefined){
    db.prepare('UPDATE lesson_replies SET is_answer=CASE WHEN id=? THEN 1 ELSE 0 END WHERE thread_id=?').run(body.answerReplyId||'',thread.id);
   }
   const nextPinned=body.pinned===undefined?thread.pinned:Number(body.pinned);
   const nextResolved=body.resolved!==undefined?Number(body.resolved):(body.answerReplyId?1:thread.resolved);
   db.prepare('UPDATE lesson_threads SET pinned=?,resolved=?,updated_at=? WHERE id=?').run(nextPinned,nextResolved,now,thread.id);
   audit(db,user,'discussion.updated','lesson_thread',thread.id,{pinned:Boolean(nextPinned),resolved:Boolean(nextResolved),answerReplyId:body.answerReplyId??undefined});
  });
  emitToCourse(db,realtime,thread.course_id,'discussion.updated',{courseId:thread.course_id,lessonId:thread.lesson_id,threadId:thread.id});
  return {status:200,body:{ok:true}};
 }

 if(method==='DELETE'&&(match=path.match(/^\/api\/discussions\/replies\/([^/]+)$/))){
  const reply=db.prepare('SELECT r.*,t.course_id,t.lesson_id FROM lesson_replies r JOIN lesson_threads t ON t.id=r.thread_id WHERE r.id=?').get(match[1]);
  requireValue(reply,404,'Reply not found.');
  const course=courseAccess(db,user,reply.course_id);
  const canMod=canModerateCourse(db,user,course);
  requireValue(canMod||reply.author_id===user.id,403,'You can delete only your own replies.');
  transaction(db,()=>{
   db.prepare('DELETE FROM lesson_replies WHERE id=?').run(reply.id);
   db.prepare('UPDATE lesson_threads SET updated_at=? WHERE id=?').run(now,reply.thread_id);
   audit(db,user,'discussion.reply_deleted','lesson_thread',reply.thread_id,{replyId:reply.id});
  });
  emitToCourse(db,realtime,reply.course_id,'discussion.updated',{courseId:reply.course_id,lessonId:reply.lesson_id,threadId:reply.thread_id});
  return {status:200,body:{ok:true}};
 }

 if(method==='DELETE'&&(match=path.match(/^\/api\/discussions\/([^/]+)$/))){
  const thread=db.prepare('SELECT * FROM lesson_threads WHERE id=?').get(match[1]);
  requireValue(thread,404,'Discussion thread not found.');
  const course=courseAccess(db,user,thread.course_id);
  const canMod=canModerateCourse(db,user,course);
  requireValue(canMod||thread.author_id===user.id,403,'You can delete only your own questions.');
  transaction(db,()=>{
   db.prepare('DELETE FROM lesson_threads WHERE id=?').run(thread.id);
   audit(db,user,'discussion.deleted','lesson_thread',thread.id,{courseId:thread.course_id});
  });
  emitToCourse(db,realtime,thread.course_id,'discussion.updated',{courseId:thread.course_id,lessonId:thread.lesson_id,threadId:thread.id});
  return {status:200,body:{ok:true}};
 }

 return null;
}
