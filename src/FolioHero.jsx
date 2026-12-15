import React,{useEffect,useRef,useState} from 'react';
import {motion,useReducedMotion,useScroll,useTransform} from 'motion/react';
import {ArrowDown,ArrowUpRight} from 'lucide-react';
import HeroReveal from './HeroReveal';

export default function FolioHero({onEnter}){
 const ref=useRef(null),reduce=useReducedMotion();
 const [loading,setLoading]=useState(!reduce),[count,setCount]=useState(0),[hovered,setHovered]=useState(false);
 useEffect(()=>{if(reduce){setLoading(false);return}const start=performance.now(),duration=2800;let frame;const tick=now=>{const p=Math.max(0,Math.min(1,(now-start)/duration));setCount(Math.floor(p*100));if(p<1)frame=requestAnimationFrame(tick);else setTimeout(()=>setLoading(false),1300)};frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame)},[reduce]);
 const {scrollYProgress}=useScroll({target:ref,offset:['start start','end start']});
 const drift=useTransform(scrollYProgress,[0,1],[0,-95]);
 const paperTurn=useTransform(scrollYProgress,[0,.6,1],[0,-5,-12]);
 const paperScale=useTransform(scrollYProgress,[0,.6,1],[1,.9,.72]);
 return <section className="folio-hero" ref={ref} aria-labelledby="folio-title" onMouseEnter={()=>setHovered(true)} onMouseLeave={()=>setHovered(false)}>
  {loading&&<motion.div className="folio-loader" initial={{y:0}} animate={{y:'-100%'}} transition={{duration:.8,delay:3.0,ease:[.76,0,.24,1]}} aria-label="Loading TAP"><span>TAP / LEARNING IN MOTION</span><strong>{count}<small>%</small></strong><i style={{transform:`scaleX(${count/100})`}}/></motion.div>}
  <div className="folio-topline"><span>HELLO,<br/>WELCOME TO TAP<br/>TRAINING ANALYTICS PORTAL</span><span>LEARN<br/>PRACTISE<br/>IMPROVE</span><span>BUILT FOR LEARNERS<br/>AND THE PEOPLE<br/>WHO GUIDE THEM</span></div>
  <motion.div className={`folio-stage${hovered?' is-hovered':''}`} style={reduce?{}:{y:drift}}><div className="folio-paper-host"><HeroReveal/></div><motion.h1 id="folio-title" initial={reduce?false:{opacity:0,x:-65}} animate={{opacity:1,x:0}} transition={{duration:.85,delay:3.1,ease:[.16,1,.3,1]}}>Training<br/>Analytics</motion.h1><motion.div className="folio-amp" initial={reduce?false:{opacity:0,scale:.7}} animate={{opacity:1,scale:1}} transition={{duration:.7,delay:3.25}}>&amp;</motion.div><motion.h2 initial={reduce?false:{opacity:0,x:65}} animate={{opacity:1,x:0}} transition={{duration:.85,delay:3.15,ease:[.16,1,.3,1]}}>Visible<br/>Progress</motion.h2></motion.div>
  <div className="folio-bottomline"><button onClick={onEnter}>Enter workspace <ArrowUpRight size={17}/></button><span>Real learning leaves a trace.</span><a href="#workspace-preview">Explore TAP <ArrowDown size={16}/></a></div>
 </section>;
}

import './hero-reveal.css';



