import {notifyAward} from './push.mjs';
import {emitToBatch} from './realtime.mjs';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {courseAccess,batchAccess,role} from './service.mjs';
import {requireValue} from './security.mjs';
import {transaction} from './db.mjs';
import {evaluate,geometry} from '../shared/spatial.mjs';
import {activityDays,streak as computeStreak} from './study.mjs';

export function recordCoverage(db,user,lesson,duration,ranges){
  if(!Array.isArray(ranges))return;
  requireValue(ranges.length<=2000 && ranges.every(r=>Array.isArray(r)&&r.length===2&&r.every(Number.isFinite)&&r[0]>=0&&r[1]>=r[0]&&r[1]<=duration+.1),400,'Invalid playback ranges.');
  const prior=db.prepare('SELECT * FROM video_coverage WHERE user_id=? AND lesson_id=?').get(user,lesson.id);
  const previous=prior?.source===lesson.video_url && Math.abs(prior.duration-duration)<.5?JSON.parse(prior.ranges):[];
  const merged=[];
  for(const [a,b] of [...previous,...ranges].sort((a,b)=>a[0]-b[0])){
    const tail=merged.at(-1);
    if(tail && a<=tail[1]+.05)tail[1]=Math.max(b,tail[1]);else merged.push([a,b]);
  }
  db.prepare('INSERT OR REPLACE INTO video_coverage VALUES(?,?,?,?,?)').run(user,lesson.id,lesson.video_url,duration,JSON.stringify(merged));
  return covered(db,user,lesson);
}
export function covered(db,user,lesson){
  if(!lesson.video_url)return true;
  const row=db.prepare('SELECT * FROM video_coverage WHERE user_id=? AND lesson_id=? AND source=?').get(user,lesson.id,lesson.video_url);
  if(!row)return false;
  return JSON.parse(row.ranges).reduce((s,[a,b])=>s+b-a,0)>=row.duration-Math.min(.5,row.duration*.01);
}
export function requirements(db,learner,course){
  const lessons=db.prepare('SELECT l.*,c.lesson_id done FROM lessons l JOIN modules m ON m.id=l.module_id LEFT JOIN completions c ON c.lesson_id=l.id AND c.user_id=? WHERE m.course_id=?').all(learner,course);
  const exams=db.prepare('SELECT a.id,a.title,EXISTS(SELECT 1 FROM attempts t WHERE t.user_id=? AND t.assessment_id=a.id AND t.submitted_at IS NOT NULL AND t.score>=a.pass_score) passed FROM assessments a WHERE course_id=? AND published=1').all(learner,course);
  const done=lessons.filter(l=>l.done && covered(db,learner,l)).length;
  const pending=exams.filter(e=>!e.passed).map(e=>e.title);
  return {lessons:lessons.length,done,exams:exams.length,passed:exams.length-pending.length,pending,ready:lessons.length>0 && done===lessons.length && !pending.length};
}
export function issueCourseCertificate(db,{learnerId,learnerName,courseId,courseTitle,trainerId,now=Date.now()}){
  return transaction(db,()=>{
    const existing=db.prepare('SELECT code,issued FROM certificates WHERE learner=? AND course=?').get(learnerId,courseId);
    if(existing)return {id:existing.code,issued:existing.issued,created:false};
    const legacy=db.prepare('SELECT id,issued FROM study_certificates WHERE user_id=? AND course_id=?').get(learnerId,courseId);
    if(legacy)return {id:legacy.id,issued:legacy.issued,created:false};
    const code=randomUUID(),issued=new Date(now).toISOString();
    const inserted=db.prepare('INSERT OR IGNORE INTO certificates(code,learner,course,trainer,title,holder,issued) VALUES(?,?,?,?,?,?,?)').run(code,learnerId,courseId,trainerId||null,courseTitle,learnerName,issued);
    const saved=db.prepare('SELECT code,issued FROM certificates WHERE learner=? AND course=?').get(learnerId,courseId);
    return {id:saved?.code||code,issued:saved?.issued||issued,created:inserted.changes>0};
  });
}
export async function learningTools(db,user,p,url,body,method,realtime,now=Date.now()){
  const arg=k=>method==='GET'?url.searchParams.get(k):body[k];
  if(p.endsWith('/ask') && method==='POST'){
    courseAccess(db,user,body.course);
    requireValue(typeof body.question==='string' && body.question.length<=400,400,'Ask a short question.');
    const words=[...new Set(body.question.toLowerCase().match(/[a-z0-9]{3,}/g)||[])].filter(w=>!['what','how','why','the','are','does','with','can','you','explain','and','for','this','that','about'].includes(w));
    const passagesMatched=[];const frequency=new Map();let documents=0;
    for(const l of db.prepare('SELECT l.id,l.title,l.content,a.subtitle_path FROM lessons l JOIN modules m ON m.id=l.module_id LEFT JOIN media_assets a ON a.lesson_id=l.id WHERE m.course_id=?').all(body.course)){
      const passages=[[null,l.content]];
      if(l.subtitle_path){let raw='';try{raw=await readFile(l.subtitle_path,'utf8')}catch{}
        for(const block of raw.split(/\r?\n\s*\r?\n/)){const lines=block.trim().split(/\r?\n/);const i=lines.findIndex(s=>s.includes('-->'));if(i>=0)passages.push([lines[i].split(' -->')[0],lines.slice(i+1).join(' ')]);}
      }
      for(const [time,text] of passages){if (!text?.trim()) continue;const tokens=new Set(text.toLowerCase().match(/[a-z0-9]+/g));documents++;const matched=words.filter(w=>tokens.has(w));for(const w of matched)frequency.set(w,(frequency.get(w)||0)+1);if(matched.length && matched.length>=Math.ceil(words.length/2))passagesMatched.push({matched,time,text:text.slice(0,650),title:l.title,lessonId:l.id});}
    }
    const hits=passagesMatched.map(({matched,...p})=>({...p,score:matched.reduce((sum,w)=>sum+Math.log(1+documents/(frequency.get(w)||1)),0)}));
    return {hits:hits.sort((a,b)=>b.score-a.score).slice(0,3)};
  }
  const batch=arg('batch');batchAccess(db,user,batch);
  const roster=db.prepare('SELECT u.id,u.name FROM users u JOIN enrollments e ON e.user_id=u.id WHERE e.batch_id=?').all(batch);
  const courses=db.prepare('SELECT c.id,c.title FROM courses c JOIN batch_courses b ON b.course_id=c.id WHERE b.batch_id=? AND c.published=1').all(batch);
  if(p.endsWith('/practical-award') && method==='POST'){
    role(user,'trainer','admin');const m=roster.find(r=>r.id===body.learner);requireValue(m,404,'Learner unavailable.');
    const runs=db.prepare('SELECT * FROM spatial_runs WHERE learner=? AND batch=? AND finished IS NOT NULL AND hinted=0').all(m.id,batch);
    const mastered=new Set(runs.filter(r=>r.variant<100 && evaluate(geometry(r.variant),JSON.parse(r.marks)).met).map(r=>r.variant));
    requireValue(mastered.size>=2,409,'Independent passes on two different parts required.');
    const added=db.prepare('INSERT OR IGNORE INTO spatial_awards(code,batch,learner,holder,title,trainer) VALUES(?,?,?,?,?,?)').run(randomUUID(),batch,m.id,m.name,'Spatial support placement',user.id);
    if(added.changes)await notifyAward(db,m.id);
    emitToBatch(db,realtime,batch,'practical.updated',{kind:'practical-award',batchId:batch,learnerId:m.id});
  }else if(p.endsWith('/award') && method==='POST'){
    role(user,'trainer','admin');const member=roster.find(m=>m.id===body.learner),course=courses.find(c=>c.id===body.course);
    requireValue(member&&course,400,'Select an assigned learner and course.');
    requireValue(requirements(db,member.id,course.id).ready,409,'Complete every lesson, video and published assessment first.');
    const award=issueCourseCertificate(db,{learnerId:member.id,learnerName:member.name,courseId:course.id,courseTitle:course.title,trainerId:user.id,now});
    if(award.created)await notifyAward(db,member.id);
    emitToBatch(db,realtime,batch,'practical.updated',{kind:'award',batchId:batch,learnerId:member.id});
  }else if(p.endsWith('/board') && method==='POST'){role(user,'trainer','admin');db.prepare('INSERT OR REPLACE INTO board_settings VALUES(?,?)').run(batch,body.enabled?1:0);emitToBatch(db,realtime,batch,'practical.updated',{kind:'board',batchId:batch});}
  else requireValue(method==='GET' && p.endsWith('/record'),404,'Unknown operation.');
  const enabled=db.prepare('SELECT enabled FROM board_settings WHERE batch=?').get(batch)?.enabled??1;
  const people=roster.map(m=>{
    const rows=db.prepare('SELECT * FROM spatial_runs WHERE batch=? AND learner=? AND finished IS NOT NULL ORDER BY finished DESC').all(batch,m.id);
    const met=r=>evaluate(geometry(r.variant),JSON.parse(r.marks)).met;
    const latest=rows[0];
    return {...m,mastered:new Set(rows.filter(r=>r.variant<100 && met(r)&&!r.hinted).map(r=>r.variant)).size,action:!latest?'Awaiting first attempt':!met(latest)?'Review support placement':latest.hinted?'Retry without a hint':'Independent placement demonstrated',feedback:latest?.feedback};
  });
  const days=activityDays(db,user.id);
  const streak=computeStreak(days,now).current;
  const log=db.prepare("SELECT action,created_at FROM audit_logs WHERE actor_id=? AND action IN ('auth.login','auth.logout') ORDER BY id DESC LIMIT 6").all(user.id);
  const attendance=db.prepare("SELECT a.status,t.title,t.starts_at FROM attendance a JOIN training_sessions t ON a.session_id=t.id WHERE t.batch_id=? AND a.user_id=? ORDER BY t.starts_at DESC LIMIT 31").all(batch,user.id);
  const mine=user.role==='trainee'?courses.map(c=>({...c,...requirements(db,user.id,c.id)})):[];
  return {mine,streak,log,attendance,enabled,board:enabled?people.filter(m=>m.mastered).map(({name,mastered})=>({name,mastered})).sort((a,b)=>b.mastered-a.mastered):[],people:people.filter(m=>user.role!=='trainee'||m.id===user.id),courses,certs:db.prepare('SELECT c.* FROM certificates c JOIN enrollments e ON e.user_id=c.learner JOIN batch_courses b ON b.course_id=c.course AND b.batch_id=e.batch_id WHERE e.batch_id=? AND (?!=\'trainee\' OR c.learner=?)').all(batch,user.role,user.id).concat(db.prepare("SELECT * FROM spatial_awards WHERE batch=? AND (?!='trainee' OR learner=?)").all(batch,user.role,user.id))};
}

