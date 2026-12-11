import React,{useCallback,useEffect,useMemo,useState} from 'react';
import {CheckCircle2,CornerDownRight,MessageSquare,Pin,Search,Send,Trash2} from 'lucide-react';
import {api} from './api';
import {useRealtime} from './realtime';
import UserAvatar from './UserAvatar';

function formatStamp(ms){
 if(!ms)return '';
 const d=new Date(ms);
 return `${d.toLocaleDateString(undefined,{month:'short',day:'numeric'})} · ${d.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}`;
}

export default function LessonDiscussion({course,lesson=null,user}){
 const [scope,setScope]=useState(lesson?'lesson':'course');
 const [filter,setFilter]=useState('all');
 const [query,setQuery]=useState('');
 const [data,setData]=useState(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);

 const [showForm,setShowForm]=useState(false);
 const [title,setTitle]=useState('');
 const [body,setBody]=useState('');
 const [chosenLesson,setChosenLesson]=useState(lesson?.id||course?.lessonItems?.[0]?.id||'');

 const [replyOpen,setReplyOpen]=useState(null);
 const [parentReply,setParentReply]=useState(null);
 const [replyText,setReplyText]=useState('');

 useEffect(()=>{
  if(lesson?.id){
   setChosenLesson(lesson.id);
   setScope('lesson');
  }else if(course?.lessonItems?.[0]?.id){
   setChosenLesson(course.lessonItems[0].id);
   setScope('course');
  }
 },[course?.id,lesson?.id]);

 const load=useCallback(async()=>{
  if(!course?.id)return;
  const qs=scope==='lesson'&&lesson?.id?`?lessonId=${encodeURIComponent(lesson.id)}`:'';
  try{
   const result=await api(`/courses/${course.id}/discussions${qs}`);
   setData(result);
   setError('');
  }catch(e){
   setError(e.message);
  }finally{
   setLoading(false);
  }
 },[course?.id,lesson?.id,scope]);

 useEffect(()=>{
  setLoading(true);
  void load();
 },[load]);

 useRealtime(['discussion.updated','realtime.reconnected'],payload=>{
  if(!payload?.courseId||payload.courseId===course?.id){
   void load();
  }
 });

 const createThread=async e=>{
  e.preventDefault();
  setBusy(true);setError('');
  try{
   const targetLesson=scope==='lesson'&&lesson?.id?lesson.id:chosenLesson;
   await api(`/courses/${course.id}/discussions`,{method:'POST',body:{lessonId:targetLesson,title,body}});
   setTitle('');setBody('');setShowForm(false);
   await load();
  }catch(err){setError(err.message)}finally{setBusy(false)}
 };

 const postReply=async(threadId,e)=>{
  e.preventDefault();
  setBusy(true);setError('');
  try{
   await api(`/discussions/${threadId}/replies`,{method:'POST',body:{body:replyText,parentReplyId:parentReply?.id||undefined}});
   setReplyText('');setReplyOpen(null);setParentReply(null);
   await load();
  }catch(err){setError(err.message)}finally{setBusy(false)}
 };

 const patchThread=async(threadId,patch)=>{
  setBusy(true);setError('');
  try{
   await api(`/discussions/${threadId}`,{method:'PATCH',body:patch});
   await load();
  }catch(err){setError(err.message)}finally{setBusy(false)}
 };

 const removeThread=async threadId=>{
  setBusy(true);setError('');
  try{
   await api(`/discussions/${threadId}`,{method:'DELETE',body:{}});
   await load();
  }catch(err){setError(err.message)}finally{setBusy(false)}
 };

 const removeReply=async replyId=>{
  setBusy(true);setError('');
  try{
   await api(`/discussions/replies/${replyId}`,{method:'DELETE',body:{}});
   await load();
  }catch(err){setError(err.message)}finally{setBusy(false)}
 };

 const threads=useMemo(()=>{
  const list=data?.threads||[];
  const q=query.trim().toLowerCase();
  return list.filter(t=>{
   if(filter==='open'&&t.resolved)return false;
   if(filter==='resolved'&&!t.resolved)return false;
   if(!q)return true;
   return (t.title+' '+t.body+' '+t.lessonTitle+' '+t.replies.map(r=>r.body).join(' ')).toLowerCase().includes(q);
  });
 },[data?.threads,filter,query]);

 const lessons=course?.lessonItems||[];

 return <section className="lesson-qa" aria-label="Course Q&A discussions">
  <div className="qa-toolbar">
   <div>
    <h4>{scope==='lesson'&&lesson?'Lesson Q&A':'Course discussions'}</h4>
    <p className="muted small">Ask questions, share takeaways, and review instructor-verified answers.</p>
   </div>
   <button type="button" className="button primary" onClick={()=>setShowForm(v=>!v)}>
    <MessageSquare size={16}/>{showForm?'Cancel':'Ask a question'}
   </button>
  </div>

  <div className="qa-controls">
   {lesson&&<div className="qa-pill-group" role="group" aria-label="Discussion scope">
    <button type="button" className={scope==='lesson'?'chosen':''} onClick={()=>setScope('lesson')}>This lesson</button>
    <button type="button" className={scope==='course'?'chosen':''} onClick={()=>setScope('course')}>All lessons</button>
   </div>}
   <div className="qa-pill-group" role="group" aria-label="Discussion filter">
    {[['all','All'],['open','Open'],['resolved','Answered']].map(([id,label])=><button key={id} type="button" className={filter===id?'chosen':''} onClick={()=>setFilter(id)}>{label}</button>)}
   </div>
   <label className="qa-search" htmlFor="qa-search-input">
    <Search size={15}/>
    <input id="qa-search-input" name="qaSearch" type="search" aria-label="Search discussions" placeholder="Search questions" value={query} onChange={e=>setQuery(e.target.value)}/>
   </label>
  </div>

  {error&&<p className="form-error" role="alert">{error}</p>}

  {showForm&&<form className="qa-composer surface" onSubmit={createThread}>
   {(!lesson||scope==='course')&&lessons.length>0&&<label className="portal-field" htmlFor="qa-lesson-select">
    <span>Lesson</span>
    <select id="qa-lesson-select" name="lessonId" value={chosenLesson} onChange={e=>setChosenLesson(e.target.value)} required>
     {lessons.map(l=><option key={l.id} value={l.id}>{l.title}</option>)}
    </select>
   </label>}
   <label className="portal-field" htmlFor="qa-thread-title">
    <span>Question title</span>
    <input id="qa-thread-title" name="title" type="text" required maxLength={200} value={title} onChange={e=>setTitle(e.target.value)} placeholder="What part would you like clarified?"/>
   </label>
   <label className="portal-field" htmlFor="qa-thread-body">
    <span>Details</span>
    <textarea id="qa-thread-body" name="body" rows={3} required maxLength={4000} value={body} onChange={e=>setBody(e.target.value)} placeholder="Include what you tried or which timestamp confused you…"/>
   </label>
   <button className="button primary" disabled={busy}>{busy?'Posting…':'Post question'}</button>
  </form>}

  {loading?<p className="muted">Loading discussions…</p>:!threads.length?<div className="qa-empty">
   <MessageSquare size={24}/>
   <p>{query||filter!=='all'?'No discussions match your current filter.':'No questions asked here yet. Start the conversation!'}</p>
  </div>:<div className="qa-thread-list">
   {threads.map(t=>{
    const replyLookup=new Map(t.replies.map(r=>[r.id,r]));
    return <article key={t.id} className={`qa-thread ${t.pinned?'is-pinned':''}`}>
     <header className="qa-thread-head">
      <UserAvatar name={t.authorName} avatarUrl={t.authorAvatarUrl} className="avatar qa-avatar"/>
      <div className="qa-thread-meta">
       <div className="qa-author-line">
        <strong>{t.authorName}</strong>
        {t.authorRole!=='trainee'&&<span className="badge lime-badge">{t.authorRole==='admin'?'Admin':'Instructor'}</span>}
        {t.pinned&&<span className="badge neutral-badge"><Pin size={12}/>Pinned</span>}
        {t.resolved&&<span className="badge lime-badge"><CheckCircle2 size={12}/>Answered</span>}
       </div>
       <small>{t.lessonTitle} · {formatStamp(t.createdAt)}</small>
      </div>
      <div className="qa-thread-actions">
       {data?.canModerate&&<button type="button" className="text-link" disabled={busy} onClick={()=>patchThread(t.id,{pinned:!t.pinned})}>{t.pinned?'Unpin':'Pin'}</button>}
       {t.canResolve&&<button type="button" className="text-link" disabled={busy} onClick={()=>patchThread(t.id,{resolved:!t.resolved})}>{t.resolved?'Reopen':'Mark resolved'}</button>}
       {t.canDelete&&<button type="button" className="icon-button" aria-label="Delete question" disabled={busy} onClick={()=>removeThread(t.id)}><Trash2 size={15}/></button>}
      </div>
     </header>
     <h5>{t.title}</h5>
     <p className="preserve-lines qa-body">{t.body}</p>

     {t.replies.length>0&&<div className="qa-replies">
      {t.replies.map(r=>{
       const parent=r.parentReplyId?replyLookup.get(r.parentReplyId):null;
       return <div key={r.id} className={`qa-reply ${r.isAnswer?'is-answer':''} ${parent?'is-nested':''}`}>
        <div className="qa-reply-head">
         <UserAvatar name={r.authorName} avatarUrl={r.authorAvatarUrl} className="avatar qa-avatar-sm"/>
         <strong>{r.authorName}</strong>
         {r.authorRole!=='trainee'&&<span className="badge neutral-badge">{r.authorRole==='admin'?'Admin':'Instructor'}</span>}
         {r.isAnswer&&<span className="badge lime-badge"><CheckCircle2 size={12}/>Accepted answer</span>}
         <small>{formatStamp(r.createdAt)}</small>
         <div className="qa-reply-actions">
          <button type="button" className="text-link" onClick={()=>{setReplyOpen(t.id);setParentReply(r)}}>Reply</button>
          {data?.canModerate&&<button type="button" className="text-link" disabled={busy} onClick={()=>patchThread(t.id,{answerReplyId:r.isAnswer?null:r.id})}>{r.isAnswer?'Unmark answer':'Accept answer'}</button>}
          {r.canDelete&&<button type="button" className="icon-button" aria-label="Delete reply" disabled={busy} onClick={()=>removeReply(r.id)}><Trash2 size={14}/></button>}
         </div>
        </div>
        {parent&&<div className="qa-reply-context"><CornerDownRight size={13}/>Replying to <strong>{parent.authorName}</strong>: “{parent.body.slice(0,80)}{parent.body.length>80?'…':''}”</div>}
        <p className="preserve-lines">{r.body}</p>
       </div>;
      })}
     </div>}

     <div className="qa-thread-foot">
      <button type="button" className="text-link" onClick={()=>{setReplyOpen(replyOpen===t.id?null:t.id);setParentReply(null);setReplyText('')}}>
       <CornerDownRight size={14}/>{replyOpen===t.id?'Close reply':`Reply (${t.replies.length})`}
      </button>
     </div>

     {replyOpen===t.id&&<form className="qa-reply-form" onSubmit={e=>postReply(t.id,e)}>
      {parentReply&&<div className="qa-reply-target"><span>Replying to {parentReply.authorName}</span><button type="button" className="text-link" onClick={()=>setParentReply(null)}>Reply to thread instead</button></div>}
      <textarea id={`qa-reply-${t.id}`} name="replyBody" aria-label="Reply text" rows={2} required maxLength={4000} value={replyText} onChange={e=>setReplyText(e.target.value)} placeholder="Write a helpful reply…"/>
      <button className="button primary" disabled={busy}><Send size={14}/>Post reply</button>
     </form>}
    </article>;
   })}
  </div>}
 </section>;
}
