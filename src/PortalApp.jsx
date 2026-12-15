import {TapMark} from './TrainingPreview';
import './training-landing.css';
import React,{useEffect,useRef,useState,lazy,Suspense} from 'react';
import {BookOpen,ShieldCheck,GraduationCap,Users,Eye,EyeOff,LogIn,UserPlus,AlertCircle,CheckCircle2,Mail,KeyRound} from 'lucide-react';
import {api,setCsrf} from './api';
import {flushVideoBeforeLogout,isLoggingOut,setLoggingOut} from './videoSync';
import {Assistant} from './Discovery';
import './study.css';
import LandingPage from './LandingPage';
import WelcomeBadge from './WelcomeBadge';
import {routeForPath} from './routes';
import AppearanceControl from './AppearanceControl';
import {startRealtime,stopRealtime,useRealtime} from './realtime';
const TraineePortal=lazy(()=>import('./TraineePortal'));
const StaffPortal=lazy(()=>import('./StaffPortal'));
import './theme.css';
import './refined.css';
import './portal.css';
import './theme-aliases.css';
import './appearance.css';
import './interactive.css';
import './academy.css';
import './messages.css';
import './axtroid.css';

export function App(){
 const [practical,setPractical]=useState(false);
 const [route,setRoute]=useState(()=>routeForPath(typeof window==='undefined'?'/':window.location.pathname));
 const navigate=(path,replace=false)=>{window.history[replace?'replaceState':'pushState']({},'',path);setRoute(routeForPath(path));window.scrollTo(0,0)};
 useEffect(()=>{const changed=()=>setRoute(routeForPath(window.location.pathname));window.addEventListener('popstate',changed);return()=>window.removeEventListener('popstate',changed)},[]);
 const [user,setUser]=useState(null),[checking,setChecking]=useState(true),[connection,setConnection]=useState(''),[demo,setDemo]=useState(false),[badge,setBadge]=useState({show:false,justRegistered:false});
 const restore=async()=>{setChecking(true);setConnection('');try{const data=await api('/auth/me');setCsrf(data.csrf);setUser(data.user)}catch(error){if(error.message!=='Please sign in to continue.')setConnection(error.message)}finally{setChecking(false)}};
 useEffect(()=>{void restore();const expire=()=>{if(isLoggingOut())return;stopRealtime();setUser(null);setBadge({show:false,justRegistered:false});setCsrf('');navigate('/login',true)};window.addEventListener('session-expired',expire);return()=>window.removeEventListener('session-expired',expire)},[]);
 useEffect(()=>{if(route!=='landing')api('/public-config').then(config=>setDemo(config.demoMode)).catch(()=>{})},[route]);
 useEffect(()=>{if(user){setLoggingOut(false);startRealtime()}else stopRealtime()},[user?.id]);
 useEffect(()=>()=>stopRealtime(),[]);
 useRealtime('session.revoked',()=>{if(isLoggingOut())return;stopRealtime();setUser(null);setBadge({show:false,justRegistered:false});setCsrf('');navigate('/login',true)});
 const logoutInFlight=useRef(null);
 const logout=async()=>{
  if(logoutInFlight.current)return logoutInFlight.current;
  const run=(async()=>{
   setLoggingOut(true);
   stopRealtime();
   try{
    await flushVideoBeforeLogout(2500);
    await api('/auth/logout',{method:'POST'});
   }finally{
    setCsrf('');setBadge({show:false,justRegistered:false});setUser(null);navigate('/');
    setTimeout(()=>setLoggingOut(false),500);
    logoutInFlight.current=null;
   }
  })();
  logoutInFlight.current=run;
  return run;
 };
 useEffect(()=>{if(!checking&&route==='app'&&!user)navigate('/login',true);if(!checking&&['login','register','forgot'].includes(route)&&user)navigate('/app',true)},[checking,route,user]);
 if(route==='landing')return <><LandingPage user={user} onEnter={mode=>{setPractical(mode==='practical');navigate(user?'/app':mode==='register'?'/register':'/login')}}/><Assistant key={user?.id||'guest'} user={user}/></>;
 if(checking)return <div className="boot-screen"><BookOpen size={35}/><p>Opening your workspace…</p></div>;
 if(route==='verify')return <VerifyEmailScreen user={user} onHome={()=>navigate('/')} onVerified={()=>setUser(u=>u?{...u,emailVerified:true}:u)} onContinue={()=>navigate(user?'/app':'/login',true)}/>;
 if(route==='reset')return <ResetPasswordScreen onHome={()=>navigate('/')} onDone={()=>{stopRealtime();setUser(null);setBadge({show:false,justRegistered:false});setCsrf('')}} onLogin={()=>navigate('/login',true)} onForgot={()=>navigate('/forgot-password')}/>;
 if(route==='invite')return <AcceptInviteScreen currentUser={user} onHome={()=>navigate('/')} onLogin={()=>navigate('/login')} onAccepted={data=>{setCsrf(data.csrf);setUser(data.user);setBadge({show:true,justRegistered:true});navigate('/app',true)}}/>;
 if(!user)return <Login mode={['register','forgot'].includes(route)?route:'login'} onModeChange={next=>navigate(next==='register'?'/register':next==='forgot'?'/forgot-password':'/login')} connection={connection} demo={demo} retry={restore} onHome={()=>navigate('/')} onLogin={data=>{setCsrf(data.csrf);setUser(data.user);setBadge({show:true,justRegistered:Boolean(data.justRegistered)});navigate('/app',true)}}/>;
 if(badge.show)return <WelcomeBadge key={`${user.id}:${badge.justRegistered}`} user={user} justRegistered={badge.justRegistered} onContinue={()=>setBadge({show:false,justRegistered:false})}/>;
 return <Suspense fallback={<div className="boot-screen"><BookOpen size={35}/><p>Opening your workspace…</p></div>}>{user.role==='trainee'?<TraineePortal practical={practical} user={user} onLogout={logout} onShowBadge={()=>setBadge({show:true,justRegistered:false})} onUserUpdated={next=>setUser(next)}/>:<StaffPortal practical={practical} user={user} onLogout={logout} onShowBadge={()=>setBadge({show:true,justRegistered:false})} onUserUpdated={next=>setUser(next)}/>}<Assistant key={user.id} user={user}/></Suspense>;

}
const readQueryToken=()=>typeof window==='undefined'?'':new URLSearchParams(window.location.search).get('token')||'';

