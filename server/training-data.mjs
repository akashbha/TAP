export function trainingData(db,user,now=Date.now()){
 const visibleBatch=id=>user.role==='admin'||Boolean(user.role==='trainer'?db.prepare('SELECT 1 FROM batches WHERE id=? AND trainer_id=?').get(id,user.id):db.prepare('SELECT 1 FROM enrollments WHERE batch_id=? AND user_id=?').get(id,user.id));
 const sessions=db.prepare('SELECT s.*,b.name batch_name,c.title course_title FROM training_sessions s JOIN batches b ON b.id=s.batch_id LEFT JOIN courses c ON c.id=s.course_id ORDER BY s.starts_at DESC').all().filter(s=>visibleBatch(s.batch_id)).map(s=>{
  const own=db.prepare('SELECT status,note FROM attendance WHERE session_id=? AND user_id=?').get(s.id,user.id);
  if(user.role==='trainee')return {...s,attendance:own||null};
  const roster=db.prepare("SELECT u.id,u.name,u.email,a.status,a.note FROM enrollments e JOIN users u ON u.id=e.user_id LEFT JOIN attendance a ON a.user_id=u.id AND a.session_id=? WHERE e.batch_id=? AND u.role='trainee' AND u.active=1 ORDER BY u.name").all(s.id,s.batch_id);
  return {...s,roster,recorded:roster.filter(p=>p.status).length};
 });
 const announcements=db.prepare('SELECT a.*,b.name batch_name,u.name author_name FROM announcements a JOIN batches b ON b.id=a.batch_id JOIN users u ON u.id=a.created_by ORDER BY a.created_at DESC').all().filter(a=>visibleBatch(a.batch_id)).map(a=>({...a,read:Boolean(db.prepare('SELECT 1 FROM announcement_reads WHERE announcement_id=? AND user_id=?').get(a.id,user.id))}));
 const planVisible=(uid,cid)=>user.role==='admin'||(user.role==='trainee'?uid===user.id&&Boolean(db.prepare('SELECT 1 FROM courses c JOIN batch_courses bc ON bc.course_id=c.id JOIN enrollments e ON e.batch_id=bc.batch_id WHERE c.id=? AND c.published=1 AND e.user_id=?').get(cid,user.id)):Boolean(db.prepare('SELECT 1 FROM enrollments e JOIN batches b ON b.id=e.batch_id JOIN batch_courses bc ON bc.batch_id=b.id WHERE e.user_id=? AND bc.course_id=? AND b.trainer_id=?').get(uid,cid,user.id)));
 const plans=db.prepare('SELECT p.*,u.name trainee_name,c.title course_title,t.name trainer_name FROM learning_plans p JOIN users u ON u.id=p.user_id JOIN courses c ON c.id=p.course_id JOIN users t ON t.id=p.created_by ORDER BY p.created_at DESC').all().filter(p=>planVisible(p.user_id,p.course_id)).map(p=>{
  const qualifying=p.status==='resolved'?(p.qualifying_attempt_id?db.prepare('SELECT id,score FROM attempts WHERE id=? AND user_id=?').get(p.qualifying_attempt_id,p.user_id):null):p.target_score==null?null:db.prepare('SELECT at.id,at.score FROM attempts at JOIN assessments a ON a.id=at.assessment_id WHERE at.user_id=? AND a.course_id=? AND at.started_at>=? AND at.submitted_at IS NOT NULL AND at.score>=? ORDER BY at.submitted_at DESC LIMIT 1').get(p.user_id,p.course_id,p.created_at,p.target_score);
  return {...p,qualifyingAttempt:qualifying||null};
 });
 const records=sessions.flatMap(s=>user.role==='trainee'?(s.attendance?[s.attendance]:[]):s.roster.filter(p=>p.status));
 const eligible=records.filter(a=>a.status!=='excused'),attended=eligible.filter(a=>['present','late'].includes(a.status)).length;
 return {sessions,announcements,plans,summary:{attendanceRate:eligible.length?Math.round(attended/eligible.length*100):null,attendanceRecorded:records.length,upcoming:sessions.filter(s=>s.starts_at+s.duration_minutes*60000>=now).length,unreadAnnouncements:announcements.filter(a=>!a.read).length,openPlans:plans.filter(p=>p.status!=='resolved').length}};
}
