import React,{useRef,useState} from 'react';
import {motion,useMotionValue,useSpring,useReducedMotion} from 'motion/react';

export default function HeroReveal(){
 const ref=useRef(null),[active,setActive]=useState(false),[pinned,setPinned]=useState(false);
 const reduce=useReducedMotion(),rx=useMotionValue(0),ry=useMotionValue(0);
 const rotateX=useSpring(rx,{stiffness:180,damping:22}),rotateY=useSpring(ry,{stiffness:180,damping:22});
 const move=e=>{const rect=ref.current.getBoundingClientRect(),x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height;ref.current.style.setProperty('--reveal-x',`${x*100}%`);ref.current.style.setProperty('--reveal-y',`${y*100}%`);rx.set((.5-y)*12);ry.set((x-.5)*16)};
 const leave=()=>{setActive(false);rx.set(0);ry.set(0)};
 return <motion.button ref={ref} type="button" className={`hero-reveal${active||pinned?' is-revealed':''}${pinned?' is-pinned':''}`} style={reduce?{}:{rotateX,rotateY}} onPointerMove={move} onPointerEnter={()=>setActive(true)} onPointerLeave={leave} onFocus={()=>setActive(true)} onBlur={()=>{setActive(false);setPinned(false)}} onClick={()=>setPinned(v=>!v)} aria-label="Reveal the TAP learning journey: lesson, attempt, progress" aria-pressed={pinned}>
  <span className="hero-reveal-id">TAP / THE LEARNING JOURNEY</span>
  <span className="hero-reveal-rest">Every step<br/>leaves a trace.<small>HOVER TO UNCOVER ↗</small></span>
  <span className="hero-reveal-content" aria-hidden="true"><span>LESSON</span><span>ATTEMPT</span><span>PROGRESS</span></span>
  <span className="hero-reveal-light" aria-hidden="true"/>
 </motion.button>;
}
