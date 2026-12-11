import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Bell,ChevronDown,Pause,Play,ArrowUpRight,X} from 'lucide-react';
import {api} from './api';
import {useRealtime} from './realtime';

export const FOCUS_PRESETS=[
 {id:'deep',label:'Deep work',seconds:1500,tag:'25m focus'},
 {id:'sprint',label:'Study sprint',seconds:1200,tag:'20m focus'},
 {id:'review',label:'Quick review',seconds:900,tag:'15m focus'}
];

const GLYPHS={
 '0':['01110','10001','10011','10101','11001','10001','01110'],
 '1':['00100','01100','00100','00100','00100','00100','01110'],
 '2':['01110','10001','00001','00110','01000','10000','11111'],
 '3':['01110','10001','00001','00110','00001','10001','01110'],
 '4':['00010','00110','01010','10010','11111','00010','00010'],
 '5':['11111','10000','11110','00001','00001','10001','01110'],
 '6':['00110','01000','10000','11110','10001','10001','01110'],
 '7':['11111','00001','00010','00100','01000','01000','01000'],
 '8':['01110','10001','10001','01110','10001','10001','01110'],
 '9':['01110','10001','10001','01111','00001','00010','01100'],
 ':':['0','0','1','0','1','0','0']
};

export function DotMatrixTime({value,paused=false,compact=false}){
 const step=compact?4:6.2,size=compact?3:4.4,gap=compact?3:5;
 const chars=[...String(value)];
 let x=0;
 const dots=[];
 chars.forEach((ch,ci)=>{
  const rows=GLYPHS[ch]||GLYPHS['0'];
  const cols=rows[0].length;
  rows.forEach((row,ry)=>{
   for(let cx=0;cx<cols;cx++){
    if(row[cx]==='1')dots.push(<rect key={`${ci}-${ry}-${cx}`} x={x+cx*step} y={ry*step} width={size} height={size} rx={size*.28}/>);
   }
  });
  x+=cols*step+(ci<chars.length-1?gap:0);
 });
 const width=Math.max(1,x),height=6*step+size;
 return <svg className={`tempo-digits ${compact?'compact':''} ${paused?'is-paused':''}`} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={value}>{dots}</svg>;
}

const DIAL_TICKS=Array.from({length:60},(_,i)=>i);

