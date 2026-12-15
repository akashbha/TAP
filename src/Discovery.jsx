import React,{useCallback,useEffect,useState} from 'react';
import {MessageCircle,Sparkles,X} from 'lucide-react';
import {api} from './api';
import {useRealtime} from './realtime';
import {FormattedAnswer} from './LessonTutor';

let discoveryCache=null,discoveryFetchedAt=0,discoveryInFlight=null;
export function invalidateDiscovery(){discoveryCache=null;discoveryFetchedAt=0}
if(typeof window!=='undefined')window.addEventListener('tap-discovery-invalidate',invalidateDiscovery);
function fetchDiscovery(force=false){
 if(!force&&discoveryCache&&Date.now()-discoveryFetchedAt<4000)return Promise.resolve(discoveryCache);
 if(!force&&discoveryInFlight)return discoveryInFlight;
 discoveryInFlight=api('/discovery').then(res=>{discoveryCache=res;discoveryFetchedAt=Date.now();discoveryInFlight=null;return res}).catch(err=>{discoveryInFlight=null;throw err});
 return discoveryInFlight;
}
export function useDiscovery(){
 const [data,setData]=useState(()=>discoveryCache||{courses:[],batches:[],loading:true});
 const load=useCallback((force=false)=>{fetchDiscovery(force).then(setData).catch(e=>setData({courses:[],batches:[],error:e.message}))},[]);
 useEffect(()=>{
  load(false);
  const onInvalidate=()=>{invalidateDiscovery();load(true)};
  if(typeof window!=='undefined')window.addEventListener('tap-discovery-invalidate',onInvalidate);
  return()=>{if(typeof window!=='undefined')window.removeEventListener('tap-discovery-invalidate',onInvalidate)};
 },[load]);
 useRealtime(['discovery.updated','workspace.updated','realtime.reconnected'],()=>{invalidateDiscovery();load(true)});
 return data;
}
export function Discovery({user,onEnter}){
 const data=useDiscovery(),[category,setCategory]=useState('All'),[course,setCourse]=useState(null),[message,setMessage]=useState('');
 const batches=[...new Map(data.batches.filter(b=>!course||b.course_id===course).map(b=>[b.id,b])).values()];
 async function request(batch){
  if(!user){sessionStorage.setItem('learnspace-batch',batch);onEnter();return}
  try{const r=await api('/study/request',{method:'POST',body:{batch}});setMessage('Seat request: '+r.status)}catch(e){setMessage(e.message)}
 }
 return <section className="discovery study-area" id="catalog"><h2>Explore the courses</h2>
 <label htmlFor="discovery-category">Course category <select id="discovery-category" name="category" value={category} onChange={e=>{setCategory(e.target.value);setCourse(null)}}>{['All',...new Set(data.courses.map(c=>c.category))].map(c=><option key={c}>{c}</option>)}</select></label>
 <div className="catalog-grid">{data.courses.filter(c=>category==='All'||category===c.category).map(c=><article key={c.id}><img src={c.image} alt="" loading="lazy"/><small>{c.category}</small><h3>{c.title}</h3><p>{c.description}</p><a href="#batches" onClick={()=>setCourse(c.id)}>View batches →</a></article>)}</div>
 <section id="batches"><h2>Upcoming batches</h2>{course&&<button onClick={()=>setCourse(null)}>Show all batches</button>}
 {data.loading?'Loading schedule…':data.error||(!batches.length?'No upcoming batch has been scheduled for this selection.':'')}
 {batches.map(b=><article key={b.id}><time>{b.starts_on}</time><h3>{b.name}</h3><p>{data.batches.filter(v=>v.id===b.id).map(v=>v.title).join(' · ')}</p><p>{b.trainer||'Trainer to be assigned'}</p>{(!user||user.role==='trainee')&&<button onClick={()=>request(b.id)}>{user?'Request a seat':'Sign in to request a seat'}</button>}</article>)}<p role="status">{message}</p></section>
 <section id="architecture"><h2>Platform architecture</h2><div className="catalog-grid">{[['Session metrics & integrity','Server-graded assessments capture score %, error counts and elapsed time per attempt in SQLite.'],['Per-trainee & batch charts','Trainers and admins filter cohort trends by course, batch and UTC date range with CSV export.'],['Role-scoped workspace','Trainees study lessons with AI tutoring, trainers coach cohorts, and admins manage access.']].map(([title,desc])=><article key={title}><h3>{title}</h3><p>{desc}</p></article>)}</div></section></section>;
}
function words(s){return s.toLowerCase().match(/[a-z0-9]+/g)||[]}
function reply(question,data,workspace,study){
 const q=question.toLowerCase(),tokens=words(q).filter(w=>w.length>2&&!['what','when','where','about','course','lesson','the','does','next','teach','please','tell','can','are','how','for','and','explain'].includes(w));
 const matches=text=>tokens.reduce((n,t)=>n+(text.toLowerCase().includes(t)?1:0),0);
 if(/batch|schedule|start date/.test(q)){const ranked=data.batches.map(b=>({...b,rank:matches(b.name+' '+b.title)})).sort((a,b)=>b.rank-a.rank);return ranked.slice(0,4).map(b=>b.name+' · '+b.title+' · '+b.starts_on).join('\n')||'There are no upcoming batches in the published schedule.'}
 if(/certif/.test(q)&&study?.courses){return [...study.courses].sort((a,b)=>matches(b.title)-matches(a.title)).slice(0,4).map(c=>c.title+' · '+(c.eligible?'Ready to download in Study studio.':(c.total-c.done)+' lessons remaining. '+(c.pending.length?'Assessments to pass: '+c.pending.join(', '):'Assessment requirements met.'))).join('\n')}
 if(/certif|progress|next lesson/.test(q)){
  if(!workspace?.progress)return 'Sign in as a trainee to see your next lesson and certificate requirements.';
  return [...workspace.courses].sort((a,b)=>matches(b.title)-matches(a.title)).slice(0,4).map(c=>{const n=workspace.progress[c.id]||0;return c.title+' · '+n+'/'+c.total+' lessons. '+(c.lessonItems[n]?'Next: '+c.lessonItems[n].title+'. ':'Lessons complete. ')}).join('\n')+'\nStudy studio lists the assessments still required for each certificate.';
 }
 if(/support|whatsapp|help desk/.test(q))return data.whatsapp?'Use WhatsApp support below to contact the training team.':'Use Messages in your workspace to contact your trainer or administrator.';
 if(/focus|streak|leaderboard/.test(q))return 'Open Study studio. A focus session lasts 20 visible study minutes. Completing a lesson or submitting an assessment counts toward your UTC daily streak. Each completed batch-course lesson earns one leaderboard point.';
 const lessons=(workspace?.courses||[]).flatMap(c=>c.lessonItems.map(l=>({title:l.title,text:l.content||'',source:c.title,rank:matches(l.title)*3+matches(l.content||'')}))).filter(l=>l.rank).sort((a,b)=>b.rank-a.rank);
 if(lessons.length&&/explain|teach|lesson|what is|how do/i.test(q)){const l=lessons[0];return l.title+' — '+l.source+'\n'+(l.text.slice(0,750)||'Open this lesson to watch the explanation.')}
 const courses=data.courses.map(c=>({...c,rank:matches(c.title+' '+c.category+' '+c.description)})).sort((a,b)=>b.rank-a.rank);
 if(courses[0]?.rank||/courses|catalog|categories/.test(q))return courses.filter(c=>!courses[0].rank||c.rank).slice(0,4).map(c=>c.title+' · '+c.category+'\n'+c.description).join('\n\n');
 return 'I couldn’t find this in the available portal material. Try a course title, “Upcoming batches”, or “My next lesson”.';
}
const PROVIDER_BADGES={gemini:'Gemini AI',groq:'Groq AI',ollama:'Local AI',fallback:'Portal guide'};
export function Assistant({user}){
 const data=useDiscovery(),[open,setOpen]=useState(false),[messages,setMessages]=useState([]),[input,setInput]=useState(''),[busy,setBusy]=useState(false);
 async function ask(q){
  const clean=q.trim();
  if(!clean||busy)return;
  setInput('');
  setBusy(true);
  try{
   const endpoint=user?'/assistant/lesson':'/assistant/public';
   const r=await api(endpoint,{method:'POST',body:{question:clean}});
   setMessages(m=>[...m,{q:clean,a:r.answer,provider:r.provider||'fallback',source:r.source||''}]);
  }catch{
   try{
    const workspace=user?await api('/workspace'):null;
    const study=user?.role==='trainee'&&/certif/i.test(clean)?await api('/study'):null;
    setMessages(m=>[...m,{q:clean,a:reply(clean,data,workspace,study),provider:'fallback',source:''}]);
   }catch(e){
    setMessages(m=>[...m,{q:clean,a:e.message||'Could not answer right now.',provider:'fallback',source:''}]);
   }
  }finally{
   setBusy(false);
  }
 }
 const starters=user?['My next lesson','Explain Docker containers','Upcoming batches']:['Upcoming batches','Explain Docker containers','How does TAP work?'];
 return <aside className={`study-assistant study-area${open?' is-open':''}`}>{open&&<section aria-label="Learning assistant" className="ask-tap-panel"><header className="ask-tap-header"><div><span className="ask-tap-kicker"><Sparkles size={14}/>Ask TAP</span><h3>Training assistant</h3></div><button type="button" className="ask-tap-close" aria-label="Close assistant" onClick={()=>setOpen(false)}><X size={16}/></button></header><div className="assistant-history" aria-live="polite">{!messages.length&&<p className="assistant-empty">Ask about your courses, Docker &amp; CS lessons, upcoming batches, or study progress.</p>}{messages.map((m,i)=><div className="assistant-turn" key={i}><div className="assistant-q">{m.q}</div><div className="assistant-a"><FormattedAnswer text={m.a} className="lesson-tutor-answer"/><small>{PROVIDER_BADGES[m.provider]||'Portal guide'}{m.source?` · ${m.source}`:''}</small></div></div>)}{busy&&<p className="assistant-typing">Thinking…</p>}</div><div className="assistant-prompts">{starters.map(q=><button type="button" disabled={busy} key={q} onClick={()=>ask(q)}>{q}</button>)}</div><form onSubmit={e=>{e.preventDefault();ask(input)}}><input id="assistant-question" name="question" aria-label="Ask about training" maxLength={400} value={input} onChange={e=>setInput(e.target.value)} placeholder="Ask TAP anything about training..."/><button type="submit" disabled={!input.trim()||busy}>{busy?'…':'Send'}</button></form>{data.whatsapp&&<a className="ask-tap-whatsapp" href={data.whatsapp} target="_blank" rel="noreferrer">WhatsApp support ↗</a>}</section>}<button type="button" className="ask-tap-launcher" aria-label={open?'Close assistant':'Ask TAP'} aria-expanded={open} onClick={()=>setOpen(!open)}><MessageCircle size={18} className="ask-tap-icon" aria-hidden="true"/><span className="ask-tap-label">{open?'Close assistant':'Ask TAP'}</span></button></aside>;
}
