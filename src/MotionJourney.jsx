import React,{useRef} from 'react';
import {motion,useReducedMotion,useScroll,useTransform} from 'motion/react';
import {ArrowUpRight,ArrowDown,BookOpen,ChartNoAxesCombined,MessageSquareText} from 'lucide-react';

const chapters=[
 {number:'01',label:'Learn',title:<>Every lesson has<br/><em>a direction.</em></>,text:'A clear course path, video lessons and a place to keep moving.',Icon:BookOpen},
 {number:'02',label:'Practise',title:<>Turn knowledge<br/><em>into decisions.</em></>,text:'Assessments and practical challenges record what a learner actually tried.',Icon:ChartNoAxesCombined},
 {number:'03',label:'Improve',title:<>The next step,<br/><em>made visible.</em></>,text:'Trainers see the attempt, respond with feedback and follow the improvement.',Icon:MessageSquareText}
];

export default function MotionJourney({onEnter}){
 const target=useRef(null),reduced=useReducedMotion();
 const {scrollYProgress}=useScroll({target,offset:['start start','end end']});
 const turn=useTransform(scrollYProgress,[0,1],[0,80]);
 return <div ref={target} className="journey" aria-label="The TAP learning journey">
  <section className="journey-hero" aria-labelledby="journey-title">
   <div className="journey-label">TAP / TRAINING ANALYTICS PORTAL <span>01 — 03</span></div>
   <div className="journey-hero-inner"><div className="journey-copy"><p className="journey-eyebrow">A clearer way to learn</p><h1 id="journey-title">Make every lesson <em>count.</em></h1><p>From the first video to the next independent attempt, see how learning becomes progress.</p><div className="journey-actions"><button type="button" onClick={onEnter}>Enter workspace <ArrowUpRight size={18}/></button><a href="#journey-chapters">Explore the journey <ArrowDown size={18}/></a></div></div><motion.div className="journey-object" style={reduced?{}:{rotate:turn}} aria-hidden="true"><div className="journey-cube journey-cube-one"/><div className="journey-cube journey-cube-two"/><div className="journey-cube journey-cube-three"/><span className="journey-object-line"/></motion.div></div>
   <div className="journey-hero-footer"><span>LEARN</span><span>PRACTISE</span><span>IMPROVE</span><a href="#journey-chapters">Scroll to discover ↓</a></div>
  </section>
  <div id="journey-chapters" className="journey-chapters">{chapters.map(({number,label,title,text,Icon},index)=><motion.section key={number} className="journey-chapter" initial={reduced?false:{opacity:0,y:42}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:.25}} transition={{duration:.65}}><div className="journey-chapter-index"><span>{number} / 03</span><span>{label}</span></div><div className="journey-chapter-copy"><h2>{title}</h2><p>{text}</p><a href="#workspace-preview">See it in TAP <ArrowUpRight size={17}/></a></div><div className={`journey-chapter-art art-${index}`} aria-hidden="true"><div className="journey-art-grid"/><Icon size={80} strokeWidth={1}/><span>{label.toUpperCase()}</span></div></motion.section>)}</div>
 </div>
}
