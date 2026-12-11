import React,{useEffect,useState} from 'react';
import {ArrowRight,MapPin,RotateCw,ShieldCheck} from 'lucide-react';
import UserAvatar from './UserAvatar';
import './badge.css';

const ROLE_META={
 trainee:{label:'TRAINEE',dept:'Learning Department',code:'LEARN',tone:'sky'},
 trainer:{label:'TRAINER',dept:'Coaching Department',code:'COACH',tone:'amber'},
 admin:{label:'ADMIN',dept:'Operations Department',code:'ADMIN',tone:'sage'}
};

function GlobeStamp({code}){
 return <svg className="badge-globe" viewBox="0 0 92 48" aria-hidden="true">
  <ellipse cx="46" cy="24" rx="43" ry="21" fill="none" stroke="currentColor" strokeWidth="1.4"/>
  <ellipse cx="46" cy="24" rx="24" ry="21" fill="none" stroke="currentColor" strokeWidth="1.2"/>
  <path d="M5 17h82M5 31h82M46 3v42" fill="none" stroke="currentColor" strokeWidth="1.1"/>
  <rect x="26" y="15" width="40" height="18" rx="4" fill="currentColor" className="badge-globe-pill"/>
  <text x="46" y="27.5" textAnchor="middle" fontSize="10" fontWeight="700" letterSpacing="1.6" className="badge-globe-text">{code}</text>
 </svg>;
}

export default function WelcomeBadge({user,justRegistered=false,onContinue}){
 const [flipped,setFlipped]=useState(false);
 const [tilt,setTilt]=useState({x:0,y:0});
 const meta=ROLE_META[user?.role]||ROLE_META.trainee;
 const year=new Date().getFullYear();

 useEffect(()=>{
  const onKey=e=>{
   if(e.key==='Escape')onContinue?.();
  };
  document.addEventListener('keydown',onKey);
  return()=>document.removeEventListener('keydown',onKey);
 },[onContinue]);

 function handleMove(e){
  const rect=e.currentTarget.getBoundingClientRect();
  const px=(e.clientX-rect.left)/rect.width-.5;
  const py=(e.clientY-rect.top)/rect.height-.5;
  setTilt({x:Number((-py*10).toFixed(2)),y:Number((px*14).toFixed(2))});
 }

 return <main className="badge-stage" aria-label="Workspace welcome pass">
  <div className="badge-pendulum">
   <div className="badge-lanyard" aria-hidden="true">
    <div className="lanyard-strap"/>
    <div className="lanyard-collar"/>
    <div className="lanyard-ring"/>
    <div className="lanyard-clasp">
     <span className="clasp-hook"/>
    </div>
   </div>

   <div className="badge-deck" onMouseMove={handleMove} onMouseLeave={()=>setTilt({x:0,y:0})}>
    <div className="badge-shadow-card" aria-hidden="true">
     <div className="badge-slot"/>
     <div className="badge-shadow-copy">
      <strong>TAP<span>.</span></strong>
      <span>TRAINING ANALYTICS PORTAL</span>
      <p>Verified workspace credential</p>
     </div>
    </div>

    <div className="badge-front-swing">
    <button type="button" className={`badge-card-3d ${flipped?'is-flipped':''}`} aria-label={flipped?'Show front of workspace pass':'Show back of workspace pass'} onClick={()=>setFlipped(f=>!f)} style={{transform:`rotateX(${tilt.x}deg) rotateY(${tilt.y+(flipped?180:0)}deg)`}}>
     <div className="badge-face badge-front">
      <div className="badge-slot" aria-hidden="true"/>
      <UserAvatar name={user?.name} avatarUrl={user?.avatarUrl} className={`badge-avatar tone-${meta.tone}`}/>
      <div className="badge-identity">
       <h1>{user?.name||'Learnspace User'}</h1>
       <span className="badge-role">{meta.label}</span>
       {user?.headline?<p className="badge-headline">{user.headline}</p>:<span className="badge-org">TAP · TRAINING ANALYTICS PORTAL</span>}
       {(user?.location||user?.timezone)&&<span className="badge-meta-line"><MapPin size={11}/>{[user.location,user.timezone].filter(Boolean).join(' · ')}</span>}
       {Array.isArray(user?.skills)&&user.skills.length>0&&<div className="badge-skills">{user.skills.slice(0,3).map(s=><span key={s}>{s}</span>)}{user.skills.length>3&&<span>+{user.skills.length-3}</span>}</div>}
      </div>
      <div className="badge-footer-stamps">
       <GlobeStamp code={meta.code}/>
       <div className="badge-dept-tag">
        <small>TAP WORKSPACE · {year}</small>
        <strong>{user?.department||meta.dept}</strong>
       </div>
      </div>
     </div>

     <div className="badge-face badge-back">
      <div className="badge-slot" aria-hidden="true"/>
      <div className="badge-back-top">
       <span className="badge-back-brand">TAP<span>.</span></span>
       <span className="badge-back-pill"><ShieldCheck size={13}/>{justRegistered?'REGISTERED':'VERIFIED'}</span>
      </div>
      <div className="badge-back-body">
       <small>ACCOUNT HOLDER</small>
       <strong>{user?.name}</strong>
       <small>EMAIL</small>
       <p>{user?.email}</p>
       <small>TRACK &amp; LOCATION</small>
       <p>{[meta.label,user?.department||meta.dept,user?.location].filter(Boolean).join(' · ')}</p>
       {(user?.learningGoals||user?.bio)&&<><small>{user?.role==='trainee'?'LEARNING FOCUS':'FOCUS & BIO'}</small><p className="badge-back-clamp">{user.learningGoals||user.bio}</p></>}
       {user?.phone&&<><small>CONTACT</small><p>{user.phone}</p></>}
      </div>
      <div className="badge-back-foot">
       <span>Training Analytics Portal</span>
       <span>Click card to flip</span>
      </div>
     </div>
    </button>
    </div>
   </div>
  </div>

  <div className="badge-actions">
   <p className="badge-caption">{justRegistered?'Account created — your workspace pass is ready.':'Welcome back — your workspace pass is ready.'}</p>
   <div className="badge-buttons">
    <button type="button" className="button primary badge-enter-btn" autoFocus onClick={onContinue}>
     <span>Enter workspace</span>
     <ArrowRight size={17}/>
    </button>
    <button type="button" className="button subtle badge-flip-btn" onClick={()=>setFlipped(f=>!f)}>
     <RotateCw size={15}/>
     <span>{flipped?'Front':'Flip pass'}</span>
    </button>
   </div>
  </div>
 </main>;
}
