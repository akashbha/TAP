import {CompetencyRecord} from './TrainingTools';
import SpatialLab from './SpatialLab';
import React, {useEffect, useState} from 'react';
import {api} from './api';
import PrintStudio from './PrintStudio';
import {useRealtime} from './realtime';

export default function PracticalLab({user}) {
  const [batch, setBatch] = useState('');
  const [data, setData] = useState(null);
  const [lab, setLab] = useState(null);
  const [run, setRun] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, refresh] = useState(0);
  const staff = user.role !== 'trainee';
  useEffect(() => {
    let current = true;
    async function load() {
      const result = await api('/practical?batchId=' + encodeURIComponent(batch));
      const report = staff && result.batchId ? await api('/lab/overview?batchId=' + encodeURIComponent(result.batchId)) : null;
      if (current) { setData(result); setLab(report); }
    }
    load().catch(e => current && setError(e.message));
    return () => {current = false;};
  }, [batch, revision, staff]);
  useRealtime(['practical.updated','workspace.updated','realtime.reconnected'], () => {refresh(v => v + 1);});
  async function action(path, method, body, showRun = false) {
    setError(''); setBusy(true);
    try {
      const result = await api(path, {method, body});
      if (showRun) setRun(result);
      refresh(n => n + 1);
    } catch(e) {setError(e.message);} finally {setBusy(false);}
  }
  const selected = data?.batches.find(b => b.id === data.batchId);
  const step = run?.steps.find(s => s.key === run.nextStep);
  const event = (kind, choiceKey) => action('/practical/runs/' + run.id + '/events','POST',{kind, stepKey:step.key, choiceKey},true);
  return <section className="lab-work"><h1>Print preparation lab</h1>
    {error && <p role="alert">{error}</p>}
    {!data ? <p>Loading lab…</p> : <fieldset disabled={busy}>
      <label htmlFor="practical-batch-select">Training batch <select id="practical-batch-select" name="batchId" value={data.batchId || ''} onChange={e => {setBatch(e.target.value);setData(null);setRun(null);setLab(null);}}>{data.batches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
      {!selected ? <p>No assigned batches.</p> : <>
      <section className="surface"><h2>FFF print preparation</h2><p>Inspect the printer in 3D, orient a prototype and prepare its print settings. Your trainer can replay each recorded decision.</p>
      {!selected.enabled ? staff ? <button onClick={() => action('/practical/enable','POST',{batchId:selected.id})}>Enable practical for this batch</button> : <p>Your trainer can enable this practical.</p> : !staff && <button onClick={() => action('/practical/runs','POST',{batchId:selected.id},true)}>Start or resume practical</button>}
      </section>
      {selected.enabled && <SpatialLab key={selected.id} batch={selected.id} staff={staff}/>}
      {run && <section className="surface"><h2>{run.name}</h2><p>Job ticket · Contact face: {run.specs.face} · Material: {run.specs.material} · Unsupported region: {run.specs.support} · Nozzle: {run.specs.nozzle} mm · Layer: {run.specs.layer} mm</p>
      <PrintStudio key={run.id} run={run} step={step} onEvent={event} staff={staff}/>
      <h3>Attempt timeline</h3><ol>{run.events.map(e => <li key={e.sequence}>{e.label} · {e.kind === 'hint' ? 'Hint used' : e.choice} {e.correct === null ? '' : e.correct ? '✓' : '· Needs practice'} <small>{e.explanation}</small></li>)}</ol>
      {run.completedAt && <><strong>{run.score}% · {run.independent ? 'Independent pass' : 'Practice completed'}</strong><p>{run.events.filter(e => e.correct === false).map(e => 'Practise ' + e.label.toLowerCase()).join(' · ')}</p>
      {run.review ? <p>{run.review.reviewer} · {run.review.disposition} · {run.review.note}</p> : staff && <form onSubmit={e => {e.preventDefault();const f=new FormData(e.currentTarget);action('/practical/runs/'+run.id+'/review','POST',Object.fromEntries(f),true);}}><label htmlFor="practical-review-note">Training feedback <input id="practical-review-note" name="note" required maxLength={2000}/></label><select id="practical-review-disposition" aria-label="Review outcome" name="disposition"><option value="practice">Assign further practice</option>{run.independent && <option value="approved">Approve independent attempt</option>}</select><button>Save review</button></form>}</>}</section>}
      <section className="surface"><h2>Latest practical skills</h2><div className="table-wrap"><table><thead><tr><th>Learner</th>{data.skills.map(s => <th key={s.key}>{s.label}</th>)}</tr></thead><tbody>{data.heatmap.map(l => <tr key={l.id}><td>{l.name}</td>{data.skills.map(s => <td key={s.key}>{l.outcomes[s.key] === undefined ? 'Unassessed' : l.outcomes[s.key] ? 'Met' : 'Practise'}</td>)}</tr>)}</tbody></table></div>
      <h3>Attempt history</h3>{data.runs.map(r => <button key={r.id} onClick={() => action('/practical/runs/'+r.id,'GET',undefined,true)}>{r.learner} · {r.variantId} · {r.score ?? 'In progress'}{r.score != null && '%'} · {new Date(r.startedAt).toLocaleString()}</button>)}</section>
      <CompetencyRecord key={selected.id+revision} batch={selected.id} staff={staff}/>{lab && <LabRecords lab={lab} admin={user.role==='admin'} action={action}/>}</>}</fieldset>}</section>;
}
function LabRecords({lab,admin,action}) {
  const submit = (path, method) => e => {
    e.preventDefault(); const body = Object.fromEntries(new FormData(e.currentTarget));
    if ('available' in body) {body.available=Number(body.available);body.used=Number(body.used);}
    action('/lab/'+path,method,{...body,batchId:lab.batchId});
  };
  const stations = (idPrefix) => <select id={`${idPrefix}-station`} name="equipmentId" aria-label="Station">{lab.equipment.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}</select>;
  return <section className="surface"><h2>Lab usage and faculty coverage</h2><p>{lab.since} to {lab.today} · {lab.totals.used}/{lab.totals.available} logged minutes · {lab.totals.utilisation==null?'No utilisation data':Math.round(100*lab.totals.utilisation)+'% utilisation'} · Faculty evidence for {lab.totals.facultyCovered}/{lab.equipment.length} stations.</p>
  <form onSubmit={submit('equipment','POST')}><label htmlFor="lab-station-label">Station name <input id="lab-station-label" name="label" required/></label><label htmlFor="lab-tracked-from">Tracking starts <input id="lab-tracked-from" type="date" name="trackedFrom" required defaultValue={lab.today} max={lab.today}/></label><button>Add station</button></form>
  {lab.equipment.length>0 && <><form onSubmit={submit('usage','PUT')}>{stations('usage')}<label htmlFor="lab-usage-day">Usage date <input id="lab-usage-day" type="date" name="day" defaultValue={lab.today} max={lab.today} required/></label><label htmlFor="lab-usage-available">Available minutes <input id="lab-usage-available" type="number" min="0" max="1440" name="available" required/></label><label htmlFor="lab-usage-used">Used minutes <input id="lab-usage-used" type="number" min="0" max="1440" name="used" required/></label><button>Record usage</button></form>
  {admin && lab.leadTrainerId && <form onSubmit={submit('faculty','PUT')}>{stations('faculty')}<input id="lab-faculty-trainer" type="hidden" name="trainerId" value={lab.leadTrainerId}/><label htmlFor="lab-faculty-day">Training date <input id="lab-faculty-day" type="date" name="day" required defaultValue={lab.today} max={lab.today}/></label><label htmlFor="lab-faculty-evidence">Training evidence for {lab.leadTrainer} <input id="lab-faculty-evidence" name="evidence" required/></label><button>Record faculty training</button></form>}</>}
  <h3>Experimental next-attempt estimate</h3><p>Trained on simulated learners. Requires two completed attempts. Validation on {lab.benchmark.testLearners} held-out simulated learners: precision {Math.round(100*lab.benchmark.evaluation.precision)}%, recall {Math.round(100*lab.benchmark.evaluation.recall)}%.</p>
  {lab.learners.map(l=><p key={l.userId}>{l.name} · {l.completedRuns} completed · {l.score==null?'More attempts needed':Math.round(100*l.score)+'% estimated independent pass'}</p>)}</section>;
}


