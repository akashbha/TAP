import React,{useRef,useState} from 'react';
import {motion,useMotionValue,useSpring,useReducedMotion} from 'motion/react';

export default function HeroReveal(){
 const ref=useRef(null),[active,setActive]=useState(false),[pinned,setPinned]=useState(false);
 const reduce=useReducedMotion(),rx=useMotionValue(0),ry=useMotionValue(0);
 const rotateX=useSpring(rx,{stiffness:180,damping:22}),rotateY=useSpring(ry,{stiffness:180,damping:22});
 const bend=(x,y)=>{
  if(reduce) return;
  const points=[];
  for(let edge=0;edge<4;edge++) for(let step=0;step<24;step++){
   const t=step/24;
   const [u,v]=[[t,0],[1,t],[1-t,1],[0,1-t]][edge];
   const weight=.09*Math.exp(-((u-x)**2+(v-y)**2)/.045);
   points.push(`${100*(u+(edge===3?weight:edge===1?-weight:0))}% ${100*(v+(edge===0?weight:edge===2?-weight:0))}%`);
  }
  ref.current.style.clipPath='polygon('+points.join(',')+')';
 };
 const move=e=>{const rect=ref.current.getBoundingClientRect(),x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height;ref.current.style.setProperty('--reveal-x',`${x*100}%`);ref.current.style.setProperty('--reveal-y',`${y*100}%`);bend(x,y);rx.set((.5-y)*5);ry.set((x-.5)*16)};
 const leave=()=>{ref.current.style.clipPath="";setActive(false);rx.set(0);ry.set(0)};
 return <motion.button ref={ref} type="button" className={`hero-reveal${active||pinned?' is-revealed':''}${pinned?' is-pinned':''}`} style={reduce?{}:{rotateX,rotateY}} onPointerMove={move} onPointerEnter={()=>setActive(true)} onPointerLeave={leave} onFocus={()=>setActive(true)} onBlur={()=>{setActive(false);setPinned(false)}} onClick={()=>setPinned(v=>!v)} aria-label="Reveal the TAP learning journey: lesson, attempt, progress" aria-pressed={pinned}>
  <span className="hero-reveal-id">TAP / THE LEARNING JOURNEY</span>
  <span className="hero-reveal-rest">Every step<br/>leaves a trace.<small>HOVER TO UNCOVER ↗</small></span>
  <span className="hero-reveal-content" aria-hidden="true"><span>LESSON</span><span>ATTEMPT</span><span>PROGRESS</span></span>
  <span className="hero-reveal-light" aria-hidden="true"/>
 </motion.button>;
}
