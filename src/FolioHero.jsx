import React,{useEffect,useRef,useState} from 'react';
import {motion,useReducedMotion,useScroll,useTransform} from 'motion/react';
import {ArrowDown,ArrowUpRight} from 'lucide-react';
import EntrySurface from './EntrySurface';
import './tap-scenes.css';
import HeroReveal from './HeroReveal';

export default function FolioHero({onEnter}){
 const ref=useRef(null),reduce=useReducedMotion();
 const [loading,setLoading]=useState(()=>{
  if(reduce)return false;
  try{return sessionStorage.getItem('tap-entry-seen')!=='1'&&!window.location.hash}catch{return true}
 }),[hovered,setHovered]=useState(false);
 const {scrollYProgress}=useScroll({target:ref,offset:['start start','end start']});
 const drift=useTransform(scrollYProgress,[0,1],[0,-95]);
 const paperTurn=useTransform(scrollYProgress,[0,.6,1],[0,-5,-12]);
 const paperScale=useTransform(scrollYProgress,[0,.6,1],[1,.9,.72]);
 return <section className="folio-hero" ref={ref} aria-labelledby="folio-title" onMouseEnter={()=>setHovered(true)} onMouseLeave={()=>setHovered(false)}>
  {loading&&!reduce&&<EntrySurface target={ref} onDone={()=>setLoading(false)}/>}
  <div className="folio-topline"><span>HELLO,<br/>WELCOME TO TAP<br/>TRAINING ANALYTICS PORTAL</span><span>LEARN<br/>PRACTISE<br/>IMPROVE</span><span>BUILT FOR LEARNERS<br/>AND THE PEOPLE<br/>WHO GUIDE THEM</span></div>
  <motion.div className={`folio-stage${hovered?' is-hovered':''}`} style={reduce?{}:{y:drift}}><div className="folio-paper-host"><HeroReveal/></div><motion.h1 id="folio-title" initial={reduce?false:{opacity:0,x:-65}} animate={reduce||!loading?{opacity:1,x:0}:{opacity:0,x:-65}} transition={{duration:reduce?0:.65,delay:0,ease:[.16,1,.3,1]}}>Training<br/>Analytics</motion.h1><motion.div className="folio-amp" initial={reduce?false:{opacity:0,scale:.7}} animate={reduce||!loading?{opacity:1,scale:1}:{opacity:0,scale:.7}} transition={{duration:reduce?0:.55,delay:reduce?0:.08}}>&amp;</motion.div><motion.h2 initial={reduce?false:{opacity:0,x:65}} animate={reduce||!loading?{opacity:1,x:0}:{opacity:0,x:65}} transition={{duration:reduce?0:.65,delay:reduce?0:.04,ease:[.16,1,.3,1]}}>Visible<br/>Progress</motion.h2></motion.div>
  <div className="folio-bottomline"><button onClick={onEnter}>Enter workspace <ArrowUpRight size={17}/></button><span>Real learning leaves a trace.</span><a href="#workspace-preview">Explore TAP <ArrowDown size={16}/></a></div>
 </section>;
}

import './hero-reveal.css';



