import React, {useState} from 'react';
import {ArrowUpRight, Check, BookOpen, MessageSquare, BarChart3} from 'lucide-react';

export function TapMark() {
  return <span className="tap-mark" aria-hidden="true"><i/><i/><i/></span>;
}

const views = [
  {label:'Learn', icon:BookOpen, title:'A clear path forward.', detail:'Lessons, checkpoints and practical work in one place.', values:[30,46,42,62,58,76,88], metric:'7 / 12', caption:'Lessons completed', action:'Continue learning', tasks:['Docker fundamentals','Container networking','Practical checkpoint']},
  {label:'Coach', icon:MessageSquare, title:'Make feedback count.', detail:'Open the attempt behind a difficulty and choose the next action.', values:[38,34,51,45,68,72,86], metric:'3', caption:'Learners ready for review', action:'Review learner evidence', tasks:['Review a saved attempt','Give specific feedback','Assign the next challenge']},
  {label:'Measure', icon:BarChart3, title:'See progress take shape.', detail:'Connect course activity, assessment results and independent practice.', values:[24,36,49,47,64,79,92], metric:'82%', caption:'Illustrative batch average', action:'Explore batch progress', tasks:['Course completion','Assessment performance','Practical improvement']}
];

export default function TrainingPreview({onEnter}) {
  const [selected,setSelected] = useState(0);
  const view = views[selected];
  return <section className="training-preview" aria-label="Interactive training portal preview">
    <div className="training-preview-top"><span><TapMark/>Your learning workspace</span><small>Illustrative preview</small></div>
    <div className="training-preview-tabs" aria-label="Explore portal capabilities">
      {views.map((item,index)=><button key={item.label} aria-pressed={selected===index} onClick={()=>setSelected(index)}><item.icon size={16}/>{item.label}</button>)}
    </div>
    <div className="training-preview-body" key={selected} aria-live="polite">
      <h2>{view.title}</h2><p>{view.detail}</p>
      <div className="training-preview-chart"><div><strong>{view.metric}</strong><span>{view.caption}</span></div><div className="training-bars" aria-hidden="true">{view.values.map((value,index)=><i key={index} style={{height:value+'%',animationDelay:index*45+'ms'}}/>)}</div></div>
      <ul>{view.tasks.map((task,index)=><li key={task}><span>{index===0?<Check size={14}/>:index+1}</span>{task}<ArrowUpRight size={15}/></li>)}</ul>
      <button className="training-preview-action" onClick={onEnter}>{view.action}<ArrowUpRight size={18}/></button>
    </div>
  </section>;
}

