import React,{useRef} from 'react';
import {motion,useScroll,useTransform,useReducedMotion} from 'motion/react';
import {ArrowUpRight,ArrowDown,BookOpen,Activity,ShieldCheck} from 'lucide-react';

export default function CinematicHero({onEnter}){
 const ref=useRef(null),reduced=useReducedMotion();
 const {scrollYProgress}=useScroll({target:ref,offset:['start start','end start']});
 const rotate=useTransform(scrollYProgress,[0,1],[0,110]);
 const y=useTransform(scrollYProgress,[0,1],[0,160]);
 return <section ref={ref} className="cinema-hero" aria-labelledby="cinema-title">
  <div className="cinema-grid" aria-hidden="true"/>
  <motion.div className="cinema-orbit" aria-hidden="true" style={reduced?{}:{rotate,y}}><i/><i/><i/><div className="cinema-core"><span>T</span></div><b/><b/><b/></motion.div>
  <div className="cinema-copy"><motion.p initial={{opacity:0}} animate={{opacity:1}} className="cinema-kicker">TRAINING ANALYTICS PORTAL / TAP</motion.p><motion.h1 id="cinema-title" initial={{opacity:0,y:reduced?0:24}} animate={{opacity:1,y:0}} transition={{duration:.8}}>Learning in motion.<br/><em>Progress in focus.</em></motion.h1><p>Every lesson. Every attempt. A clearer picture of what comes next.</p><div className="cinema-actions"><button onClick={onEnter}>Enter your workspace <ArrowUpRight size={18}/></button><a href="#workspace-preview">Explore TAP <ArrowDown size={16}/></a></div></div>
  <div className="cinema-chapters">{[[BookOpen,'01','Learn with direction','Courses and lessons, connected.'],[Activity,'02','Understand the attempt','Scores, decisions and useful feedback.'],[ShieldCheck,'03','See the progress','Fresh practice. Evidence of improvement.']].map(([Icon,n,title,text],i)=><motion.a href="#workspace-preview" key={n} initial={{opacity:0,y:reduced?0:35}} whileInView={{opacity:1,y:0}} viewport={{once:true}} transition={{duration:.6,delay:reduced?0:i*.12}}><div><Icon size={25}/><span>{n}</span></div><h2>{title}</h2><p>{text}</p><ArrowUpRight className="cinema-card-arrow" size={18}/></motion.a>)}</div>
  <div className="cinema-foot"><span>LEARN / PRACTISE / IMPROVE</span><a href="#workspace-preview">Scroll to discover ↓</a></div>
 </section>
}
