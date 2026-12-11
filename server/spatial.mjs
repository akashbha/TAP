import {randomUUID} from 'node:crypto';
import {transaction} from './db.mjs';
import {batchAccess,role} from './service.mjs';
import {requireValue,string} from './security.mjs';
import {geometry,evaluate,supportCoach} from '../shared/spatial.mjs';
import {emitToLearnerStaff} from './realtime.mjs';

function retentionBaseline(db,batch,learner){
  return db.prepare(`SELECT r.id,r.finished FROM spatial_runs r
    WHERE r.batch=? AND r.learner=? AND r.finished IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM spatial_retention t WHERE t.baseline_id=r.id OR t.run_id=r.id)
    ORDER BY r.finished,r.rowid LIMIT 1`).get(batch,learner);
}
function present(row){
  const marks=JSON.parse(row.marks || '[]');
  const job=geometry(row.variant);
  const attempt = {...row, marks, name:job.name, result:row.finished ? evaluate(job,marks) : null};
  return {...attempt, coach:supportCoach(attempt)};
}
export function spatial(db,{user,body,method,path,now,url,realtime}){
  const batch=method==='GET'?url.searchParams.get('batchId'):body.batchId;
  batchAccess(db,user,batch);
  const withEvidence = row => {
    const completed = db.prepare('SELECT variant,marks FROM spatial_runs WHERE batch=? AND learner=? AND finished IS NOT NULL AND hinted=0').all(batch,row.learner);
    const qualifiedParts = new Set(completed.filter(run => run.variant<100 && evaluate(geometry(run.variant),JSON.parse(run.marks)).met).map(run => run.variant)).size;
    const award = db.prepare('SELECT code,holder,title,trainer,issued FROM spatial_awards WHERE batch=? AND learner=?').get(batch,row.learner) || null;
    return {
      ...present(row),
      delayedCheck: db.prepare("SELECT baseline_id FROM spatial_retention WHERE run_id=?").get(row.id) || null,
      qualifiedParts,
      award,
      retention: (() => {
        const baseline=retentionBaseline(db,batch,row.learner);
        return baseline ? {baseline:baseline.id,due:new Date(baseline.finished+86400000).toISOString()} : null;
      })(),
      observations: db.prepare('SELECT kind,layer,decision,recorded FROM spatial_observations WHERE run_id=? ORDER BY recorded').all(row.id)
    };
  };
  const rows=()=>db.prepare(`SELECT r.*,u.name AS learnerName FROM spatial_runs r JOIN users u ON r.learner=u.id
    JOIN enrollments e ON e.user_id=r.learner AND e.batch_id=r.batch WHERE r.batch=? AND (?!='trainee' OR r.learner=?) ORDER BY r.rowid DESC`).all(batch,user.role,user.id);
  if(method==='GET' && path.endsWith('/spatial')) return {status:200,body:rows().map(withEvidence)};
  requireValue(method==='POST',405,'Unsupported operation.');
    return transaction(db,()=>{
    let targetLearner=user.id;
    if(path.endsWith('/start')){
      role(user,'trainee');
      requireValue(db.prepare('SELECT 1 FROM practical_labs WHERE batch_id=?').get(batch),409,'Enable the practical first.');
      const history=rows();
      if(!history.some(r=>r.finished===null)) {
        if(body.retention){
          const baseline=retentionBaseline(db,batch,user.id);
          requireValue(baseline && new Date(now)-new Date(baseline.finished)>=86400000,409,'The delayed check opens 24 hours after your baseline attempt.');
        }
        const generated=history.filter(r=>r.variant>=100).length;
        const variant=(body.fresh || body.retention) ? 100+generated%64 : history.length ? present(history[0]).coach.nextVariant : 0;
        const runId=randomUUID();
        db.prepare('INSERT INTO spatial_runs(id,batch,learner,variant,started) VALUES(?,?,?,?,?)').run(runId,batch,user.id,variant,now);
        if(body.retention)db.prepare('INSERT INTO spatial_retention VALUES(?,?)').run(runId,retentionBaseline(db,batch,user.id).id);
      }
    }else{
      const row=rows().find(r=>r.id===body.id);
      requireValue(row,404,'Attempt unavailable.');
      targetLearner=row.learner;
      if(path.endsWith('/review')){
        role(user,'trainer','admin');
        const note=string(body.note,'Feedback',{max:1200});
        requireValue(row.finished && (!row.feedback || row.feedback===note),409,'Review unavailable.');
        if(!row.feedback) db.prepare('UPDATE spatial_runs SET feedback=?,reviewer=? WHERE id=?').run(note,user.id,row.id);
      }else{
        role(user,'trainee');
        if(path.endsWith('/observation')){
          requireValue(!row.finished,409,'Attempt complete.');
          const {kind,layer,decision}=body;
          requireValue(kind==='lesson' || (kind==='inspection' && Number.isInteger(layer) && layer>=0 && layer<=geometry(row.variant).height && ['needs-support','self-supported'].includes(decision)),400,'Invalid observation.');
          const existing=db.prepare('SELECT layer,decision FROM spatial_observations WHERE run_id=? AND kind=?').get(row.id,kind);
          requireValue(!existing || kind==='lesson' || (existing.layer===layer && existing.decision===decision),409,'The first inspection is already recorded.');
          db.prepare('INSERT OR IGNORE INTO spatial_observations VALUES(?,?,?,?,?)').run(row.id,kind,kind==='inspection'?layer:null,kind==='inspection'?decision:null,now);
        }else if(path.endsWith('/hint')){
          requireValue(!row.finished,409,'Attempt complete.');
          db.prepare('UPDATE spatial_runs SET hinted=1 WHERE id=?').run(row.id);
        }else{
          requireValue(path.endsWith('/submit'),404,'Unknown operation.');
          const marks=body.marks;
          requireValue(Array.isArray(marks) && marks.length<=81 && marks.every(k=>typeof k==='string' && /^[0-8],[0-8]$/.test(k)) && new Set(marks).size===marks.length,400,'Invalid plate selection.');
          const saved=JSON.stringify([...marks].sort());
          requireValue(!row.finished || row.marks===saved,409,'Attempt already submitted.');
          if(!row.finished) db.prepare('UPDATE spatial_runs SET marks=?,finished=? WHERE id=?').run(saved,now,row.id);
        }
      }
    }
    emitToLearnerStaff(db,realtime,targetLearner,'practical.updated',{kind:'spatial',batchId:batch});
    return {status:200,body:rows().map(withEvidence)};
  });
}

