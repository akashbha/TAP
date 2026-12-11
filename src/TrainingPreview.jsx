import React from 'react';

export function TapMark(){
 return <span className="tap-mark" aria-hidden="true"><i/><i/><i/></span>;
}

const attempts=[
 {label:'First attempt',percent:60},
 {label:'Second attempt',percent:90}
];

export default function TrainingPreview(){
 return <section className="tap-assessment-card" aria-label="Sample assessment progress">
  <header className="tap-assessment-head">
   <h2>Docker fundamentals</h2>
   <p>Sample assessment</p>
  </header>
  <div className="tap-attempt-list">
   {attempts.map((item,index)=><div className="tap-attempt-row" key={item.label}>
    <div className="tap-attempt-meta">
     <span>{item.label}</span>
     <strong>{item.percent}%</strong>
    </div>
    <div className="tap-attempt-track" role="progressbar" aria-label={item.label} aria-valuenow={item.percent} aria-valuemin={0} aria-valuemax={100}>
     <div className="tap-attempt-fill" style={{'--target-width':`${item.percent}%`,'--bar-delay':`${index*120}ms`}}/>
    </div>
   </div>)}
  </div>
 </section>;
}
