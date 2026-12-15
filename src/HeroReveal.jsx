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
 const setRevealOrigin=(clientX,clientY)=>{
  if(!ref.current)return;
  const rect=ref.current.getBoundingClientRect();
  const hasCoords=(clientX||clientY)&&rect.width>0&&rect.height>0;
  const x=hasCoords?Math.min(1,Math.max(0,(clientX-rect.left)/rect.width)):0.5;
  const y=hasCoords?Math.min(1,Math.max(0,(clientY-rect.top)/rect.height)):0.5;
  ref.current.style.setProperty('--reveal-x',`${x*100}%`);
  ref.current.style.setProperty('--reveal-y',`${y*100}%`);
  return {x,y};
 };
 const move=e=>{
  if(e.pointerType&&e.pointerType!=='mouse')return;
  const pos=setRevealOrigin(e.clientX,e.clientY);
  if(pos){bend(pos.x,pos.y);rx.set((.5-pos.y)*5);ry.set((pos.x-.5)*16)}
 };
 const enter=e=>{
  if(e.pointerType&&e.pointerType!=='mouse')return;
  setActive(true);
 };
 const leave=e=>{
  if(e.pointerType&&e.pointerType!=='mouse')return;
  if(ref.current)ref.current.style.clipPath='';
  setActive(false);rx.set(0);ry.set(0);
 };
 const toggleTap=e=>{
  setRevealOrigin(e.clientX,e.clientY);
  if(ref.current)ref.current.style.clipPath='';
  setPinned(v=>{
   const next=!v;
   if(!next){setActive(false);rx.set(0);ry.set(0)}
   return next;
  });
 };
 return <motion.button ref={ref} type="button" className={`hero-reveal${active||pinned?' is-revealed':''}${pinned?' is-pinned':''}`} style={reduce?{}:{rotateX,rotateY}} onPointerMove={move} onPointerEnter={enter} onPointerLeave={leave} onBlur={()=>{setActive(false);setPinned(false)}} onClick={toggleTap} aria-label="Reveal the TAP learning journey: lesson, attempt, progress" aria-pressed={pinned}>
  <span className="hero-reveal-id">TAP / THE LEARNING JOURNEY</span>
  <span className="hero-reveal-rest">Every step<br/>leaves a trace.<small><span className="hero-cue-hover">HOVER TO UNCOVER ↗</span><span className="hero-cue-tap">TAP TO EXPLORE ↗</span></small></span>
  <span className="hero-reveal-content" aria-hidden={!pinned}><span>LESSON</span><span>ATTEMPT</span><span>PROGRESS</span></span>
  <span className="hero-reveal-light" aria-hidden="true"/>
 </motion.button>;
}
