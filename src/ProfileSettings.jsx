import React,{useEffect,useRef,useState} from 'react';
import {Camera,CheckCircle2,Eye,EyeOff,KeyRound,Trash2,X} from 'lucide-react';
import {api} from './api';
import UserAvatar from './UserAvatar';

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

export default function ProfileSettings({user,open,onClose,onUpdated}){
 const dialog=useRef(null);
 const [name,setName]=useState(user?.name||'');
 const [avatarUrl,setAvatarUrl]=useState(user?.avatarUrl||'');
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
   setName(user?.name||'');
   setAvatarUrl(user?.avatarUrl||'');
   setProfileStatus('');
   setProfileError('');
   setPwStatus('');
   setPwError('');
   dialog.current?.showModal?.();
  }else if(dialog.current?.open){
   dialog.current.close();
  }
 },[open,user?.id,user?.name,user?.avatarUrl]);

 if(!open)return null;

 const pickPhoto=async e=>{
  const file=e.target.files?.[0];
  e.target.value='';
  if(!file)return;
  setProfileError('');setProfileStatus('');
  try{
   const encoded=await compressAvatar(file);
   setAvatarUrl(encoded);
  }catch(err){
   setProfileError(err.message);
  }
 };

 const saveProfile=async e=>{
  e.preventDefault();
  setProfileError('');setProfileStatus('');setProfileBusy(true);
  try{
   const res=await api('/me/profile',{method:'PUT',body:{name,avatarUrl}});
   onUpdated?.(res.user);
   setProfileStatus('Profile saved.');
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
   <h2 id="account-settings-title">Account &amp; profile settings</h2>
   <button type="button" className="icon-button" aria-label="Close settings" onClick={onClose}><X size={20}/></button>
  </div>

  <form className="settings-section" onSubmit={saveProfile}>
   <h3>Profile &amp; photo</h3>
   <div className="settings-avatar-row">
    <UserAvatar name={name||user?.name} avatarUrl={avatarUrl} className="avatar settings-avatar-preview"/>
    <div className="settings-avatar-actions">
     <div className="button-row">
      <label className="button subtle avatar-upload-btn" htmlFor="settings-avatar-file">
       <Camera size={16}/>Upload photo
       <input id="settings-avatar-file" name="avatarFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={pickPhoto}/>
      </label>
      {avatarUrl&&<button type="button" className="button subtle" onClick={()=>{setAvatarUrl('');setProfileStatus('')}}><Trash2 size={16}/>Remove</button>}
     </div>
     <small className="muted">Shown on your 3D lanyard pass, header, chat, and Q&amp;A. PNG, JPG, WebP or GIF.</small>
    </div>
   </div>
   <label className="portal-field" htmlFor="settings-full-name">
    <span>Full name</span>
    <input id="settings-full-name" name="name" type="text" required maxLength={200} value={name} onChange={e=>setName(e.target.value)}/>
   </label>
   <p className="muted small">Email: <strong>{user?.email}</strong> · {user?.emailVerified===false?'Pending verification':'Verified'}</p>
   {profileError&&<p className="form-error" role="alert">{profileError}</p>}
   {profileStatus&&<p className="auth-success" role="status"><CheckCircle2 size={16}/><span>{profileStatus}</span></p>}
   <button className="button primary form-save" disabled={profileBusy}>{profileBusy?'Saving…':'Save profile'}</button>
  </form>

  <form className="settings-section settings-section-divider" onSubmit={changePassword}>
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
