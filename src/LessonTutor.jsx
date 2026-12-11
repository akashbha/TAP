import React,{useState} from 'react';
import {Sparkles,Lightbulb,ListChecks,HelpCircle,Send,X} from 'lucide-react';
import {api} from './api';

const QUICK_MODES=[
 {id:'explain',label:'Explain simply',Icon:Sparkles},
 {id:'example',label:'Real-life example',Icon:Lightbulb},
 {id:'steps',label:'Step-by-step breakdown',Icon:ListChecks},
 {id:'quiz',label:'Test me with 2 questions',Icon:HelpCircle}
];

const PROVIDER_LABELS={
 gemini:'Gemini AI',
 ollama:'Ollama local AI',
 fallback:'Lesson guide'
};

export default function LessonTutor({lesson}){
 const [prompt,setPrompt]=useState('');
 const [busyMode,setBusyMode]=useState('');
 const [result,setResult]=useState(null);
 const [error,setError]=useState('');

 async function askTutor(mode,customText=''){
  if(!lesson?.id||busyMode)return;
  setBusyMode(mode);
  setError('');
  try{
   const body=mode==='custom'?{mode:'custom',prompt:customText.trim()}:{mode};
   const data=await api(`/lessons/${lesson.id}/explain`,{method:'POST',body});
   setResult(data);
   if(mode==='custom')setPrompt('');
  }catch(e){
   setError(e.message||'Could not generate an explanation.');
  }finally{
   setBusyMode('');
  }
 }

 return <section className="lesson-tutor surface" aria-label="Explain simply AI tutor">
  <div className="lesson-tutor-head">
   <div>
    <span className="eyebrow">AI STUDY TUTOR</span>
    <h3>Stuck on "{lesson?.title}"?</h3>
   </div>
   {result&&<button type="button" className="icon-button" aria-label="Clear tutor response" onClick={()=>setResult(null)}><X size={16}/></button>}
  </div>
  <div className="lesson-tutor-chips" role="group" aria-label="Quick study help options">
   {QUICK_MODES.map(({id,label,Icon})=><button key={id} type="button" className={`tutor-chip ${result?.mode===id?'is-active':''}`} disabled={Boolean(busyMode)} onClick={()=>askTutor(id)}>
    <Icon size={15}/>
    <span>{busyMode===id?'Thinking…':label}</span>
   </button>)}
  </div>
  <form className="lesson-tutor-form" onSubmit={e=>{e.preventDefault();if(prompt.trim())void askTutor('custom',prompt)}}>
   <label className="sr-only" htmlFor="lesson-tutor-prompt">Ask what is confusing in this lesson</label>
   <input id="lesson-tutor-prompt" name="tutorPrompt" maxLength={600} value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="I still don't understand..." disabled={Boolean(busyMode)}/>
   <button type="submit" className="button primary" disabled={!prompt.trim()||Boolean(busyMode)}>
    <Send size={15}/>
    <span>{busyMode==='custom'?'Explaining…':'Explain'}</span>
   </button>
  </form>
  {error&&<p className="lesson-tutor-error" role="alert">{error}</p>}
  {result&&<div className="lesson-tutor-reply" aria-live="polite">
   <div className="lesson-tutor-reply-meta">
    <span className="badge lime-badge">{result.modeLabel||'Explanation'}</span>
    <small>{PROVIDER_LABELS[result.provider]||result.provider}</small>
   </div>
   <p className="preserve-lines lesson-tutor-answer">{result.answer}</p>
   {result.notice&&<p className="lesson-tutor-notice">{result.notice}</p>}
   {result.citations?.length>0&&<div className="lesson-tutor-citations">
    <strong>Referenced from this lesson</strong>
    {result.citations.map((item,i)=><blockquote key={i}>
     <span>{item.text}</span>
     <small>{item.source}{item.time?` · ${item.time}`:''}</small>
    </blockquote>)}
   </div>}
  </div>}
 </section>;
}
