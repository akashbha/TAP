import React,{useEffect,useRef,useState} from 'react';
import {api} from './api';
export default function FocusTimer({onChange}){
 const [seconds,setSeconds]=useState(0),[active,setActive]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const current=useRef(null),queue=useRef(Promise.resolve()),alive=useRef(true);
 function record(){
  const s=current.current;if(!s)return;
  const elapsed=Math.floor((performance.now()-s.last)/1000);if(!elapsed)return;
  s.last+=elapsed*1000;
  queue.current=queue.current.then(async()=>{
   const r=await api('/study/focus',{method:'POST',body:{id:s.id,seconds:Math.min(15,elapsed)},keepalive:true});
   s.base=r.seconds;if(alive.current)setSeconds(r.seconds);
   if(r.seconds>=1200&&current.current===s){current.current=null;if(alive.current){setActive(false);onChange()}}
  }).catch(e=>{current.current=null;if(alive.current){setActive(false);setError(e.message)}});
 }
 function pause(){record();current.current=null;setActive(false);queue.current.then(()=>{if(alive.current)onChange()})}
 useEffect(()=>{alive.current=true;const hide=()=>{if(document.hidden&&current.current)pause()};
  document.addEventListener('visibilitychange',hide);const timer=setInterval(()=>{const s=current.current;if(!s)return;const delta=Math.floor((performance.now()-s.last)/1000);setSeconds(Math.min(1200,s.base+delta));if(delta>=5)record()},500);
  return()=>{alive.current=false;clearInterval(timer);document.removeEventListener('visibilitychange',hide);record();current.current=null};
 },[]);
 async function start(){setBusy(true);setError('');try{await queue.current;const r=await api('/study/focus',{method:'POST',body:{}});if(!alive.current||document.hidden)return;current.current={id:r.id,base:r.seconds,last:performance.now()};setSeconds(r.seconds);setActive(true)}catch(e){setError(e.message)}finally{if(alive.current)setBusy(false)}}
 const left=1200-seconds;
 return <section><h2>Focus study</h2><strong className="focus-clock">{Math.floor(left/60)}:{String(left%60).padStart(2,'0')}</strong><p>Study for 20 minutes. Switching tabs pauses the timer.</p><button disabled={busy} onClick={active?pause:start}>{active?'Pause session':seconds===1200?'Start another session':'Start or resume'}</button>{error&&<p role="alert">{error}</p>}</section>
}
