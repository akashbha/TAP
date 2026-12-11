import React,{useCallback,useEffect,useState} from 'react';
import {api} from './api';
import {useRealtime} from './realtime';
export {default as FocusTimer} from './FocusTimer';
export function CourseAssistant({course,onOpenLesson}){
 const [question,setQuestion]=useState(''),[hits,setHits]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 return <section className="surface tap-tools"><h3>Ask this course</h3><form onSubmit={async e=>{e.preventDefault();setBusy(true);setHits(null);setError('');try{setHits((await api('/tools/ask',{method:'POST',body:{course,question}})).hits)}catch(e){setError(e.message)}finally{setBusy(false)}}}><label htmlFor="course-assistant-q">Search the lesson notes and transcripts<input id="course-assistant-q" name="question" required maxLength={400} value={question} onChange={e=>setQuestion(e.target.value)} placeholder="How do Docker volumes work?"/></label><button disabled={busy}>{busy?'Searching…':'Find an explanation'}</button></form>{error && <p role="alert">{error}</p>}{hits?.length===0 && <p>I found no supporting material in this course.</p>}{hits?.map((h,i)=><blockquote key={i}>{h.text}<footer><button type="button" onClick={()=>onOpenLesson(h.lessonId)}>Open {h.title}</button> {h.time ? 'Transcript · '+h.time : 'Lesson notes'}</footer></blockquote>)}</section>;
}
async function subscribe(){
 if(!('serviceWorker' in navigator) || !('PushManager' in window))throw Error('This browser does not support web push.');
 if(await Notification.requestPermission()!=='granted')throw Error('Browser notification permission is required.');
 await navigator.serviceWorker.register('/tap-push.js');const reg=await navigator.serviceWorker.ready;
 const {key}=await api('/push');const bytes=Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
 const sub=await reg.pushManager.getSubscription()||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
 await api('/push',{method:'POST',body:sub.toJSON()});
}
export function CompetencyRecord({batch,staff}){
 const [data,setData]=useState(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const load=useCallback(async()=>{try{setData(await api('/tools/record?batch='+encodeURIComponent(batch)))}catch(e){setMessage(e.message)}},[batch]);
 useEffect(()=>{let live=true;api('/tools/record?batch='+encodeURIComponent(batch)).then(d=>live&&setData(d)).catch(e=>live&&setMessage(e.message));return()=>{live=false}},[batch]);
 useRealtime(['practical.updated','workspace.updated','study.updated','realtime.reconnected'],load);
 async function actionRefresh(){await load()}
 async function action(path,payload){setBusy(true);try{setData(await api('/tools/'+path,{method:'POST',body:{batch,...payload}}));setMessage('Saved.')}catch(e){setMessage(e.message)}finally{setBusy(false)}}
 return <section className="surface tap-tools competency-card">
  <div className="lab-section-head">
   <div>
    <span className="eyebrow">PROGRESS &amp; SIGN-OFF</span>
    <h2>Competency record</h2>
   </div>
   <div className="lab-action-row">
    <button type="button" className="lab-btn-secondary" disabled={busy} onClick={()=>actionRefresh()}>Refresh record</button>
    <button type="button" className="lab-btn-secondary" onClick={()=>subscribe().then(()=>setMessage('Certificate notifications enabled.')).catch(e=>setMessage(e.message))}>Enable certificate notifications</button>
   </div>
  </div>
  {message && <p role="status" className="lab-status">{message}</p>}
  {data && <>
   <div className="table-wrap">
    <table><thead><tr><th>Learner</th><th>Next step</th><th>Latest coaching note</th></tr></thead><tbody>{data.people.map(m=><tr key={m.id}><td>{m.name}</td><td>{m.action}</td><td>{m.feedback||'—'}{staff && m.mastered>=2 && <button className="lab-btn-primary" disabled={busy} onClick={()=>action("practical-award",{learner:m.id})}>Sign practical certificate</button>}</td></tr>)}</tbody></table>
   </div>
   <div className="competency-split">
    {Boolean(data.enabled) && <div className="competency-subpanel"><h3>Batch leaderboard</h3><p className="lab-muted">Distinct spatial tasks completed independently</p>{data.board.length?<ol className="competency-board-list">{data.board.map((r,i)=><li key={i}><span>{r.name}</span><strong>{r.mastered}</strong></li>)}</ol>:<p className="lab-muted">Awaiting the first independent pass.</p>}</div>}
    <div className="competency-subpanel">
     <h3>Issued certificates</h3>
     {!data.certs.length && <p className="lab-muted">No certificates issued for this batch yet.</p>}
     {data.certs.map(c=><article className="competency-cert-card" key={c.code}><strong>{c.holder} · {c.title}</strong><p>Issued {c.issued} UTC · <a href={'/?certificate='+c.code}>View and verify certificate</a></p></article>)}
    </div>
   </div>
   {staff && <div className="competency-staff-box"><button type="button" className="lab-btn-secondary" disabled={busy} onClick={()=>action('board',{enabled:!data.enabled})}>{data.enabled?'Hide':'Show'} leaderboard</button><h3>Course sign-off</h3><form onSubmit={e=>{e.preventDefault();action('award',Object.fromEntries(new FormData(e.currentTarget)))}}><label htmlFor="record-award-learner">Learner<select id="record-award-learner" name="learner" required>{data.people.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label><label htmlFor="record-award-course">Course<select id="record-award-course" name="course" required>{data.courses.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label><button className="lab-btn-primary" disabled={busy}>Sign and issue certificate</button></form></div>}
   <details className="competency-details"><summary>Attendance and activity</summary><p>{data.streak} consecutive learning days · India time</p>{data.attendance.map((a,i)=><p key={i}>{new Date(a.starts_at).toLocaleDateString()} · {a.title} · {a.status}</p>)}{data.log.map((l,i)=><p key={i}>{l.created_at} UTC · {l.action}</p>)}</details>
   <div className="competency-courses-section">
    <h3>Course completion</h3>
    <div className="competency-courses-grid">
     {data.mine.map(c=><article className="competency-course-item" key={c.id}>
      <div className="competency-course-top">
       <strong>{c.title}</strong>
       <span className={`lab-skill-pill ${c.ready?'is-met':'is-practise'}`}>{c.ready?'Ready for trainer sign-off':'In progress'}</span>
      </div>
      <progress value={c.done} max={Math.max(1,c.lessons)} aria-label={`${c.title} lessons verified`}/>
      <small>{c.done}/{c.lessons} lessons verified · {c.passed}/{c.exams} assessments passed</small>
     </article>)}
    </div>
   </div>
  </>}
 </section>;
}