export function useFocusStudy({onSync}={}){
 const [presetId,setPresetId]=useState('sprint');
 const [target,setTarget]=useState(1200);
 const [seconds,setSeconds]=useState(0);
 const [active,setActive]=useState(false);
 const [paused,setPaused]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [nowMs,setNowMs]=useState(()=>Date.now());
 const current=useRef(null),queue=useRef(Promise.resolve()),alive=useRef(true),targetRef=useRef(1200),resetNext=useRef(false),syncRef=useRef(onSync);
 syncRef.current=onSync;
 targetRef.current=target;

 const record=useCallback(()=>{
  const s=current.current;if(!s)return;
  const elapsed=Math.floor((performance.now()-s.last)/1000);if(!elapsed)return;
  s.last+=elapsed*1000;
  const currentTarget=targetRef.current;
  queue.current=queue.current.then(async()=>{
   const r=await api('/study/focus',{method:'POST',body:{id:s.id,seconds:Math.min(15,elapsed),target:currentTarget},keepalive:true});
   s.base=r.seconds;
   if(alive.current)setSeconds(r.seconds);
   if(r.seconds>=targetRef.current&&current.current===s){
    current.current=null;
    if(alive.current){setActive(false);setPaused(false);syncRef.current?.()}
   }
  }).catch(e=>{
   current.current=null;
   if(alive.current){setActive(false);setError(e.message)}
  });
 },[]);

 const pause=useCallback(()=>{
  record();
  current.current=null;
  setActive(false);
  setPaused(true);
  queue.current.then(()=>{if(alive.current)syncRef.current?.()});
 },[record]);

 useEffect(()=>{
  alive.current=true;
  const hide=()=>{if(document.hidden&&current.current)pause()};
  document.addEventListener('visibilitychange',hide);
  const timer=setInterval(()=>{
   setNowMs(Date.now());
   const s=current.current;if(!s)return;
   const delta=Math.floor((performance.now()-s.last)/1000);
   setSeconds(Math.min(targetRef.current,s.base+delta));
   if(delta>=5)record();
  },500);
  return()=>{alive.current=false;clearInterval(timer);document.removeEventListener('visibilitychange',hide);record();current.current=null};
 },[pause,record]);

 useRealtime('study.updated',payload=>{
  if(payload?.kind!=='focus'||current.current)return;
  if(typeof payload.seconds==='number'&&!resetNext.current)setSeconds(Math.min(targetRef.current,payload.seconds));
  syncRef.current?.();
 });

 const start=useCallback(async({reset:forceReset=false}={})=>{
  if(current.current)return true;
  setBusy(true);setError('');
  try{
   await queue.current;
   const shouldReset=forceReset||resetNext.current;
   resetNext.current=false;
   const r=await api('/study/focus',{method:'POST',body:{target:targetRef.current,reset:shouldReset}});
   if(!alive.current||(typeof document!=='undefined'&&document.hidden))return false;
   const base=Math.min(targetRef.current,r.seconds);
   current.current={id:r.id,base,last:performance.now()};
   setSeconds(base);setActive(true);setPaused(false);setNowMs(Date.now());
   return true;
  }catch(e){if(alive.current)setError(e.message);return false}
  finally{if(alive.current)setBusy(false)}
 },[]);

 const reset=useCallback(()=>{
  current.current=null;
  resetNext.current=true;
  const preset=FOCUS_PRESETS.find(p=>p.id===presetId)||FOCUS_PRESETS[1];
  setActive(false);setPaused(false);setSeconds(0);setTarget(preset.seconds);setError('');
 },[presetId]);

 const extend=useCallback(()=>{
  setTarget(t=>Math.min(5400,t+60));
  setNowMs(Date.now());
 },[]);

 const selectPreset=useCallback(id=>{
  const preset=FOCUS_PRESETS.find(p=>p.id===id);
  if(!preset)return;
  current.current=null;
  resetNext.current=true;
  setPresetId(preset.id);
  setTarget(preset.seconds);
  setSeconds(0);
  setActive(false);
  setPaused(false);
  setError('');
 },[]);

 const preset=FOCUS_PRESETS.find(p=>p.id===presetId)||FOCUS_PRESETS[1];
 const remaining=Math.max(0,target-seconds);
 const completed=seconds>=target&&target>0;
 return {preset,presetId,presets:FOCUS_PRESETS,target,seconds,remaining,active,paused,completed,busy,error,nowMs,start,pause,reset,extend,selectPreset};
}

export function formatClock(totalSeconds){
 const safe=Math.max(0,Math.floor(totalSeconds));
 return `${String(Math.floor(safe/60)).padStart(2,'0')}:${String(safe%60).padStart(2,'0')}`;
}

