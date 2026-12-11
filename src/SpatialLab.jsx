import React,{useEffect,useRef,useState} from 'react';
import {geometry,inspect,footprint,evaluate} from '../shared/spatial.mjs';
import {api} from './api';
import {Solid} from './PrintStudio';
import QRCode from 'qrcode';
import './spatial.css';
import {downloadEvidenceReport} from './evidence-report';
import {useRealtime} from './realtime';

const coords=Array.from({length:81},(_,i)=>({x:i%9,z:Math.floor(i/9)}));
function ReadinessPassport({row,staff,onSign,busy}){
  const [qr,setQr]=useState('');
  const link=row.award && typeof window!=='undefined' ? `${window.location.origin}/?certificate=${encodeURIComponent(row.award.code)}` : '';
  useEffect(()=>{let active=true;setQr('');if(link)QRCode.toDataURL(link,{width:160,margin:1}).then(url=>{if(active)setQr(url)});return()=>{active=false}},[link]);
  return <section className="sp-passport" aria-label="Practical readiness passport">
    <h3>Practical readiness passport</h3><p>{row.learnerName} · Spatial support placement</p>
    <p>{row.qualifiedParts} of 2 assessed parts passed independently</p><small>Generated challenges are practice and do not count toward sign-off.</small>
    {row.award?<><strong>Trainer signed · {row.award.issued} UTC</strong><p><a href={link}>Open verified record</a></p>{qr&&<img src={qr} alt="QR code for the verified practical certificate" width="160" height="160"/>}<p><small>Verification ID · {row.award.code}</small></p></>:
      staff&&row.qualifiedParts>=2?<button disabled={busy} onClick={()=>onSign(row.learner)}>Sign practical readiness</button>:<p>{row.qualifiedParts>=2?'Ready for trainer sign-off':'Complete another part independently to qualify.'}</p>}
    <details><summary>Evidence in this passport</summary><p>Recorded decisions, selected supports, hint use, feedback and results remain visible in each attempt below. The certificate confirms performance in this simplified exercise.</p></details>
  </section>;
}
function SupportLesson({onPlay}){
  const player = useRef(null);
  useEffect(() => {
    const pauseWhenHidden = () => { if (document.hidden) player.current?.pause(); };
    document.addEventListener('visibilitychange', pauseWhenHidden);
    return () => document.removeEventListener('visibilitychange', pauseWhenHidden);
  }, []);
  return <details><summary id="support-lesson">Watch the support placement lesson</summary>
    <video onPlay={onPlay} ref={player} controls playsInline disablePictureInPicture preload="none" style={{width:'100%',maxWidth:800}} aria-label="Support placement worked example" src="/support-placement.webm"/>
    <p>Compare each occupied cell with the layer directly below. In this exercise, a projecting cell needs a pillar when it has no material beneath it. The exercise uses a simplified vertical support rule.</p>
  </details>;
}
function Evidence({row}){
  return <div><strong>{row.name}</strong>{row.delayedCheck && <p>Delayed skill check · baseline attempt {row.delayedCheck.baseline_id}</p>}<p>{row.result.met?'Placement met':'Needs practice'} · {row.hinted?'Hint used':'Unassisted'}</p>
    <p>{row.result.missed} unsupported cells missed · {row.result.extra} unnecessary selections</p>
    <details><summary>Scoring rule and placement evidence</summary>
      <p>A pass requires one pillar beneath every projecting cell with an empty cell directly below it, and zero extra pillars. This grid models vertical support only.</p>
      <p>Selected plate coordinates (x,z): {row.marks.join(' · ') || 'None'}</p>
      <p>Required: {inspect(geometry(row.variant),[],geometry(row.variant).height).map(c=>c.x+','+c.z).join(' · ')}</p>
    </details>
    <p>Lesson playback started during this attempt: {row.observations?.some(o=>o.kind==='lesson')?'Yes':'No record'}</p>
    {row.observations?.filter(o=>o.kind==='inspection').map(o=>{
      const expected=inspect(geometry(row.variant),[],o.layer).length?'needs-support':'self-supported';
      return <p key={o.kind}>Browser simulation · Layer {o.layer+1} · Selected {o.decision} · Expected {expected} · {o.decision===expected?'Correct':'Review needed'}</p>;
    })}
    {row.coach && <aside><h4>Support placement coach</h4><p>{row.coach.advice}</p><p>Recommended part · {row.coach.nextPart}</p><small>Lesson reference · Support placement, 00:03–00:10</small></aside>}
    {row.feedback && <blockquote>{row.feedback}</blockquote>}</div>;
}
function AttemptDebrief({row,batch}){
  const [question,setQuestion]=useState('');
  const [answer,setAnswer]=useState(null);
  const [busy,setBusy]=useState(false);
  const job=geometry(row.variant);
  const expected=inspect(job,[],job.height).map(c=>c.x+','+c.z);
  const missing=expected.filter(cell=>!row.marks.includes(cell));
  const extra=row.marks.filter(cell=>!expected.includes(cell));
  async function explain(event){
    event.preventDefault();
    setBusy(true);
    try{
      const response=await api('/practical/debrief',{method:'POST',body:{batchId:batch,id:row.id,question}});
      setAnswer(response.available?response.answer:`${response.message} Evidence summary: ${missing.length} required cells missed (${missing.join(' · ')||'none'}), ${extra.length} extra (${extra.join(' · ')||'none'}). ${row.coach.advice}`);
    }catch(error){setAnswer(error.message)}finally{setBusy(false)}
  }
  return <section className="sp-passport"><h4>AI attempt debrief</h4><p>Ask about your recorded support decision. Answers use the saved attempt and exercise rule.</p>
    <form onSubmit={explain}><label htmlFor="spatial-debrief-q">Your question <input id="spatial-debrief-q" name="question" value={question} onChange={e=>setQuestion(e.target.value)} required maxLength={400} placeholder="Why did I lose marks?"/></label><button disabled={busy}>{busy?'Preparing answer…':'Explain attempt'}</button></form>
    {answer&&<div role="status"><p>{answer}</p><p><small>Sources: {row.name} saved attempt · layer {job.height+1} · support placement lesson 00:03–00:10</small></p></div>}
  </section>;
}
function Inspector({row,staff,send,batch}){
  const job=geometry(row.variant);
  const [draft,setDraft]=useState([]);
  const [replay,setReplay]=useState(null);
  const [layer,setLayer]=useState(job.height);
  const [angle,setAngle]=useState(-30);
  const [tilt,setTilt]=useState(-22);
  const editing=!row.finished && !staff;
  const marks=replay ?? (row.finished?row.marks:draft);
  const uncovered=inspect(job,marks,layer);
  const showFault=Boolean(row.finished || row.hinted);
  function toggle(x,z){
    const k=x+','+z;
    if(replay!==null)setReplay(old=>old.includes(k)?old.filter(v=>v!==k):[...old,k]);
    else if(editing)setDraft(old=>old.includes(k)?old.filter(v=>v!==k):[...old,k]);
  }
  return <><h3>{row.name}</h3><p>Support the underside of the projecting feature. Select each plate cell that needs a pillar. Rotate the part or scrub the layers to inspect its cross section.</p>
    <div className="sp-layout"><div className="ps-view"><div className="ps-viewport"><div className="ps-world" style={{transform:`rotateX(${tilt}deg) rotateY(${angle}deg)`}}>
    <Solid w={146} d={146} h={5} y={-2.5} color="#637987" grid/>
    {coords.map(({x,z})=>{
      const column=footprint(job.cells,x,z);
      const selected=marks.includes(x+','+z);
      const bottom=column[0]?.y ?? job.height;
      const visible=column.filter(c=>c.y<=layer);
      const fault=showFault && uncovered.some(c=>c.x===x && c.z===z);
      const sx=(x-4)*15,sz=(z-4)*15;
      return <div className="ps-solid" key={x+','+z} onClick={()=>toggle(x,z)}>
        {selected && <Solid x={sx} z={sz} y={Math.max(1,Math.min(layer+1,bottom)*7)} w={7} d={7} h={Math.max(2,Math.min(layer+1,bottom)*14)} color="#ae90e2"/>}
        {visible.map(c=><Solid key={c.y} x={sx} z={sz} y={c.y*14+7} w={14.8} d={14.8} h={14} color={selected?'#a58ade':fault && c.y===layer?'#ffad53':'#6dbdaf'}/>)}
      </div>;
    })}</div></div><div className="ps-tools"><button onClick={()=>setAngle(a=>a-45)}>Rotate left</button><button onClick={()=>setAngle(a=>a+45)}>Rotate right</button><button onClick={()=>setTilt(t=>t===-22?28:-22)}>Flip view</button></div></div>
    <div><label htmlFor="spatial-layer-range">Layer {layer+1} of {job.height+1}<input id="spatial-layer-range" name="layer" aria-label="Inspection layer" type="range" min="0" max={job.height} value={layer} onChange={e=>setLayer(+e.target.value)}/></label>
    <div className="sp-grid">{coords.map(({x,z})=>{
      const k=x+','+z,solid=job.cells.some(c=>c.x===x && c.z===z && c.y===layer);
      return <button key={k} disabled={!editing&&replay===null} aria-label={'Plate '+k} aria-pressed={marks.includes(k)} className={solid?'occupied':''} onClick={()=>toggle(x,z)}>{marks.includes(k)?'●':solid?'▪':'·'}</button>;
    })}</div><small>Top view · square = part at this layer · dot = selected pillar</small></div></div>
    {showFault && <p>{uncovered.length} uncovered cells at this layer. Amber shows material extending beyond the layer below in this simplified model.</p>}
    {row.finished&&<section className="sp-replay"><h4>Decision replay</h4><p>Recorded result · {row.result.missed} missed · {row.result.extra} extra</p>
      {replay===null?<button className="lab-btn-secondary" onClick={()=>setReplay([...row.marks])}>Explore another decision</button>:<><p role="status">What-if result · {evaluate(job,replay).missed} missed · {evaluate(job,replay).extra} extra · {evaluate(job,replay).met?'Pass':'Needs practice'}</p><p>Choose plate cells to see how the exercise score changes. The recorded attempt stays unchanged.</p><div className="lab-action-row"><button className="lab-btn-secondary" onClick={()=>setReplay([...row.marks])}>Reset choices</button><button className="lab-btn-secondary" onClick={()=>setReplay(null)}>Close replay</button></div></>}
    </section>}
    {editing && <section className="sp-passport"><h4>Layer inspection · browser simulation</h4>
      {row.observations?.some(o=>o.kind==='inspection')?<p>First inspection saved.</p>:<><p>Before adding pillars, does layer {layer+1} need support under the exercise rule?</p>
      <div className="lab-action-row">{['needs-support','self-supported'].map(choice=><button className="lab-btn-secondary" key={choice} onClick={()=>send('observation',{id:row.id,kind:'inspection',layer,decision:choice})}>{choice==='needs-support'?'Needs support':'Self-supported'}</button>)}</div></>}
    </section>}
    {editing && <div className="lab-action-row"><button className="lab-btn-primary" onClick={()=>send('submit',{id:row.id,marks})}>Submit support placement</button><button className="lab-btn-secondary" disabled={Boolean(row.hinted)} onClick={()=>send('hint',{id:row.id})}>Reveal unsupported cells</button></div>}
    {row.finished && <><Evidence row={row}/><AttemptDebrief row={row} batch={batch}/></>}</>;
}
export default function SpatialLab({batch,staff}){
  const [rows,setRows]=useState([]),[id,setId]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(true),[rev,setRev]=useState(0);
  useRealtime(['practical.updated','workspace.updated','realtime.reconnected'],()=>setRev(v=>v+1));
  useEffect(()=>{let active=true;api('/practical/spatial?batchId='+encodeURIComponent(batch)).then(r=>{if(active)setRows(r)}).catch(e=>active && setError(e.message)).finally(()=>active && setBusy(false));return()=>{active=false}},[batch,rev]);
  async function send(action,body={}){
    setBusy(true);setError('');
    try{const r=await api('/practical/spatial/'+action,{method:'POST',body:{batchId:batch,...body}});setRows(r);if(action==='start')setId(r[0].id)}
    catch(e){setError(e.message)}finally{setBusy(false)}
  }
  async function sign(learner){
    setBusy(true);setError('');
    try{await api('/tools/practical-award',{method:'POST',body:{batch,learner}});setRows(await api('/practical/spatial?batchId='+encodeURIComponent(batch)))}
    catch(e){setError(e.message)}finally{setBusy(false)}
  }
  const row=rows.find(r=>r.id===id) || rows[0];
  const previous=row && rows.slice(rows.indexOf(row)+1).find(r=>r.finished && r.learner===row.learner && r.variant!==row.variant);
  return <section className="surface lab-card">
    <div className="lab-section-head">
      <div>
        <span className="eyebrow">3D SPATIAL SUPPORT LAB</span>
        <h2>Spatial assessment</h2>
        <p className="lab-muted">Inspect a part and place its supports. Each attempt uses a different job from the previous one.</p>
      </div>
    </div>
    <SupportLesson onPlay={()=>{if(!staff && row && !row.finished && !row.observations?.some(o=>o.kind==='lesson'))void send('observation',{kind:'lesson',id:row.id})}}/>{error && <p className="form-error" role="alert">{error}</p>}<fieldset disabled={busy}>
    <div className="lab-action-row">
      {!staff && <button className="lab-btn-primary" onClick={()=>send('start')}>{rows.some(r=>!r.finished)?'Resume assessment':rows[0]?.coach?'Practise on '+rows[0].coach.nextPart:'Start spatial assessment'}</button>}
      {!staff && !rows.some(r=>!r.finished) && <button className="lab-btn-secondary" onClick={()=>send('start',{fresh:true})}>Start a fresh practice challenge</button>}
      {row && <button className="lab-btn-secondary" onClick={()=>downloadEvidenceReport(rows.filter(r=>r.learner===row.learner),batch)}>Download printable report</button>}
      {row && <button className="lab-btn-secondary" onClick={()=>{
        const attempts=rows.filter(r=>r.learner===row.learner&&r.finished).map(r=>({part:r.name,started:r.started,finished:r.finished,selected:r.marks,delayedCheck:r.delayedCheck,result:r.result,hintUsed:Boolean(r.hinted),feedback:r.feedback||null,recommendation:r.coach,observations:r.observations}));
        const blob=new Blob([JSON.stringify({learner:row.learnerName,batch,exported:new Date().toISOString(),certificate:row.award,attempts},null,2)],{type:'application/json'});
        const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='TAP-learning-evidence.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      }}>Download learner evidence</button>}
    </div>
    {!staff && row?.retention && <section className="sp-passport"><h3>Delayed skill check</h3><p>A fresh challenge opens 24 hours after your baseline attempt. Due {new Date(row.retention.due).toLocaleString()}.</p><button className="lab-btn-secondary" disabled={Date.now()<new Date(row.retention.due).getTime() || rows.some(r=>!r.finished)} onClick={()=>send('start',{retention:true})}>Start delayed check</button></section>}
    {rows.length>0 && <label className="lab-attempt-select" htmlFor="spatial-attempt-select">Attempt<select id="spatial-attempt-select" name="attemptId" value={row.id} onChange={e=>setId(e.target.value)}>{rows.map(r=><option key={r.id} value={r.id}>{r.learnerName} · {r.name} · {new Date(r.started).toLocaleString()}</option>)}</select></label>}
    {previous?.feedback && !row.finished && <p>Trainer feedback from {previous.name}: {previous.feedback}</p>}
    {row && <><ReadinessPassport row={row} staff={staff} onSign={sign} busy={busy}/><div id="attempt-evidence"/><Inspector key={row.id} row={row} staff={staff} send={send} batch={batch}/></>}
    {staff && rows.some(r=>r.finished) && <section><h3>Trainer intervention queue</h3>{[...new Map(rows.filter(r=>r.finished).reverse().map(r=>[r.learner,r])).values()].map(r=>{
      const earlier=rows.slice(rows.indexOf(r)+1).find(item=>item.learner===r.learner&&item.finished&&item.variant!==r.variant);
      const improvement=earlier?(r.result.met&&!r.hinted&&!earlier.result.met?'Passed a different part independently after an error':`Earlier: ${earlier.result.missed} missed, ${earlier.result.extra} extra${earlier.hinted?', hint used':''}`):'No earlier part to compare';
      return <article className="sp-passport" key={r.learner}><h4>{r.learnerName}</h4><p><strong>Latest:</strong> {r.name} · {r.result.missed} missed, {r.result.extra} extra · {r.hinted?'hint used':'unassisted'}</p><p><strong>Progress:</strong> {improvement}</p><p><strong>Next action:</strong> {r.coach.advice} Practise on {r.coach.nextPart}.</p><button onClick={()=>{setId(r.id);document.getElementById("attempt-evidence")?.scrollIntoView()}}>Review attempt</button><a href="#support-lesson" onClick={()=>{document.getElementById("support-lesson").parentElement.open=true}}>Open support lesson</a></article>;
    })}</section>}
    {staff && !rows.length && <div className="lab-empty-note"><p>Learner attempts appear here after a learner starts this assessment.</p></div>}
    {staff && row?.finished && !row.feedback && <form onSubmit={e=>{e.preventDefault();send('review',{id:row.id,note:new FormData(e.currentTarget).get('note')})}}><label htmlFor="spatial-review-note">Coaching feedback<input id="spatial-review-note" required maxLength={1200} name="note"/></label><button>Save feedback</button></form>}
    {previous && row.finished && <><h3>Performance across parts</h3><p>{row.learnerName} · {previous.name} → {row.name}. {row.result.met && !row.hinted && !previous.result.met ? "Passed a different part independently after an earlier placement error." : "Compare placement accuracy and hint use below."}</p><div className="sp-layout"><div>Previous attempt<Evidence row={previous}/></div><div>Current attempt<Evidence row={row}/></div></div></>}
    </fieldset></section>;
}


