import {randomUUID} from 'node:crypto';
import {transaction} from './db.mjs';
import {batchAccess,role} from './service.mjs';
import {requireValue,string} from './security.mjs';
import {geometry,evaluate,supportCoach} from '../shared/spatial.mjs';

function present(row){
  const marks=JSON.parse(row.marks || '[]');
  const job=geometry(row.variant);
  const attempt = {...row, marks, name:job.name, result:row.finished ? evaluate(job,marks) : null};
  return {...attempt, coach:supportCoach(attempt)};
}
export function spatial(db,{user,body,method,path,now,url}){
  const batch=method==='GET'?url.searchParams.get('batchId'):body.batchId;
  batchAccess(db,user,batch);
  const withEvidence = row => {
    const completed = db.prepare('SELECT variant,marks FROM spatial_runs WHERE batch=? AND learner=? AND finished IS NOT NULL AND hinted=0').all(batch,row.learner);
    const qualifiedParts = new Set(completed.filter(run => evaluate(geometry(run.variant),JSON.parse(run.marks)).met).map(run => run.variant)).size;
    const award = db.prepare('SELECT code,holder,title,trainer,issued FROM spatial_awards WHERE batch=? AND learner=?').get(batch,row.learner) || null;
    return {
      ...present(row),
      qualifiedParts,
      award,
      observations: db.prepare('SELECT kind,layer,decision,recorded FROM spatial_observations WHERE run_id=? ORDER BY recorded').all(row.id)
    };
  };
  const rows=()=>db.prepare(`SELECT r.*,u.name AS learnerName FROM spatial_runs r JOIN users u ON r.learner=u.id
    JOIN enrollments e ON e.user_id=r.learner AND e.batch_id=r.batch WHERE r.batch=? AND (?!='trainee' OR r.learner=?) ORDER BY r.rowid DESC`).all(batch,user.role,user.id);
  if(method==='GET' && path.endsWith('/spatial')) return {status:200,body:rows().map(withEvidence)};
  requireValue(method==='POST',405,'Unsupported operation.');
  return transaction(db,()=>{
    if(path.endsWith('/start')){
      role(user,'trainee');
      requireValue(db.prepare('SELECT 1 FROM practical_labs WHERE batch_id=?').get(batch),409,'Enable the practical first.');
      const history=rows();
      if(!history.some(r=>r.finished===null)) db.prepare('INSERT INTO spatial_runs(id,batch,learner,variant,started) VALUES(?,?,?,?,?)').run(randomUUID(),batch,user.id,history.length ? present(history[0]).coach.nextVariant : 0,now);
    }else{
      const row=rows().find(r=>r.id===body.id);
      requireValue(row,404,'Attempt unavailable.');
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
    return {status:200,body:rows().map(withEvidence)};
  });
}
