import React,{useEffect,useState} from 'react';
import {api} from './api';
import {useDiscovery} from './Discovery';
import FocusTimer from './FocusTimer';
import {downloadCertificate} from './certificate';

function Calendar({data}){
 const [month,setMonth]=useState(()=>new Date().toISOString().slice(0,7));
 const events=[...data.boards.map(b=>({date:b.starts_on,title:b.name,kind:'Batch starts'})),...data.sessions.map(s=>({date:new Date(s.starts_at).toLocaleDateString('en-CA'),title:s.title,kind:new Date(s.starts_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})})),...data.checkpoints.map(a=>({date:a.due_on,title:a.title,kind:'Assessment due'})),...data.deadlines.map(a=>({date:a.due_on,title:a.title,kind:'Assignment due'}))].filter(e=>e.date.startsWith(month)).sort((a,b)=>a.date.localeCompare(b.date));
 return <section><h2>Course calendar</h2><label>Month <input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label>{events.length?events.map((e,i)=><p key={i}><time>{e.date}</time> · {e.kind} · {e.title}</p>):<p>No scheduled activities this month.</p>}</section>
}
function MonthlyProgress({data}){
 const [month,setMonth]=useState(()=>new Date().toISOString().slice(0,7));
 const [year,number]=month.split('-').map(Number);
 const days=new Set(data.activityDays||[]);
 const count=new Date(Date.UTC(year,number,0)).getUTCDate();
 const offset=(new Date(Date.UTC(year,number-1,1)).getUTCDay()+6)%7;
 const shift=delta=>setMonth(new Date(Date.UTC(year,number-1+delta,1)).toISOString().slice(0,7));
 const label=new Date(Date.UTC(year,number-1,1)).toLocaleDateString('en',{month:'long',year:'numeric',timeZone:'UTC'});
 const active=[...days].filter(day=>day.startsWith(month)).length;
 const milestone=[3,7,14,30,60,100].find(n=>n>data.streak.current);
 return <section className="monthly-progress"><h2>Monthly progress</h2><p>{label} · UTC</p>
 <div className="streak-hero"><span>My streak</span><strong>{data.streak.current} <small>days</small></strong></div>
 <div className="streak-stats"><div><strong>{milestone?milestone-data.streak.current:'—'}</strong><span>Days to next milestone</span></div><div><strong>{active}</strong><span>Active days this month</span></div><div><strong>{data.streak.longest}</strong><span>Longest streak</span></div><div><strong>{data.lessonCount}</strong><span>Lessons completed</span></div></div>
 <div className="streak-month"><button onClick={()=>shift(-1)} aria-label="Previous month">‹</button><strong>{label}</strong><button onClick={()=>shift(1)} aria-label="Next month">›</button></div>
 <div className="streak-calendar" role="grid" aria-label={'Activity in '+label}>{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><span key={d}>{d}</span>)}{Array.from({length:offset},(_,i)=><span key={'blank'+i}/>)}{Array.from({length:count},(_,i)=>{const day=month+'-'+String(i+1).padStart(2,'0');return <span key={day} className={days.has(day)?'active':''} aria-label={day+(days.has(day)?' active':' no recorded activity')}>{i+1}</span>})}</div>
 <p>Complete a lesson or submit an assessment to record a day. Days reset at midnight UTC.</p></section>;
}
export default function StudyStudio({user,visible}){
 const [data,setData]=useState(null),[message,setMessage]=useState(''),[courseId,setCourse]=useState(''),[busy,setBusy]=useState(false);
 const catalog=useDiscovery(),[wanted,setWanted]=useState(()=>typeof sessionStorage==='undefined'?'':sessionStorage.getItem('learnspace-batch')||'');
 const refresh=()=>api('/study').then(setData).catch(e=>setMessage(e.message));
 useEffect(()=>{if(visible)void refresh()},[visible,user.id]);
 async function act(endpoint,body,success,after){setBusy(true);try{const r=await api('/study/'+endpoint,{method:'POST',body});after?.(r);setMessage(typeof success==='function'?success(r):success);await refresh()}catch(e){setMessage(e.message)}finally{setBusy(false)}}
 const chosen=data?.courses?.find(c=>c.id===courseId)||data?.courses?.[0];
 const batches=[...new Map(catalog.batches.map(b=>[b.id,b])).values()].filter(b=>!data?.boards?.some(v=>v.id===b.id));
 return <div hidden={!visible} className="study-area studio"><h1>{user.role==='trainee'?'Study studio':'Learning records'}</h1><p role="status">{message}</p>
 {user.role==='trainee'&&<FocusTimer onChange={refresh}/>}
 {data&&<>{user.role==='trainee'?<>
 <MonthlyProgress data={data}/>
 <Calendar data={data}/>
 <section><h2>Batch leaderboard</h2><p>One point per completed lesson in the batch’s published courses.</p>{data.boards.map(b=><div key={b.id}><h3>{b.name}</h3><ol>{b.entries.map((r,i)=><li key={i}>{r.name} · {r.points} points</li>)}</ol></div>)}</section>
 <section><h2>Certificates and course feedback</h2>{chosen?<><label>Course <select value={chosen.id} onChange={e=>setCourse(e.target.value)}>{data.courses.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label><p>{chosen.done} of {chosen.total} lessons complete. {chosen.pending.length?'Assessments to pass: '+chosen.pending.join(', '):'Assessment requirements met.'}</p><button disabled={!chosen.eligible||busy} onClick={()=>act('certificate',{course:chosen.id},'Printable certificate downloaded.',downloadCertificate)}>Download certificate</button>
 <form key={chosen.id} onSubmit={e=>{e.preventDefault();const form=new FormData(e.currentTarget);act('feedback',{course:chosen.id,rating:Number(form.get('rating')),comment:form.get('comment')},'Feedback saved.')}}><h3>Rate this course</h3><label>Rating <select name="rating" defaultValue={chosen.feedback?.rating||''} required><option value="">Select rating</option>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n} / 5</option>)}</select></label><label>Comment <textarea name="comment" defaultValue={chosen.feedback?.comment||''} maxLength={2000}/></label><button disabled={busy}>Save feedback</button></form></>:<p>No courses assigned.</p>}</section>
 <section><h2>Upcoming batches</h2>{batches.length?<form onSubmit={e=>{e.preventDefault();act('request',{batch:new FormData(e.currentTarget).get('batch')},r=>'Seat request: '+r.status,()=>sessionStorage.removeItem('learnspace-batch'))}}><select name="batch" aria-label="Upcoming batch" value={batches.some(b=>b.id===wanted)?wanted:batches[0].id} onChange={e=>setWanted(e.target.value)}>{batches.map(b=><option key={b.id} value={b.id}>{b.name} · {b.starts_on}</option>)}</select><button disabled={busy}>Request a seat</button></form>:<p>No new batches available.</p>}</section>
 <section><h2>Focus history</h2>{data.focus.length?data.focus.map(f=><p key={f.id}>{new Date(f.started).toLocaleString()} · {Math.floor(f.seconds/60)}m {f.seconds%60}s {f.seconds===1200?' · Completed':''}</p>):<p>No sessions recorded yet.</p>}</section>
 </>:<><section><h2>Assessment schedule</h2>{data.assessments.length?<form onSubmit={e=>{e.preventDefault();act('deadline',Object.fromEntries(new FormData(e.currentTarget)),'Assessment deadline saved.')}}><label>Assessment<select name="assessment">{data.assessments.map(a=><option key={a.id} value={a.id}>{a.title}{a.due_on?' · '+a.due_on:''}</option>)}</select></label><label>Due date<input required type="date" name="due"/></label><button disabled={busy}>Save deadline</button></form>:<p>No assessments to schedule.</p>}</section><section><h2>Course feedback</h2>{data.feedback.length?data.feedback.map((f,i)=><p key={i}><strong>{f.title} · {f.rating}/5</strong><br/>{f.name} · {f.comment}</p>):<p>No feedback yet.</p>}</section>{user.role==='admin'&&<section><h2>WhatsApp support</h2><form onSubmit={e=>{e.preventDefault();act('support',Object.fromEntries(new FormData(e.currentTarget)),'Support number saved. Reopen the portal to use WhatsApp.')}}><label>Support number with country code<input type="tel" name="phone" required placeholder="Country code and number"/></label><button disabled={busy}>Save support number</button></form><h2>Batch seat requests</h2>{data.requests.length?data.requests.map(r=><article key={r.user_id+r.batch_id}><p>{r.name} · {r.batch}</p>{['approved','declined'].map(s=><button key={s} disabled={busy} onClick={()=>act('decision',{batch:r.batch_id,learner:r.user_id,status:s},'Request '+s)}>{s==='approved'?'Approve':'Decline'}</button>)}</article>):<p>No pending requests.</p>}</section>}</>}
 <section><h2>Sign-in history</h2>{data.history.map((r,i)=><p key={i}><strong>{r.name} · {r.status}</strong><br/>Signed in {new Date(r.started).toLocaleString()} · {r.ended?'Signed out '+new Date(r.ended).toLocaleString():'Last active '+new Date(r.last_seen).toLocaleString()}</p>)}</section></>}</div>
}