function AuthShell({onHome,eyebrow,headline,accentHeadline,lead,children}){
 return <main className="login-screen"><div className="login-appearance"><AppearanceControl/></div><button className="login-home-link" onClick={onHome}>Back to TAP</button><section className="login-story"><div className="login-brand"><TapMark/><span>TAP<span>.</span></span></div><span className="eyebrow">{eyebrow||'A CLEARER PATH TO PROGRESS'}</span><h1>{headline||'Your learning.'}<br/><span>{accentHeadline||'Moving forward.'}</span></h1><p>{lead||'Continue your courses, put your skills into practice and turn trainer feedback into progress.'}</p><div className="login-proof"><div><GraduationCap size={20}/><span>Learn at your pace</span></div><div><Users size={20}/><span>Grow with your cohort</span></div><div><ShieldCheck size={20}/><span>Your own secure workspace</span></div></div></section>{children}<footer className="login-footer">TAP · Training & progress, connected.</footer></main>;
}

export function Login({onLogin,connection,retry,demo,onHome,mode='login',onModeChange}){
 const [authMode,setAuthMode]=useState(mode),[name,setName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[show,setShow]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[needsVerify,setNeedsVerify]=useState(false);
 useEffect(()=>{setAuthMode(mode)},[mode]);
 const register=authMode==='register',forgot=authMode==='forgot';
 const switchMode=next=>{setAuthMode(next);setError('');setNotice('');setNeedsVerify(false);setShow(false);onModeChange?.(next)};
 const resendVerification=async()=>{
  if(!email){setError('Enter your email address first.');return}
  setBusy(true);setError('');
  try{
   const res=await api('/auth/verification/resend',{method:'POST',body:{email}});
   setNotice(res.message||'Verification link sent.');
  }catch(e){setError(e.message)}finally{setBusy(false)}
 };
 const submit=async event=>{
  event.preventDefault();setError('');setNotice('');setNeedsVerify(false);
  if(register&&password!==confirm){setError('Passwords do not match.');return}
  setBusy(true);
  try{
   if(forgot){
    const res=await api('/auth/forgot-password',{method:'POST',body:{email}});
    setNotice(res.message||'If an account exists for that email address, reset instructions have been sent.');
    return;
   }
   const body=register?{name,email,password}:{email,password};
   const data=await api(register?'/auth/register':'/auth/login',{method:'POST',body});
   if(data.verificationRequired){
    setNeedsVerify(true);
    setNotice(`Account created for ${data.user?.email||email}. Confirm your email address before signing in.`);
    return;
   }
   onLogin({...data,justRegistered:register});
  }catch(e){
   setError(e.message);
   if(String(e.message||'').includes('Verify your email'))setNeedsVerify(true);
  }finally{setBusy(false)}
 };
 return <AuthShell onHome={onHome}><section className="login-card surface"><div className="auth-switch" role="tablist" aria-label="Account access"><button type="button" role="tab" aria-selected={!register&&!forgot} onClick={()=>switchMode('login')}>Sign in</button><button type="button" role="tab" aria-selected={register} onClick={()=>switchMode('register')}>Register</button></div><span className="eyebrow">{forgot?'PASSWORD RECOVERY':register?'TRAINEE REGISTRATION':'WELCOME BACK'}</span><h2>{forgot?'Reset your password.':register?'Create your trainee account.':'Your next chapter awaits.'}</h2><p>{forgot?'Enter your account email and we will send you an expiring password reset link.':register?'Register as a trainee to explore upcoming batches and track your progress.':'Sign in to your training workspace.'}</p>{connection&&<div className="form-error" role="alert"><AlertCircle size={18}/><span>The server is unavailable. {connection} <button type="button" onClick={retry}>Retry connection</button></span></div>}{notice&&<div className="auth-success" role="status"><CheckCircle2 size={18}/><span>{notice}</span></div>}<form onSubmit={submit}>{register&&<><label className="field-label" htmlFor="register-name">Full name</label><input id="register-name" name="name" type="text" autoComplete="name" required maxLength={200} value={name} onChange={e=>setName(e.target.value)} placeholder="Your full name"/></>}<label className="field-label" htmlFor="login-email">Email address</label><input id="login-email" name="email" type="email" autoComplete={register?'email':'username'} required maxLength={200} value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@company.com"/>{!forgot&&<><label className="field-label" htmlFor="login-password">Password</label><div className="password-field"><input id="login-password" name="password" type={show?'text':'password'} autoComplete={register?'new-password':'current-password'} required minLength={register?12:1} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" className="icon-button" aria-label={show?'Hide password':'Show password'} onClick={()=>setShow(!show)}>{show?<EyeOff size={19}/>:<Eye size={19}/>}</button></div></>}{!register&&!forgot&&<div className="auth-forgot-row"><button type="button" className="text-link" onClick={()=>switchMode('forgot')}>Forgot password?</button></div>}{register&&<><small className="auth-hint">Use at least 12 characters. We will email a verification link to confirm your address.</small><label className="field-label" htmlFor="register-confirm">Confirm password</label><div className="password-field"><input id="register-confirm" name="confirmPassword" type={show?'text':'password'} autoComplete="new-password" required minLength={12} maxLength={128} value={confirm} onChange={e=>setConfirm(e.target.value)}/></div></>}{error&&<p className="form-error" role="alert">{error}</p>}{needsVerify&&<button type="button" className="button subtle login-submit" disabled={busy} onClick={resendVerification}><Mail size={16}/>Resend verification email</button>}<button className="button primary login-submit" disabled={busy||Boolean(connection)}>{forgot?(busy?'Sending link…':'Send reset link'):register?(busy?'Creating account…':'Create trainee account'):(busy?'Signing in…':'Sign in')}{forgot?<Mail size={17}/>:register?<UserPlus size={17}/>:<LogIn size={17}/>}</button></form><p className="auth-alternate">{forgot?'Remembered your password?':register?'Already have an account?':'New trainee?'} <button type="button" className="text-link" onClick={()=>switchMode(forgot?'login':register?'login':'register')}>{forgot?'Back to sign in':register?'Sign in instead':'Register an account'}</button></p><div className="login-note"><ShieldCheck size={17}/><span>{forgot?'Reset links expire after 1 hour and sign out existing sessions for security.':register?'Self-registration creates a trainee account. Staff accounts are invited by an administrator.':'Your account determines your role and workspace.'}</span></div>{!register&&!forgot&&demo&&<details className="demo-logins"><summary>Using the seeded demonstration database?</summary><p>Demo records are fictional. Select a role to auto-fill credentials (password: <code>Learnspace@2026</code>):</p><div>{[['Admin','admin'],['Trainer','trainer'],['Trainee','trainee']].map(([label,account])=><button type="button" key={account} title={`${account}@learnspace.local`} onClick={()=>{setEmail(`${account}@learnspace.local`);setPassword('Learnspace@2026');setError('');setNotice('');setNeedsVerify(false)}}>{label}</button>)}</div></details>}</section></AuthShell>;
}

