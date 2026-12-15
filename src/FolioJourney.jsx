import React,{useRef} from 'react';
import {motion,useReducedMotion,useScroll,useTransform} from 'motion/react';

const steps=[
 ['Learn','Follow a lesson path.'],['Practise','Try the skill yourself.'],
 ['Measure','See scores, errors and time.'],['Reflect','Understand what went wrong.'],
 ['Improve','Get a targeted challenge.'],['Retry','Try a fresh exercise.'],
 ['Coach','Share evidence with your trainer.'],['Outcome','See how your skills develop.']
];
const panels=[
 ['Lessons','Follow a course at your own pace.'],['Practicals','Test the skill on a fresh part.'],
 ['Coaching','Trace feedback to your decision.'],['Analytics','Compare attempts across the batch.'],
 ['Progress','Review the skills you have demonstrated.']
];
function Card({item,index,progress,reduce}){
 const y=useTransform(progress,[index*.09,index*.09+.17],['90vh','0vh']);
 const rotate=useTransform(progress,[index*.09,index*.09+.17],[index%2?8:-8,0]);
 const scale=useTransform(progress,[.83,.92,1],[1,6,150]);
 return <motion.article className="folio-journey-card" style={reduce?{}:{y,rotate,zIndex:index+1}}>
  <span>0{index+1} / 08</span><strong>{index===7?<><motion.span className="tap-exit-letter" style={reduce?{}:{scale}}>O</motion.span>utcome</>:item[0]}</strong><p>{item[1]}</p>
 </motion.article>;
}
function Panel({item,index,progress,reduce}){
 const left=useTransform(progress,[Math.max(0,(index-1)/4),index===0?.01:index/4],[index===0?'0%':'100%',index*4+'%']);
 return <motion.article className="tap-project" style={reduce?{}:{left,zIndex:index+1}}>
 <span>0{index+1} / {item[0]}</span><div><h3>{item[0]}</h3><p>{item[1]}</p></div></motion.article>;
}
export default function FolioJourney({onEnter}){
 const ref=useRef(null),work=useRef(null),reduce=useReducedMotion();
 const {scrollYProgress:journey}=useScroll({target:ref,offset:['start start','end end']});
 const {scrollYProgress:progress}=useScroll({target:work,offset:['start start','end end']});
 const count=useTransform(journey,v=>String(Math.min(100,Math.round(v*120))));
 return <><section ref={ref} className="folio-journey" aria-label="Learning journey"><div className="folio-journey-sticky">
 <div className="folio-journey-copy"><h2>Training<br/>that moves<br/><em>forward.</em></h2><div className="folio-journey-meter"><motion.span>{count}</motion.span><span>% THROUGH THE JOURNEY</span></div></div>
 <div className="folio-journey-stack">{steps.map((item,index)=><Card key={item[0]} {...{item,index,progress:journey,reduce}}/>)}</div></div></section>
 <section ref={work} className="tap-projects" aria-labelledby="tap-project-title"><div className="tap-project-sticky">
 <header><h2 id="tap-project-title">Inside TAP</h2><button onClick={onEnter}>Enter workspace ↗</button></header>
 <motion.div className="tap-project-line" style={{scaleX:progress}}/>
 <div className="tap-project-deck">{panels.map((item,index)=><Panel key={item[0]} {...{item,index,progress,reduce}}/>)}</div></div></section></>;
}
