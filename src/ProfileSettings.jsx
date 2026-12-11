import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Briefcase,Camera,CheckCircle2,Compass,Eye,EyeOff,Globe,IdCard,KeyRound,Link2,MapPin,Phone,Plus,RotateCcw,RotateCw,Sparkles,Trash2,UserRound,X} from 'lucide-react';
import {api} from './api';
import UserAvatar from './UserAvatar';

const SUGGESTED_SKILLS={
 trainee:['Docker','Kubernetes','Linux','SQL','Python','3D Printing','Data Quality','Git'],
 trainer:['Mentoring','Docker','Kubernetes','Data Quality','Systems Design','SQL','Code Review','Curriculum'],
 admin:['Operations','Governance','Analytics','Curriculum','Cohort Planning','Security','Facilitation','QA']
};

export function profileCompleteness(profile={}){
 const checks=[
  Boolean(profile.avatarUrl),
  Boolean(profile.headline?.trim()),
  Boolean(profile.department?.trim()),
  Boolean(profile.location?.trim()),
  Boolean(profile.timezone?.trim()),
  Boolean(profile.bio?.trim()),
  Boolean(profile.learningGoals?.trim()),
  Array.isArray(profile.skills)&&profile.skills.length>0,
  Boolean(profile.phone?.trim()||profile.linkedinUrl?.trim()||profile.portfolioUrl?.trim())
 ];
 const filled=checks.filter(Boolean).length;
 return {filled,total:checks.length,percent:Math.round((filled/checks.length)*100)};
}

function emptyDraft(user={}){
 return {
  name:user?.name||'',
  avatarUrl:user?.avatarUrl||'',
  headline:user?.headline||'',
  department:user?.department||'',
  location:user?.location||'',
  timezone:user?.timezone||'',
  phone:user?.phone||'',
  bio:user?.bio||'',
  learningGoals:user?.learningGoals||'',
  skills:Array.isArray(user?.skills)?[...user.skills]:[],
  linkedinUrl:user?.linkedinUrl||'',
  portfolioUrl:user?.portfolioUrl||''
 };
}

async function compressAvatar(file){
 if(!file)return '';
 if(file.size>5*1024*1024)throw new Error('Choose an image smaller than 5 MB.');
 if(!/^image\/(png|jpeg|webp|gif)$/i.test(file.type))throw new Error('Use a PNG, JPEG, WebP, or GIF image.');
 const objectUrl=URL.createObjectURL(file);
 try{
  const img=await new Promise((resolve,reject)=>{
   const el=new Image();
   el.onload=()=>resolve(el);
   el.onerror=()=>reject(new Error('Could not read the selected image.'));
   el.src=objectUrl;
  });
  const side=Math.min(img.naturalWidth||img.width,img.naturalHeight||img.height);
  const sx=Math.max(0,((img.naturalWidth||img.width)-side)/2);
  const sy=Math.max(0,((img.naturalHeight||img.height)-side)/2);
  const canvas=document.createElement('canvas');
  canvas.width=256;
  canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(img,sx,sy,side,side,0,0,256,256);
  let dataUrl=canvas.toDataURL('image/webp',0.86);
  if(!dataUrl.startsWith('data:image/webp')||dataUrl.length>320000){
   dataUrl=canvas.toDataURL('image/jpeg',0.84);
  }
  if(dataUrl.length>340000){
   dataUrl=canvas.toDataURL('image/jpeg',0.68);
  }
  return dataUrl;
 }finally{
  URL.revokeObjectURL(objectUrl);
 }
}

