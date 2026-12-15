import React,{useRef} from 'react';
import {motion,useReducedMotion,useScroll,useTransform} from 'motion/react';

const steps=[
 ['01','LEARN','Follow a clear lesson path.'],
 ['02','PRACTISE','Try the skill for yourself.'],
 ['03','MEASURE','See scores, errors and time.'],
 ['04','REFLECT','Understand what went wrong.'],
 ['05','IMPROVE','Get the right next challenge.'],
 ['06','RETRY','Try a fresh exercise.'],
 ['07','COACH','Share the evidence with your trainer.'],
 ['08','GROW','See how your skills develop.']
];

function JourneyCard({item,index,progress,reduce}){
 const start=index*.09;
 const y=useTransform(progress,[start,Math.min(start+.22,1)],[reduce?0:700,0]);
 const rotate=useTransform(progress,[start,Math.min(start+.22,1)],[reduce?0:8-index*2,0]);
 return <motion.article className="folio-journey-card" style={reduce?{}:{y,rotate,zIndex:index+1}}>
  <span>{item[0]} / 08</span><strong>{item[1]}</strong><p>{item[2]}</p>
 </motion.article>;
}

export default function FolioJourney({onEnter}){
 const ref=useRef(null),workRef=useRef(null),reduce=useReducedMotion();
 const {scrollYProgress}=useScroll({target:ref,offset:['start start','end end']});
 const {scrollYProgress:workProgress}=useScroll({target:workRef,offset:['start end','end start']});
 const count=useTransform(scrollYProgress,value=>`${Math.min(100,Math.round(value*118))}`);
 const railX=useTransform(workProgress,[0,1],['0%','-36%']);
 return <>
  <section ref={ref} className="folio-journey" aria-labelledby="folio-journey-title">
   <div className="folio-journey-sticky">
    <div className="folio-journey-copy"><span className="folio-kicker">01 / THE LEARNING LOOP</span><h2 id="folio-journey-title">Training<br/>that moves<br/><em>forward.</em></h2><div className="folio-journey-meter"><motion.span>{count}</motion.span><span>% THROUGH THE JOURNEY</span></div></div>
    <div className="folio-journey-stack">{steps.map((item,index)=><JourneyCard key={item[0]} item={item} index={index} progress={scrollYProgress} reduce={reduce}/>)}</div>
    <span className="folio-journey-edge">SCROLL TO EXPLORE ↓</span>
   </div>
  </section>
  <section ref={workRef} className="folio-work" aria-labelledby="folio-work-title"><div className="folio-work-heading"><span>02 / INSIDE THE PLATFORM</span><h2 id="folio-work-title">ONE CONNECTED<br/>TRAINING SPACE</h2></div><div className="folio-work-window"><motion.div className="folio-work-rail" style={reduce?{}:{x:railX}}>{[
   ['LESSONS','Video and course material stay within reach.','01'],
   ['PRACTICALS','Real decisions become evidence of skill.','02'],
   ['COACHING','Feedback points to a useful next action.','03'],
   ['ANALYTICS','Trainers see progress across the batch.','04']
  ].map(([title,description,number])=><article key={number}><span>{number} / TAP</span><h3>{title}</h3><p>{description}</p><div className="folio-work-rule"/></article>)}</motion.div></div><div className="folio-work-action"><p>From the first lesson to the next improvement.</p><button onClick={onEnter}>Enter the workspace ↗</button></div></section>
 </>;
}


