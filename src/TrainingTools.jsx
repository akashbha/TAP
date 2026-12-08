import React,{useEffect,useState} from 'react';
import {api} from './api';
export function CourseAssistant({course,onOpenLesson}){
 const [question,setQuestion]=useState(''),[hits,setHits]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 return <section className="surface tap-tools"><h3>Ask this course</h3><form onSubmit={async e=>{e.preventDefault();setBusy(true);setHits(null);setError('');try{setHits((await api('/tools/ask',{method:'POST',body:{course,question}})).hits)}catch(e){setError(e.message)}finally{setBusy(false)}}}><label>Search the lesson notes and transcripts<input required maxLength={400} value={question} onChange={e=>setQuestion(e.target.value)} placeholder="How do Docker volumes work?"/></label><button disabled={busy}>{busy?'Searching…':'Find an explanation'}</button></form>{error && <p role="alert">{error}</p>}{hits?.length===0 && <p>I found no supporting material in this course.</p>}{hits?.map((h,i)=><blockquote key={i}>{h.text}<footer><button type="button" onClick={()=>onOpenLesson(h.lessonId)}>Open {h.title}</button> {h.time ? 'Transcript · '+h.time : 'Lesson notes'}</footer></blockquote>)}</section>;
}
export function FocusTimer(){
 const [seconds,setSeconds]=useState(1200),[running,setRunning]=useState(false);
 useEffect(()=>{if(!running)return;let last=performance.now();const reset=()=>{last=performance.now()};document.addEventListener('visibilitychange',reset);const tick=setInterval(()=>{const n=performance.now(),s=Math.floor((n-last)/1000);if(s && !document.hidden)setSeconds(v=>Math.max(0,v-s));last+=s*1000},250);return()=>{clearInterval(tick);document.removeEventListener('visibilitychange',reset)}},[running]);
 useEffect(()=>{if(seconds===0)setRunning(false)},[seconds]);
 return <section className="surface tap-tools"><h3>20-minute focus session</h3><strong>{Math.floor(seconds/60)}m {seconds%60}s </strong><button onClick={()=>{if(!seconds)setSeconds(1200);setRunning(!running)}}>{running?'Pause':seconds===1200?'Start focus session':'Resume or restart'}</button><small> Counts while this page is visible.</small></section>;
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
 useEffect(()=>{let live=true;api('/tools/record?batch='+encodeURIComponent(batch)).then(d=>live&&setData(d)).catch(e=>live&&setMessage(e.message));return()=>{live=false}},[batch]);
 async function actionRefresh(){try{setData(await api("/tools/record?batch="+encodeURIComponent(batch)))}catch(e){setMessage(e.message)}}
 async function action(path,payload){setBusy(true);try{setData(await api('/tools/'+path,{method:'POST',body:{batch,...payload}}));setMessage('Saved.')}catch(e){setMessage(e.message)}finally{setBusy(false)}}
 return <section className="surface tap-tools"><h2>Competency record</h2><button disabled={busy} onClick={()=>actionRefresh()}>Refresh record</button><p role="status">{message}</p>{data && <><table><thead><tr><th>Learner</th><th>Next step</th><th>Latest coaching note</th></tr></thead><tbody>{data.people.map(m=><tr key={m.id}><td>{m.name}</td><td>{m.action}</td><td>{m.feedback||'—'}{staff && m.mastered>=2 && <button disabled={busy} onClick={()=>action("practical-award",{learner:m.id})}>Sign practical certificate</button>}</td></tr>)}</tbody></table>
 {Boolean(data.enabled) && <><h3>Batch leaderboard</h3><p>Distinct spatial tasks completed independently</p>{data.board.length?<ol>{data.board.map((r,i)=><li key={i}>{r.name} · {r.mastered}</li>)}</ol>:<p>Awaiting the first independent pass.</p>}</>}
 {staff && <><button disabled={busy} onClick={()=>action('board',{enabled:!data.enabled})}>{data.enabled?'Hide':'Show'} leaderboard</button><h3>Course sign-off</h3><form onSubmit={e=>{e.preventDefault();action('award',Object.fromEntries(new FormData(e.currentTarget)))}}><label>Learner<select name="learner" required>{data.people.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label><label>Course<select name="course" required>{data.courses.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label><button disabled={busy}>Sign and issue certificate</button></form></>}
 <details><summary>Attendance and activity</summary><p>{data.streak} consecutive learning days · India time</p>{data.attendance.map((a,i)=><p key={i}>{new Date(a.starts_at).toLocaleDateString()} · {a.title} · {a.status}</p>)}{data.log.map((l,i)=><p key={i}>{l.created_at} UTC · {l.action}</p>)}</details><h3>Course completion</h3>{data.mine.map(c=><p key={c.id}>{c.title} · {c.done}/{c.lessons} lessons verified · {c.passed}/{c.exams} assessments passed · {c.ready?'Ready for trainer sign-off':'In progress'}</p>)}<h3>Issued certificates</h3>{!data.certs.length && <p>No certificates issued for this batch yet.</p>}{data.certs.map(c=><article key={c.code}><strong>{c.holder} · {c.title}</strong><p>Issued {c.issued} UTC · <a href={'/?certificate='+c.code}>View and verify certificate</a></p></article>)}
 <button onClick={()=>subscribe().then(()=>setMessage('Certificate notifications enabled.')).catch(e=>setMessage(e.message))}>Enable certificate notifications</button></>}</section>;
}