export function VerifyEmailScreen({user,onHome,onVerified,onContinue}){
 const [token]=useState(readQueryToken);
 const [status,setStatus]=useState(()=>token?'verifying':'error');
 const [message,setMessage]=useState(()=>token?'Confirming your email address…':'Missing verification token. Open the link from your verification email or request a new one.');
 const [email,setEmail]=useState(user?.email||''),[busy,setBusy]=useState(false),[resent,setResent]=useState('');
 const ran=useRef('');
 useEffect(()=>{
  if(!token||ran.current===token)return;
  ran.current=token;
  api('/auth/verify-email',{method:'POST',body:{token}})
   .then(res=>{setStatus('done');setMessage(`Confirmed ${res.email}. Your email address is now verified.`);onVerified?.()})
   .catch(e=>{setStatus('error');setMessage(e.message)});
 },[token,onVerified]);
 const resend=async e=>{
  e.preventDefault();setBusy(true);setResent('');
  try{
   const res=await api('/auth/verification/resend',{method:'POST',body:user?{}:{email}});
   setResent(res.message||'Verification link sent.');
  }catch(err){setResent(err.message)}finally{setBusy(false)}
 };
 return <AuthShell onHome={onHome} eyebrow="EMAIL VERIFICATION" headline="Verify your email." accentHeadline="Confirm access." lead="Confirming your inbox protects account recovery and keeps notifications tied to your real email."><section className="login-card surface"><span className="eyebrow">EMAIL VERIFICATION</span><h2>{status==='done'?'Email verified.':status==='verifying'?'Verifying email…':'Verification issue.'}</h2><div className={status==='error'?'form-error':'auth-success'} role="status">{status==='error'?<AlertCircle size={18}/>:<CheckCircle2 size={18}/>}<span>{message}</span></div>{status==='done'?<button className="button primary login-submit" onClick={onContinue}>{user?'Continue to workspace':'Sign in to TAP'}</button>:<form onSubmit={resend}>{!user&&<><label className="field-label" htmlFor="verify-resend-email">Account email address</label><input id="verify-resend-email" name="email" type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@company.com"/></>}{resent&&<p className="auth-hint">{resent}</p>}<button className="button primary login-submit" disabled={busy}>{busy?'Sending…':'Resend verification email'}<Mail size={17}/></button><p className="auth-alternate"><button type="button" className="text-link" onClick={onContinue}>{user?'Return to workspace':'Back to sign in'}</button></p></form>}</section></AuthShell>;
}

export function ResetPasswordScreen({onHome,onDone,onLogin,onForgot}){
 const [token]=useState(readQueryToken);
 const [validating,setValidating]=useState(Boolean(token)),[valid,setValid]=useState(false),[error,setError]=useState(()=>token?'':'Missing reset token. Request a new password reset link.');
 const [password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[show,setShow]=useState(false),[busy,setBusy]=useState(false),[completed,setCompleted]=useState(false);
 useEffect(()=>{
  if(!token)return;
  api(`/auth/reset-password/validate?token=${encodeURIComponent(token)}`)
   .then(()=>{setValid(true);setError('')})
   .catch(e=>{setValid(false);setError(e.message)})
   .finally(()=>setValidating(false));
 },[token]);
 const submit=async e=>{
  e.preventDefault();setError('');
  if(password!==confirm){setError('Passwords do not match.');return}
  setBusy(true);
  try{
   await api('/auth/reset-password',{method:'POST',body:{token,password}});
   setCompleted(true);
   onDone?.();
  }catch(err){setError(err.message)}finally{setBusy(false)}
 };
 return <AuthShell onHome={onHome} eyebrow="ACCOUNT RECOVERY" headline="Choose a strong" accentHeadline="new password." lead="Resetting your password automatically signs out older sessions across your devices."><section className="login-card surface"><span className="eyebrow">PASSWORD RESET</span><h2>{completed?'Password updated.':validating?'Checking reset link…':valid?'Set a new password.':'Link unavailable.'}</h2>{error&&<p className="form-error" role="alert">{error}</p>}{completed?<><div className="auth-success" role="status"><CheckCircle2 size={18}/><span>Your password has been changed cleanly.</span></div><button className="button primary login-submit" onClick={onLogin}>Sign in with new password<LogIn size={17}/></button></>:valid?<form onSubmit={submit}><label className="field-label" htmlFor="reset-password">New password</label><div className="password-field"><input id="reset-password" name="password" type={show?'text':'password'} autoComplete="new-password" required minLength={12} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" className="icon-button" aria-label={show?'Hide password':'Show password'} onClick={()=>setShow(!show)}>{show?<EyeOff size={19}/>:<Eye size={19}/>}</button></div><small className="auth-hint">Use at least 12 characters.</small><label className="field-label" htmlFor="reset-confirm">Confirm new password</label><div className="password-field"><input id="reset-confirm" name="confirmPassword" type={show?'text':'password'} autoComplete="new-password" required minLength={12} maxLength={128} value={confirm} onChange={e=>setConfirm(e.target.value)}/></div><button className="button primary login-submit" disabled={busy}>{busy?'Updating…':'Update password'}<KeyRound size={17}/></button></form>:!validating&&<button className="button primary login-submit" onClick={onForgot}>Request a new reset link<Mail size={17}/></button>}</section></AuthShell>;
}

export function AcceptInviteScreen({currentUser,onHome,onLogin,onAccepted}){
 const [token]=useState(readQueryToken);
 const [invite,setInvite]=useState(null),[loading,setLoading]=useState(Boolean(token)),[error,setError]=useState(()=>token?'':'Missing invitation token. Open the link from your invitation email.');
 const [name,setName]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[show,setShow]=useState(false),[busy,setBusy]=useState(false);
 useEffect(()=>{
  if(!token)return;
  api(`/invitations/preview?token=${encodeURIComponent(token)}`)
   .then(res=>{setInvite(res);setName(res.name||'');setError('')})
   .catch(e=>setError(e.message))
   .finally(()=>setLoading(false));
 },[token]);
 const submit=async e=>{
  e.preventDefault();setError('');
  if(password!==confirm){setError('Passwords do not match.');return}
  setBusy(true);
  try{
   const data=await api('/invitations/accept',{method:'POST',body:{token,name,password}});
   onAccepted?.(data);
  }catch(err){setError(err.message)}finally{setBusy(false)}
 };
 return <AuthShell onHome={onHome} eyebrow="WORKSPACE INVITATION" headline="Join your cohort." accentHeadline="Start right away." lead="Your account, role, and cohort enrollment are pre-configured through your invitation."><section className="login-card surface"><span className="eyebrow">INVITATION</span><h2>{loading?'Checking invitation…':invite?'Accept your invitation.':'Invitation unavailable.'}</h2>{error&&<p className="form-error" role="alert">{error}</p>}{invite&&<><div className="invite-summary"><span className="badge neutral-badge">{invite.role}</span>{invite.batchName&&<span className="badge lime-badge">{invite.batchName}</span>}</div><p>Invited as <strong>{invite.email}</strong>{invite.batchName?` · Cohort: ${invite.batchName}`:''}.</p>{currentUser&&<p className="auth-hint">Currently signed in as {currentUser.email}. Accepting this invite switches to {invite.email}.</p>}<form onSubmit={submit}><label className="field-label" htmlFor="invite-name">Full name</label><input id="invite-name" name="name" type="text" autoComplete="name" required maxLength={200} value={name} onChange={e=>setName(e.target.value)} placeholder="Your full name"/><label className="field-label" htmlFor="invite-password">Create password</label><div className="password-field"><input id="invite-password" name="password" type={show?'text':'password'} autoComplete="new-password" required minLength={12} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" className="icon-button" aria-label={show?'Hide password':'Show password'} onClick={()=>setShow(!show)}>{show?<EyeOff size={19}/>:<Eye size={19}/>}</button></div><small className="auth-hint">Use at least 12 characters.</small><label className="field-label" htmlFor="invite-confirm">Confirm password</label><div className="password-field"><input id="invite-confirm" name="confirmPassword" type={show?'text':'password'} autoComplete="new-password" required minLength={12} maxLength={128} value={confirm} onChange={e=>setConfirm(e.target.value)}/></div><button className="button primary login-submit" disabled={busy}>{busy?'Creating account…':'Activate account'}<UserPlus size={17}/></button></form></>}{!loading&&!invite&&<button className="button subtle login-submit" onClick={onLogin}>Go to sign in</button>}</section></AuthShell>;
}

