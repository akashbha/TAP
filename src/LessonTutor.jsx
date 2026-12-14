import React,{useState} from 'react';
import {Sparkles,Lightbulb,ListChecks,HelpCircle,Layers,Send,X,CheckCircle2,RotateCcw} from 'lucide-react';
import {api} from './api';
import ArchitectureDiagram from './ArchitectureDiagram';

const TEXT_MODES=[
 {id:'explain',label:'Explain simply',Icon:Sparkles},
 {id:'example',label:'Real-life example',Icon:Lightbulb},
 {id:'steps',label:'Step-by-step breakdown',Icon:ListChecks}
];

const PROVIDER_LABELS={
 gemini:'Gemini AI',
 groq:'Groq AI',
 ollama:'Ollama local AI',
 fallback:'Lesson guide'
};

function renderInline(line){
 const parts=[];
 const regex=/(\*\*[^*]+\*\*|`[^`]+`)/g;
 let last=0,match,idx=0;
 while((match=regex.exec(line))!==null){
  if(match.index>last)parts.push(line.slice(last,match.index).replace(/\*\*/g,''));
  const token=match[0];
  if(token.startsWith('**'))parts.push(<strong key={idx++}>{token.slice(2,-2)}</strong>);
  else parts.push(<code key={idx++}>{token.slice(1,-1)}</code>);
  last=regex.lastIndex;
 }
 if(last<line.length)parts.push(line.slice(last).replace(/\*\*/g,''));
 return parts;
}

export function FormattedAnswer({text,className='lesson-tutor-answer'}){
 const lines=String(text||'').split(/\r?\n/);
 const blocks=[];
 let listType=null,items=[];
 const flushList=()=>{
  if(!items.length)return;
  const Tag=listType==='ol'?'ol':'ul';
  blocks.push(<Tag key={`list-${blocks.length}`}>{items.map((item,i)=><li key={i}>{renderInline(item)}</li>)}</Tag>);
  listType=null;items=[];
 };
 for(const raw of lines){
  const line=raw.trim();
  if(!line){flushList();continue}
  const bullet=line.match(/^(?:[-*•])\s+(.*)$/);
  const ordered=line.match(/^\d+[.)]\s+(.*)$/);
  const heading=line.match(/^#{1,4}\s+(.*)$/);
  if(bullet){
   if(listType&&listType!=='ul')flushList();
   listType='ul';items.push(bullet[1]);
  }else if(ordered){
   if(listType&&listType!=='ol')flushList();
   listType='ol';items.push(ordered[1]);
  }else if(heading){
   flushList();
   blocks.push(<h4 key={`h-${blocks.length}`}>{renderInline(heading[1])}</h4>);
  }else{
   flushList();
   blocks.push(<p key={`p-${blocks.length}`}>{renderInline(line)}</p>);
  }
 }
 flushList();
 return <div className={className}>{blocks}</div>;
}

export default function LessonTutor({lesson}){
 const [prompt,setPrompt]=useState('');
 const [busyMode,setBusyMode]=useState('');
 const [result,setResult]=useState(null);
 const [quizAnswers,setQuizAnswers]=useState([]);
 const [quizSubmitted,setQuizSubmitted]=useState(false);
 const [error,setError]=useState('');

 async function askTextMode(mode,customText=''){
  if(!lesson?.id||busyMode)return;
  setBusyMode(mode);
  setError('');
  try{
   const body=mode==='custom'?{mode:'custom',prompt:customText.trim()}:{mode};
   const data=await api(`/lessons/${lesson.id}/explain`,{method:'POST',body});
   setResult({...data,kind:'text'});
   if(mode==='custom')setPrompt('');
  }catch(e){
   setError(e.message||'Could not generate an explanation.');
  }finally{
   setBusyMode('');
  }
 }

 async function runQuiz(topicOverride){
  if(!lesson?.id||busyMode)return;
  const topic=(topicOverride??prompt).trim();
  setBusyMode('practice-quiz');
  setError('');
  try{
   const data=await api(`/lessons/${lesson.id}/quiz`,{method:'POST',body:{topic,count:3}});
   setQuizAnswers(data.questions.map(()=>null));
   setQuizSubmitted(false);
   setResult({...data,kind:'quiz',mode:'practice-quiz',modeLabel:`Practice quiz · ${data.topic}`});
   if(topic&&topicOverride===undefined)setPrompt('');
  }catch(e){
   setError(e.message||'Could not generate a practice quiz.');
  }finally{
   setBusyMode('');
  }
 }

 async function runDiagram(topicOverride){
  if(!lesson?.id||busyMode)return;
  const topic=(topicOverride??prompt).trim();
  setBusyMode('visual-diagram');
  setError('');
  try{
   const data=await api(`/lessons/${lesson.id}/diagram`,{method:'POST',body:{topic}});
   setResult({...data,kind:'diagram',mode:'visual-diagram',modeLabel:`Visual diagram · ${data.topic}`});
   if(topic&&topicOverride===undefined)setPrompt('');
  }catch(e){
   setError(e.message||'Could not generate a visual diagram.');
  }finally{
   setBusyMode('');
  }
 }

 const quizScore=result?.kind==='quiz'&&quizSubmitted
  ?result.questions.reduce((n,q,i)=>n+Number(quizAnswers[i]===q.correctIndex),0)
  :0;

 return <section className="lesson-tutor surface" aria-label="Explain simply AI tutor">
  <div className="lesson-tutor-head">
   <div>
    <span className="eyebrow">AI STUDY TUTOR</span>
    <h3>Stuck on "{lesson?.title}"?</h3>
   </div>
   {result&&<button type="button" className="icon-button" aria-label="Clear tutor response" onClick={()=>setResult(null)}><X size={16}/></button>}
  </div>
  <div className="lesson-tutor-chips" role="group" aria-label="Quick study help options">
   {TEXT_MODES.map(({id,label,Icon})=><button key={id} type="button" className={`tutor-chip ${result?.mode===id?'is-active':''}`} disabled={Boolean(busyMode)} onClick={()=>askTextMode(id)}>
    <Icon size={15}/>
    <span>{busyMode===id?'Thinking…':label}</span>
   </button>)}
   <button type="button" className={`tutor-chip ${result?.mode==='practice-quiz'?'is-active':''}`} disabled={Boolean(busyMode)} onClick={()=>runQuiz()}>
    <HelpCircle size={15}/>
    <span>{busyMode==='practice-quiz'?'Building quiz…':'Practice quiz'}</span>
   </button>
   <button type="button" className={`tutor-chip ${result?.mode==='visual-diagram'?'is-active':''}`} disabled={Boolean(busyMode)} onClick={()=>runDiagram()}>
    <Layers size={15}/>
    <span>{busyMode==='visual-diagram'?'Drawing diagram…':'Visual diagram'}</span>
   </button>
  </div>
  <form className="lesson-tutor-form" onSubmit={e=>{e.preventDefault();if(prompt.trim())void askTextMode('custom',prompt)}}>
   <label className="sr-only" htmlFor="lesson-tutor-prompt">Ask a question, quiz topic, or architecture diagram request</label>
   <input id="lesson-tutor-prompt" name="tutorPrompt" maxLength={600} value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="Ask anything, or enter a topic like 'Architecture of Kubernetes' then click Diagram / Quiz..." disabled={Boolean(busyMode)}/>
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
   {result.kind==='text'&&<FormattedAnswer text={result.answer}/>}
   {result.kind==='quiz'&&<div className="tutor-quiz">
    {result.questions.map((q,qi)=><article key={qi} className="tutor-quiz-card">
     <strong>{qi+1}. {q.prompt}</strong>
     <div className="tutor-quiz-options">
      {q.options.map((opt,oi)=>{
       const chosen=quizAnswers[qi]===oi;
       const isRight=quizSubmitted&&q.correctIndex===oi;
       const isWrong=quizSubmitted&&chosen&&q.correctIndex!==oi;
       return <label key={oi} className={`tutor-quiz-opt ${chosen?'is-chosen':''} ${isRight?'is-correct':''} ${isWrong?'is-wrong':''}`}>
        <input id={`tutor-q-${qi}-${oi}`} type="radio" name={`tutor-question-${qi}`} checked={chosen} disabled={quizSubmitted} onChange={()=>setQuizAnswers(prev=>prev.map((v,idx)=>idx===qi?oi:v))}/>
        <span><strong>{String.fromCharCode(65+oi)}.</strong> {opt}</span>
       </label>;
      })}
     </div>
     {quizSubmitted&&<p className="tutor-quiz-exp"><CheckCircle2 size={14}/><span>{q.explanation}</span></p>}
    </article>)}
    <div className="tutor-quiz-footer">
     {!quizSubmitted?<button type="button" className="button primary" disabled={quizAnswers.includes(null)} onClick={()=>setQuizSubmitted(true)}>Check answers</button>:<>
      <span className="badge lime-badge">Score: {quizScore} / {result.questions.length}</span>
      <button type="button" className="button subtle" disabled={Boolean(busyMode)} onClick={()=>runQuiz(result.topic)}><RotateCcw size={14}/>New quiz</button>
     </>}
    </div>
   </div>}
   {result.kind==='diagram'&&result.diagram&&<ArchitectureDiagram diagram={result.diagram} imageDataUrl={result.imageDataUrl}/>}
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