export default function FocusTimer({onChange,focus:externalFocus,onStartLearning,courseTitle=''}){
 const internalFocus=useFocusStudy({onSync:onChange});
 const state=externalFocus||internalFocus;
 const [menuOpen,setMenuOpen]=useState(false);
 const {preset,presetId,presets,target,seconds,remaining,active,paused,completed,busy,error,nowMs,start,pause,reset,extend,selectPreset}=state;
 const progress=target>0?Math.max(0,Math.min(1,seconds/target)):0;
 const elapsedAngle=progress*2*Math.PI-Math.PI/2;
 const dotX=130+114*Math.cos(elapsedAngle);
 const dotY=130+114*Math.sin(elapsedAngle);
 const status=completed?'completed':active?'remaining':paused?'paused':'ready';
 const statusText=completed?'COMPLETED':active?'REMAINING':paused?'PAUSED':'READY';
 const endLabel=new Date(nowMs+remaining*1000).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',hour12:false});
 const clock=formatClock(remaining);

 async function handleStartLearning(){
  if(!active)await start();
  onStartLearning?.();
 }

 return <section className="tempo-focus" aria-label="Study focus timer">
  <div className="tempo-head">
   <div>
    <h2>Focus timer</h2>
    <p>{preset.label} · {Math.round(target/60)} min</p>
   </div>
   <div className="tempo-preset-picker">
    <button type="button" className="tempo-chevron" aria-label="Choose focus preset" aria-expanded={menuOpen} onClick={()=>setMenuOpen(o=>!o)}>
     <ChevronDown size={18}/>
    </button>
    {menuOpen&&<div className="tempo-preset-menu" role="menu">
     {presets.map(item=><button key={item.id} type="button" role="menuitemradio" aria-checked={item.id===presetId} className={item.id===presetId?'is-active':''} onClick={()=>{selectPreset(item.id);setMenuOpen(false)}}>
      <span>{item.label}</span>
      <small>{Math.round(item.seconds/60)}m</small>
     </button>)}
    </div>}
   </div>
  </div>

  <div className={`tempo-dial ${active?'is-running':''} ${status==='paused'?'is-paused':''}`}>
   <svg className="tempo-ring" viewBox="0 0 260 260" aria-hidden="true">
    {DIAL_TICKS.map(i=>{
     const ratio=i/60;
     const angle=ratio*2*Math.PI-Math.PI/2;
     const x=130+114*Math.cos(angle);
     const y=130+114*Math.sin(angle);
     const major=i%5===0;
     const isElapsed=!completed&&ratio<progress;
     return <circle key={i} cx={x} cy={y} r={major?2.1:1.35} className={isElapsed?'tick-elapsed':'tick-remaining'}/>;
    })}
    <circle cx={dotX} cy={dotY} r="8.5" className="tick-halo"/>
    <circle cx={dotX} cy={dotY} r="4.6" className="tick-marker"/>
   </svg>
   <div className="tempo-dial-core">
    <span className={`tempo-status ${status==='paused'?'is-paused':''}`}>{statusText}</span>
    <DotMatrixTime value={clock} paused={status==='paused'}/>
    <span className="tempo-ends"><Bell size={13}/>Ends {endLabel}</span>
   </div>
  </div>

  <div className="tempo-controls">
   <button type="button" className="tempo-btn" aria-label="Reset focus session" disabled={busy||(seconds===0&&!active&&!paused&&target===preset.seconds)} onClick={reset}>
    <X size={18}/>
   </button>
   <button type="button" className={`tempo-play-btn ${active?'is-active':''}`} aria-label={active?'Pause focus timer':completed?'Start another focus session':'Start focus timer'} disabled={busy} onClick={()=>{if(active)pause();else void start({reset:completed})}}>
    {active?<Pause size={22} fill="currentColor"/>:<Play size={22} fill="currentColor"/>}
   </button>
   <button type="button" className="tempo-btn tempo-extend" aria-label="Add 1 minute" disabled={busy||target>=5400} onClick={extend}>
    +1m
   </button>
  </div>

  {onStartLearning&&<button type="button" className="tempo-start-learning" disabled={busy} onClick={()=>{void handleStartLearning()}}>
   <span>{active?'Continue focused learning':'Start learning with focus'}</span>
   <small>{courseTitle||preset.label}</small>
   <ArrowUpRight size={17}/>
  </button>}

  <div className="tempo-presets-head">
   <h3>Study presets</h3>
   <span>{preset.tag}</span>
  </div>
  <div className="tempo-presets" role="group" aria-label="Focus duration presets">
   {presets.map(item=>{
    const on=item.id===presetId;
    return <button key={item.id} type="button" className={`tempo-preset-card ${on?'is-on':''}`} aria-pressed={on} onClick={()=>selectPreset(item.id)}>
     <span className={`tempo-pill ${on?'is-on':''}`}>{on?'ON':'OFF'}</span>
     <strong>{item.label}</strong>
     <DotMatrixTime value={formatClock(item.seconds)} paused={!on} compact/>
     <small>{Math.round(item.seconds/60)} min</small>
    </button>;
   })}
  </div>

  <p className="tempo-note">Switching browser tabs automatically pauses the session to keep focus time accurate.</p>
  {error&&<p className="form-error" role="alert">{error}</p>}
 </section>;
}
