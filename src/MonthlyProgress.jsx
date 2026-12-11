import React,{useState} from 'react';
import {BookOpen,Camera,CheckCircle2,ChevronLeft,ChevronRight,Trophy,Zap} from 'lucide-react';

const MILESTONES=[3,7,14,22,30,60,100];

export default function MonthlyProgress({data}){
 const [month,setMonth]=useState(()=>new Date().toISOString().slice(0,7));
 const [copied,setCopied]=useState(false);
 const [year,number]=month.split('-').map(Number);
 const days=new Set(data.activityDays||[]);
 const count=new Date(Date.UTC(year,number,0)).getUTCDate();
 const offset=(new Date(Date.UTC(year,number-1,1)).getUTCDay()+6)%7;
 const shift=delta=>setMonth(new Date(Date.UTC(year,number-1+delta,1)).toISOString().slice(0,7));
 const longLabel=new Date(Date.UTC(year,number-1,1)).toLocaleDateString('en',{month:'long',year:'numeric',timeZone:'UTC'});
 const shortLabel=new Date(Date.UTC(year,number-1,1)).toLocaleDateString('en',{month:'short',year:'numeric',timeZone:'UTC'}).toUpperCase();
 const active=[...days].filter(day=>day.startsWith(month)).length;
 const current=data.streak?.current||0;
 const longest=data.streak?.longest||0;
 const lessonCount=data.lessonCount||0;
 const milestone=MILESTONES.find(n=>n>current)||current;
 const daysToMilestone=Math.max(0,milestone-current);
 const chainTotal=Math.min(22,Math.max(14,milestone));
 const chainPerRow=Math.ceil(chainTotal/2);
 const chainRows=[
  Array.from({length:chainPerRow},(_,i)=>i+1),
  Array.from({length:chainTotal-chainPerRow},(_,i)=>chainPerRow+i+1)
 ];

 async function shareSummary(){
  const text=`TAP Monthly Progress (${longLabel}): ${current}-day streak, ${longest}-day longest streak, ${active}/${count} active days, ${lessonCount} lessons completed.`;
  try{
   if(typeof navigator!=='undefined'&&navigator.clipboard?.writeText){
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(()=>setCopied(false),2500);
   }
  }catch{}
 }

 const cells=[
  ...Array.from({length:offset},()=>null),
  ...Array.from({length:count},(_,i)=>i+1)
 ];
 const rows=[];
 for(let i=0;i<cells.length;i+=7)rows.push(cells.slice(i,i+7));

 return <section className="monthly-progress" aria-label="Monthly progress and learning streaks">
  <div className="monthly-head">
   <h2>Monthly <em>progress</em></h2>
   <p>{longLabel} · UTC</p>
  </div>

  <div className="streak-card">
   <div className="streak-card-top">
    <div className="streak-title-wrap">
     <span className="streak-badge" aria-hidden="true"><Zap size={16} fill="currentColor"/></span>
     <strong>My streaks</strong>
    </div>
    <button type="button" className="streak-share-btn" onClick={()=>{void shareSummary()}}>
     <Camera size={14}/>
     <span>{copied?'Copied':'Share'}</span>
    </button>
   </div>

   <div className="streak-hero">
    <strong>{current}</strong>
    <em>{current===1?'Day':'Days'}</em>
   </div>

   <div className="streak-chain" aria-label={`Streak milestone tracker: ${current} of ${milestone} days`}>
    {chainRows.map((row,ri)=><div className="streak-chain-row" key={ri} style={{gridTemplateColumns:`repeat(${chainPerRow},minmax(0,1fr))`}}>
     {row.map((step,si)=>{
      const activeStep=step<=current;
      const prevActive=si>0&&row[si-1]<=current&&activeStep;
      const nextActive=si<row.length-1&&row[si+1]<=current&&activeStep;
      const isStart=step===1;
      const isCurrent=current>0&&step===Math.min(current,chainTotal);
      const isEnd=step===chainTotal;
      return <span key={step} className={`streak-node ${activeStep?'is-active':''} ${isCurrent?'is-current':''} ${prevActive?'join-left':''} ${nextActive?'join-right':''}`} title={`Day ${step}`}>
       {isStart?'D1':isCurrent?`D${current}`:activeStep?<Zap size={12} fill="currentColor"/>:isEnd?`D${milestone}`:''}
      </span>;
     })}
    </div>)}
   </div>

   <div className="streak-stat-grid">
    <div className="streak-stat-tile">
     <div className="streak-stat-val"><Zap size={17} className="icon-orange" fill="currentColor"/><strong>{daysToMilestone}</strong><em>{daysToMilestone===1?'day':'days'}</em></div>
     <span>Next milestone</span>
    </div>
    <div className="streak-stat-tile">
     <div className="streak-stat-val"><Trophy size={17} className="icon-lime"/><strong>{longest}</strong><em>{longest===1?'day':'days'}</em></div>
     <span>Longest streak</span>
    </div>
    <div className="streak-stat-tile">
     <div className="streak-stat-val"><CheckCircle2 size={17} className="icon-green"/><strong>{active}<small>/{count}</small></strong></div>
     <span>Active days</span>
    </div>
    <div className="streak-stat-tile">
     <div className="streak-stat-val"><BookOpen size={17} className="icon-blue"/><strong>{lessonCount}</strong></div>
     <span>Lessons</span>
    </div>
   </div>
  </div>

  <div className="streak-calendar-card">
   <div className="streak-month">
    <button type="button" className="streak-nav-btn" onClick={()=>shift(-1)} aria-label="Previous month"><ChevronLeft size={16}/></button>
    <strong>{shortLabel}</strong>
    <button type="button" className="streak-nav-btn" onClick={()=>shift(1)} aria-label="Next month"><ChevronRight size={16}/></button>
   </div>
   <div className="streak-calendar" role="grid" aria-label={'Activity in '+longLabel}>
    {['M','T','W','T','F','S','S'].map((d,i)=><span key={i} className="streak-weekday">{d}</span>)}
    {rows.map((row,ri)=>row.map((dayNum,ci)=>{
     if(dayNum===null)return <span key={`blank-${ri}-${ci}`} className="streak-blank"/>;
     const iso=month+'-'+String(dayNum).padStart(2,'0');
     const isActive=days.has(iso);
     const prevDay=ci>0&&row[ci-1]!==null?month+'-'+String(row[ci-1]).padStart(2,'0'):null;
     const nextDay=ci<row.length-1&&row[ci+1]!==null?month+'-'+String(row[ci+1]).padStart(2,'0'):null;
     const joinLeft=isActive&&prevDay&&days.has(prevDay);
     const joinRight=isActive&&nextDay&&days.has(nextDay);
     return <span key={iso} className={`streak-day ${isActive?'active':''} ${joinLeft?'join-left':''} ${joinRight?'join-right':''}`} aria-label={iso+(isActive?' active':' no recorded activity')} title={iso+(isActive?' · Active':'')}>
      <i>{isActive?<Zap size={13} fill="currentColor"/>:dayNum}</i>
     </span>;
    }))}
   </div>
   <p className="streak-footnote">Complete a lesson or submit an assessment to record a day. Days reset at midnight UTC.</p>
  </div>
 </section>;
}
