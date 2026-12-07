import React,{useId,useState} from 'react';
import {motion,AnimatePresence,useReducedMotion} from 'motion/react';
import {BookOpen,SquareCheck,MessageCircle,Check} from 'lucide-react';

const steps=[
 {title:'Learn',Icon:BookOpen,heading:'One lesson closer.',text:'A clear course path, with room to learn at your own pace.',label:'Data foundations',detail:'7 of 12 lessons complete',value:7,max:12},
 {title:'Practise',Icon:SquareCheck,heading:'Make it click.',text:'Put an idea to work. See your score, errors and time together.',label:'Module checkpoint',detail:'Review every answer after submission',value:3,max:4},
 {title:'Grow',Icon:MessageCircle,heading:'A useful next step.',text:'Turn trainer feedback into focused practice and a learning plan.',label:'Personal learning plan',detail:'Learn, practise, submit for trainer review',value:2,max:3}
];
export default function LearningJourney(){
 const [step,setStep]=useState(0),reduced=useReducedMotion(),id=useId(),item=steps[step];
 return <div className="learning-journey"><motion.img className="journey-art" src="/assets/course-data.webp" alt="A sculptural ivory learning path connecting cobalt blue data tiles" width="1024" height="1024" fetchPriority="high" initial={false} animate={{rotate:reduced?0:[-3,2,0],y:reduced?0:[8,-3,0]}} transition={{duration:reduced?0:.8,ease:[.16,1,.3,1]}}/>
 <div className="journey-controls" role="group" aria-label="Explore the learning journey">{steps.map(({title,Icon},index)=><button type="button" key={title} aria-pressed={step===index} aria-controls={id} onClick={()=>setStep(index)}>{step===index&&<motion.span className="journey-selected" layoutId={reduced?undefined:'learning-journey-step'} transition={{duration:.25,ease:[.16,1,.3,1]}}/>}<Icon size={16}/><span>{title}</span>{index<step&&<Check size={13}/>}</button>)}</div>
 <div className="journey-stage" id={id}><AnimatePresence mode="wait" initial={false}><motion.div className="journey-note" key={step} initial={{opacity:.6,clipPath:reduced?'none':'inset(0 0 12% 0 round 14px)'}} animate={{opacity:1,clipPath:reduced?'none':'inset(0 0 0 0 round 14px)'}} exit={{opacity:.6}} transition={{duration:reduced?.1:.22,ease:[.16,1,.3,1]}}><span className="journey-status"><item.Icon size={17}/>{item.label}</span><h2>{item.heading}</h2><p>{item.text}</p><div className="journey-progress"><progress value={item.value} max={item.max} aria-label={`${item.title}: illustrative progress`}/><span>{item.detail}</span></div></motion.div></AnimatePresence></div><span className="journey-caption">Illustrative learning journey · Choose a step to explore</span></div>;
}
