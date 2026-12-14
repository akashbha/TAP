import React,{useEffect,useRef,useState} from 'react';
import {motion,useReducedMotion,useScroll,useTransform} from 'motion/react';
import {ArrowDown,ArrowUpRight} from 'lucide-react';

export default function FolioHero({onEnter}){
 const ref=useRef(null),reduce=useReducedMotion();
 const [loading,setLoading]=useState(!reduce),[count,setCount]=useState(0),[hovered,setHovered]=useState(false);
 useEffect(()=>{if(reduce){setLoading(false);return}const start=performance.now(),duration=1450;let frame;const tick=now=>{const p=Math.min(1,(now-start)/duration);setCount(Math.floor(p*100));if(p<1)frame=requestAnimationFrame(tick);else setTimeout(()=>setLoading(false),250)};frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame)},[reduce]);
 const {scrollYProgress}=useScroll({target:ref,offset:['start start','end start']});
 const drift=useTransform(scrollYProgress,[0,1],[0,-95]);
 const paperTurn=useTransform(scrollYProgress,[0,.6,1],[0,-5,-12]);
 const paperScale=useTransform(scrollYProgress,[0,.6,1],[1,.9,.72]);
 return <section className="folio-hero" ref={ref} aria-labelledby="folio-title" onMouseEnter={()=>setHovered(true)} onMouseLeave={()=>setHovered(false)}>
  {loading&&<motion.div className="folio-loader" initial={{y:0}} animate={{y:'-100%'}} transition={{duration:.8,delay:1.7,ease:[.76,0,.24,1]}} aria-label="Loading TAP"><span>TAP / LEARNING IN MOTION</span><strong>{count}<small>%</small></strong><i style={{transform:`scaleX(${count/100})`}}/></motion.div>}
  <div className="folio-topline"><span>HELLO,<br/>WELCOME TO TAP<br/>TRAINING ANALYTICS PORTAL</span><span>LEARN<br/>PRACTISE<br/>IMPROVE</span><span>BUILT FOR LEARNERS<br/>AND THE PEOPLE<br/>WHO GUIDE THEM</span></div>
  <motion.div className={`folio-stage${hovered?' is-hovered':''}`} style={reduce?{}:{y:drift}}><motion.div className="folio-paper" style={reduce?{}:{rotate:paperTurn,scale:paperScale}} aria-hidden="true"><div className="folio-paper-inner"><span>LESSON</span><i/><span>ATTEMPT</span><i/><span>PROGRESS</span></div><span className="folio-hover-note">{hovered?'A CLEARER VIEW OF EVERY NEXT STEP':'SCROLL TO SEE LEARNING MOVE'}</span><div className="folio-orbit"/></motion.div><motion.h1 id="folio-title" initial={reduce?false:{opacity:0,x:-65}} animate={{opacity:1,x:0}} transition={{duration:.85,ease:[.16,1,.3,1]}}>Training<br/>Analytics</motion.h1><motion.div className="folio-amp" initial={reduce?false:{opacity:0,scale:.7}} animate={{opacity:1,scale:1}} transition={{duration:.7,delay:.25}}>&amp;</motion.div><motion.h2 initial={reduce?false:{opacity:0,x:65}} animate={{opacity:1,x:0}} transition={{duration:.85,delay:.15,ease:[.16,1,.3,1]}}>Visible<br/>Progress</motion.h2></motion.div>
  <div className="folio-bottomline"><button onClick={onEnter}>Enter workspace <ArrowUpRight size={17}/></button><span>Real learning leaves a trace.</span><a href="#workspace-preview">Explore TAP <ArrowDown size={16}/></a></div>
 </section>;
}