export default function ProfileSettings({user,open,onClose,onUpdated,onShowBadge}){
 const dialog=useRef(null);
 const [form,setForm]=useState(()=>emptyDraft(user));
 const [skillInput,setSkillInput]=useState('');
 const [section,setSection]=useState('all');
 const [previewFlipped,setPreviewFlipped]=useState(false);
 const [profileBusy,setProfileBusy]=useState(false);
 const [profileStatus,setProfileStatus]=useState('');
 const [profileError,setProfileError]=useState('');

 const [currentPassword,setCurrentPassword]=useState('');
 const [newPassword,setNewPassword]=useState('');
 const [confirmPassword,setConfirmPassword]=useState('');
 const [showPasswords,setShowPasswords]=useState(false);
 const [pwBusy,setPwBusy]=useState(false);
 const [pwStatus,setPwStatus]=useState('');
 const [pwError,setPwError]=useState('');

 useEffect(()=>{
  if(open){
   setForm(emptyDraft(user));
   setSkillInput('');
   setSection('all');
   setPreviewFlipped(false);
   setProfileStatus('');
   setProfileError('');
   setPwStatus('');
   setPwError('');
   dialog.current?.showModal?.();
  }else if(dialog.current?.open){
   dialog.current.close();
  }
 },[open,user?.id,user?.profileUpdatedAt]);

 const savedSnapshot=useMemo(()=>JSON.stringify(emptyDraft(user)),[user]);
 const isDirty=useMemo(()=>JSON.stringify(form)!==savedSnapshot,[form,savedSnapshot]);
 const completeness=useMemo(()=>profileCompleteness(form),[form]);

 if(!open)return null;

 const roleKey=user?.role==='admin'?'admin':user?.role==='trainer'?'trainer':'trainee';
 const roleTitle=roleKey==='admin'?'Administrator':roleKey==='trainer'?'Trainer':'Trainee';
 const suggestions=SUGGESTED_SKILLS[roleKey];
 const goalsLabel=roleKey==='trainee'?'Learning goals & focus':roleKey==='trainer'?'Coaching & facilitation focus':'Operational focus & goals';

 const updateField=(key,value)=>{
  setForm(prev=>({...prev,[key]:value}));
  setProfileStatus('');
  setProfileError('');
 };

 const addSkill=raw=>{
  const tag=String(raw??skillInput).trim();
  if(!tag)return;
  if(tag.length>36){setProfileError('Each skill tag must be 36 characters or fewer.');return;}
  if(form.skills.some(s=>s.toLowerCase()===tag.toLowerCase())){
   setSkillInput('');
   return;
  }
  if(form.skills.length>=12){setProfileError('You can add up to 12 skill tags.');return;}
  updateField('skills',[...form.skills,tag]);
  setSkillInput('');
 };

 const toggleSkill=tag=>{
  const exists=form.skills.some(s=>s.toLowerCase()===tag.toLowerCase());
  if(exists){
   updateField('skills',form.skills.filter(s=>s.toLowerCase()!==tag.toLowerCase()));
  }else{
   addSkill(tag);
  }
 };

 const detectTimezone=()=>{
  try{
   const tz=Intl.DateTimeFormat().resolvedOptions().timeZone;
   if(tz)updateField('timezone',tz);
  }catch{}
 };

 const pickPhoto=async e=>{
  const file=e.target.files?.[0];
  e.target.value='';
  if(!file)return;
  setProfileError('');setProfileStatus('');
  try{
   const next=await compressAvatar(file);
   updateField('avatarUrl',next);
  }catch(err){
   setProfileError(err.message);
  }
 };

 const saveProfile=async e=>{
  e.preventDefault();
  setProfileError('');setProfileStatus('');
  if(!form.name.trim()){
   setProfileError('Full name is required.');
   setSection('all');
   return;
  }
  setProfileBusy(true);
  try{
   const res=await api('/me/profile',{
    method:'PUT',
    body:{
     name:form.name,
     avatarUrl:form.avatarUrl,
     headline:form.headline,
     department:form.department,
     location:form.location,
     timezone:form.timezone,
     phone:form.phone,
     bio:form.bio,
     learningGoals:form.learningGoals,
     skills:form.skills,
     linkedinUrl:form.linkedinUrl,
     portfolioUrl:form.portfolioUrl
    }
   });
   onUpdated?.(res.user);
   setForm(emptyDraft(res.user));
   setProfileStatus('Profile saved across your workspace.');
  }catch(err){
   setProfileError(err.message);
  }finally{
   setProfileBusy(false);
  }
 };

 const changePassword=async e=>{
  e.preventDefault();
  setPwError('');setPwStatus('');
  if(newPassword!==confirmPassword){
   setPwError('New passwords do not match.');
   return;
  }
  setPwBusy(true);
  try{
   const res=await api('/me/password',{method:'PUT',body:{currentPassword,newPassword}});
   setCurrentPassword('');
   setNewPassword('');
   setConfirmPassword('');
   setPwStatus(res.message||'Password updated.');
  }catch(err){
   setPwError(err.message);
  }finally{
   setPwBusy(false);
  }
 };

 return <dialog ref={dialog} className="staff-dialog settings-dialog" onCancel={e=>{e.preventDefault();onClose?.()}} aria-labelledby="account-settings-title">
  <div className="modal-heading">
   <div>
    <h2 id="account-settings-title">Account &amp; personal profile</h2>
    <p className="muted small settings-subtitle">{roleTitle} · {user?.email} · {user?.emailVerified===false?'Pending verification':'Verified email'}</p>
   </div>
   <div className="button-row">
    {onShowBadge&&<button type="button" className="button subtle" onClick={()=>{onClose?.();onShowBadge()}}><IdCard size={16}/>3D workspace pass</button>}
    <button type="button" className="icon-button" aria-label="Close settings" onClick={onClose}><X size={20}/></button>
   </div>
  </div>

  <div className="settings-hero-grid">
   <div className="settings-progress-card">
    <div className="row-between">
     <div>
      <span className="eyebrow">PROFILE STRENGTH</span>
      <strong>{completeness.percent}% complete · {completeness.filled}/{completeness.total} details</strong>
     </div>
     {isDirty&&<span className="badge peach-badge">Unsaved edits</span>}
    </div>
    <div className="settings-meter" role="progressbar" aria-valuenow={completeness.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Profile completion">
     <span style={{width:`${completeness.percent}%`}}/>
    </div>
    <p className="muted small">{completeness.percent===100?'Everything on your pass and directory card is up to date.':roleKey==='trainee'?'Add your role focus, location, and skills so trainers and batch peers can collaborate better.':'Add your coaching focus, contact channel, and location so cohorts know how to reach you.'}</p>
    {user?.profileUpdatedAt&&<small className="muted">Last updated {new Date(user.profileUpdatedAt).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</small>}
   </div>

   <button type="button" className={`settings-live-card ${previewFlipped?'is-back':''}`} onClick={()=>setPreviewFlipped(v=>!v)} aria-label="Toggle live pass preview">
    {!previewFlipped?<>
     <div className="settings-live-top">
      <UserAvatar name={form.name||user?.name} avatarUrl={form.avatarUrl} className="avatar settings-live-avatar"/>
      <div className="settings-live-meta">
       <span className="badge lime-badge">{roleTitle}</span>
       <strong>{form.name||user?.name||'Your name'}</strong>
       <span>{form.headline||`${roleTitle} workspace`}</span>
      </div>
     </div>
     <div className="settings-live-foot">
      <span>{form.department||form.location||'Add department or city'}</span>
      <span className="settings-flip-hint"><RotateCw size={12}/>Live card</span>
     </div>
    </>:<>
     <div className="settings-live-back">
      <small>{roleKey==='trainee'?'LEARNING FOCUS':'BIO & FOCUS'}</small>
      <p>{form.learningGoals||form.bio||'Write a short bio or focus area below to display on your card.'}</p>
      {form.skills.length>0&&<div className="settings-live-chips">{form.skills.slice(0,4).map(s=><span key={s}>{s}</span>)}{form.skills.length>4&&<span>+{form.skills.length-4}</span>}</div>}
      <small>{[form.location,form.timezone].filter(Boolean).join(' · ')||'Click to flip front'}</small>
     </div>
    </>}
   </button>
  </div>

  <div className="filter-tabs settings-section-tabs" role="tablist" aria-label="Profile sections">
   {[['all','All sections'],['identity','Personal info'],['expertise','Skills, bio & links'],['security','Security & password']].map(([id,label])=><button key={id} type="button" role="tab" aria-selected={section===id} className={section===id?'chosen':''} onClick={()=>setSection(id)}>{label}</button>)}
  </div>

  {section!=='security'&&<form className="settings-section" onSubmit={saveProfile}>
   <div hidden={section!=='all'&&section!=='identity'}>
    <h3><UserRound size={17}/>Profile &amp; photo</h3>
    <div className="settings-avatar-row">
     <UserAvatar name={form.name||user?.name} avatarUrl={form.avatarUrl} className="avatar settings-avatar-preview"/>
     <div className="settings-avatar-actions">
      <div className="button-row">
       <label className="button subtle avatar-upload-btn" htmlFor="settings-avatar-file">
        <Camera size={16}/>Upload photo
        <input id="settings-avatar-file" name="avatarFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={pickPhoto}/>
       </label>
       {form.avatarUrl&&<button type="button" className="button subtle" onClick={()=>updateField('avatarUrl','')}><Trash2 size={16}/>Remove</button>}
      </div>
      <small className="muted">Shown on your 3D workspace pass, header, chat, and Q&amp;A. PNG, JPG, WebP or GIF.</small>
     </div>
    </div>

    <div className="form-columns settings-grid-2">
     <label className="portal-field" htmlFor="settings-full-name">
      <span>Full name</span>
      <input id="settings-full-name" name="name" type="text" required maxLength={200} value={form.name} onChange={e=>updateField('name',e.target.value)}/>
     </label>
     <label className="portal-field" htmlFor="settings-headline">
      <span>Role title or headline</span>
      <input id="settings-headline" name="headline" type="text" maxLength={120} placeholder={roleKey==='trainee'?'e.g. Cloud & DevOps Trainee':roleKey==='trainer'?'e.g. Senior Technical Facilitator':'e.g. Platform Operations Lead'} value={form.headline} onChange={e=>updateField('headline',e.target.value)}/>
     </label>
     <label className="portal-field" htmlFor="settings-department">
      <span><Briefcase size={14}/>Department or track</span>
      <input id="settings-department" name="department" type="text" maxLength={120} placeholder={roleKey==='trainee'?'e.g. December Cohort · DevOps':'e.g. Coaching & Curriculum'} value={form.department} onChange={e=>updateField('department',e.target.value)}/>
     </label>
     <label className="portal-field" htmlFor="settings-phone">
      <span><Phone size={14}/>Phone or WhatsApp (optional)</span>
      <input id="settings-phone" name="phone" type="tel" maxLength={32} placeholder="e.g. +91 98765 43210" value={form.phone} onChange={e=>updateField('phone',e.target.value)}/>
     </label>
     <label className="portal-field" htmlFor="settings-location">
      <span><MapPin size={14}/>City or region</span>
      <input id="settings-location" name="location" type="text" maxLength={120} placeholder="e.g. Bengaluru, India" value={form.location} onChange={e=>updateField('location',e.target.value)}/>
     </label>
     <div className="portal-field">
      <label htmlFor="settings-timezone"><span><Globe size={14}/>Timezone</span></label>
      <div className="settings-inline-action">
       <input id="settings-timezone" name="timezone" type="text" maxLength={80} placeholder="e.g. Asia/Kolkata" value={form.timezone} onChange={e=>updateField('timezone',e.target.value)}/>
       <button type="button" className="button subtle" onClick={detectTimezone}><Compass size={15}/>Detect</button>
      </div>
     </div>
    </div>
   </div>

   <div hidden={section!=='all'&&section!=='expertise'} className={section==='all'?'settings-subsection':''}>
    <h3><Sparkles size={17}/>About, skills &amp; links</h3>
    <label className="portal-field" htmlFor="settings-bio">
     <span className="row-between"><span>About you</span><small className="muted">{form.bio.length}/600</small></span>
     <textarea id="settings-bio" name="bio" rows={3} maxLength={600} placeholder="Share your background, current projects, or how peers and mentors can collaborate with you." value={form.bio} onChange={e=>updateField('bio',e.target.value)}/>
    </label>

    <label className="portal-field" htmlFor="settings-goals">
     <span className="row-between"><span>{goalsLabel}</span><small className="muted">{form.learningGoals.length}/400</small></span>
     <textarea id="settings-goals" name="learningGoals" rows={2} maxLength={400} placeholder={roleKey==='trainee'?'What milestones or certifications are you targeting next?':'What cohorts, tracks, or quality outcomes are you focusing on?'} value={form.learningGoals} onChange={e=>updateField('learningGoals',e.target.value)}/>
    </label>

    <div className="portal-field">
     <label htmlFor="settings-skill-input" className="row-between"><span>Skills &amp; tools</span><small className="muted">{form.skills.length}/12 selected</small></label>
     <div className="settings-inline-action">
      <input id="settings-skill-input" name="skillInput" type="text" maxLength={36} placeholder="Add a skill (press Enter or Add)" value={skillInput} onChange={e=>setSkillInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addSkill()}}}/>
      <button type="button" className="button subtle" onClick={()=>addSkill()} disabled={!skillInput.trim()||form.skills.length>=12}><Plus size={15}/>Add</button>
     </div>
     {form.skills.length>0&&<div className="settings-skill-list" aria-label="Selected skills">
      {form.skills.map(tag=><span key={tag} className="settings-skill-chip is-active">{tag}<button type="button" aria-label={`Remove ${tag}`} onClick={()=>toggleSkill(tag)}><X size={13}/></button></span>)}
     </div>}
     <div className="settings-skill-suggestions">
      <small className="muted">Quick toggle:</small>
      {suggestions.map(tag=>{
       const active=form.skills.some(s=>s.toLowerCase()===tag.toLowerCase());
       return <button key={tag} type="button" aria-pressed={active} className={`settings-skill-chip ${active?'is-selected':''}`} onClick={()=>toggleSkill(tag)}>{active?'✓ ':'+ '}{tag}</button>;
      })}
     </div>
    </div>

    <div className="form-columns settings-grid-2">
     <label className="portal-field" htmlFor="settings-linkedin">
      <span><Link2 size={14}/>LinkedIn profile URL</span>
      <input id="settings-linkedin" name="linkedinUrl" type="url" maxLength={300} placeholder="https://www.linkedin.com/in/..." value={form.linkedinUrl} onChange={e=>updateField('linkedinUrl',e.target.value)}/>
     </label>
     <label className="portal-field" htmlFor="settings-portfolio">
      <span><Link2 size={14}/>GitHub or portfolio URL</span>
      <input id="settings-portfolio" name="portfolioUrl" type="url" maxLength={300} placeholder="https://github.com/..." value={form.portfolioUrl} onChange={e=>updateField('portfolioUrl',e.target.value)}/>
     </label>
    </div>
   </div>

   {profileError&&<p className="form-error" role="alert">{profileError}</p>}
   {profileStatus&&<p className="auth-success" role="status"><CheckCircle2 size={16}/><span>{profileStatus}</span></p>}
   <div className="button-row settings-form-footer">
    {isDirty&&<button type="button" className="button subtle" disabled={profileBusy} onClick={()=>{setForm(emptyDraft(user));setProfileError('');setProfileStatus('')}}><RotateCcw size={15}/>Reset changes</button>}
    <button className="button primary form-save" disabled={profileBusy}>{profileBusy?'Saving…':isDirty?'Save profile changes':'Save profile'}</button>
   </div>
  </form>}

  <form hidden={section!=='all'&&section!=='security'} className={`settings-section ${section==='all'?'settings-section-divider':''}`} onSubmit={changePassword}>
   <div className="section-heading">
    <h3>Change password</h3>
    <button type="button" className="text-link" onClick={()=>setShowPasswords(v=>!v)}>{showPasswords?<><EyeOff size={15}/> Hide</>:<><Eye size={15}/> Show</>}</button>
   </div>
   <label className="portal-field" htmlFor="settings-current-password">
    <span>Current password</span>
    <input id="settings-current-password" name="currentPassword" type={showPasswords?'text':'password'} autoComplete="current-password" required maxLength={128} value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)}/>
   </label>
   <label className="portal-field" htmlFor="settings-new-password">
    <span>New password · at least 12 characters</span>
    <input id="settings-new-password" name="newPassword" type={showPasswords?'text':'password'} autoComplete="new-password" required minLength={12} maxLength={128} value={newPassword} onChange={e=>setNewPassword(e.target.value)}/>
   </label>
   <label className="portal-field" htmlFor="settings-confirm-password">
    <span>Confirm new password</span>
    <input id="settings-confirm-password" name="confirmPassword" type={showPasswords?'text':'password'} autoComplete="new-password" required minLength={12} maxLength={128} value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/>
   </label>
   {pwError&&<p className="form-error" role="alert">{pwError}</p>}
   {pwStatus&&<p className="auth-success" role="status"><CheckCircle2 size={16}/><span>{pwStatus}</span></p>}
   <button className="button primary form-save" disabled={pwBusy}><KeyRound size={16}/>{pwBusy?'Updating…':'Update password'}</button>
  </form>
 </dialog>;
}
