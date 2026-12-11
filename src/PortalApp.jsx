import {TapMark} from './TrainingPreview';
import './training-landing.css';
import React,{useEffect,useState,lazy,Suspense} from 'react';
import {BookOpen,ShieldCheck,GraduationCap,Users,Eye,EyeOff,LogIn,UserPlus,AlertCircle} from 'lucide-react';
import {api,setCsrf} from './api';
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
 useEffect(()=>{void restore();api('/public-config').then(config=>setDemo(config.demoMode)).catch(()=>{});const expire=()=>{stopRealtime();setUser(null);setBadge({show:false,justRegistered:false});setCsrf('');navigate('/login',true)};window.addEventListener('session-expired',expire);return()=>window.removeEventListener('session-expired',expire)},[]);
 useEffect(()=>{if(user)startRealtime();else stopRealtime()},[user?.id]);
 useEffect(()=>()=>stopRealtime(),[]);
 useRealtime('session.revoked',()=>{stopRealtime();setUser(null);setBadge({show:false,justRegistered:false});setCsrf('');navigate('/login',true)});
 const logout=async()=>{await api('/auth/logout',{method:'POST'});stopRealtime();setCsrf('');setBadge({show:false,justRegistered:false});setUser(null);navigate('/')};
 useEffect(()=>{if(!checking&&route==='app'&&!user)navigate('/login',true);if(!checking&&(route==='login'||route==='register')&&user)navigate('/app',true)},[checking,route,user]);
 if(route==='landing')return <><LandingPage user={user} onEnter={mode=>{setPractical(mode==='practical');navigate(user?'/app':mode==='register'?'/register':'/login')}}/><Assistant key={user?.id||'guest'} user={user}/></>;
 if(checking)return <div className="boot-screen"><BookOpen size={35}/><p>Opening your workspace…</p></div>;
 if(!user)return <Login mode={route==='register'?'register':'login'} onModeChange={next=>navigate(next==='register'?'/register':'/login')} connection={connection} demo={demo} retry={restore} onHome={()=>navigate('/')} onLogin={data=>{setCsrf(data.csrf);setUser(data.user);setBadge({show:true,justRegistered:Boolean(data.justRegistered)});navigate('/app',true)}}/>;
 if(badge.show)return <WelcomeBadge key={`${user.id}:${badge.justRegistered}`} user={user} justRegistered={badge.justRegistered} onContinue={()=>setBadge({show:false,justRegistered:false})}/>;
 return <Suspense fallback={<div className="boot-screen"><BookOpen size={35}/><p>Opening your workspace…</p></div>}>{user.role==='trainee'?<TraineePortal practical={practical} user={user} onLogout={logout} onShowBadge={()=>setBadge({show:true,justRegistered:false})}/>:<StaffPortal practical={practical} user={user} onLogout={logout} onShowBadge={()=>setBadge({show:true,justRegistered:false})}/>}<Assistant key={user.id} user={user}/></Suspense>;

}
export function Login({onLogin,connection,retry,demo,onHome,mode='login',onModeChange}){
 const [authMode,setAuthMode]=useState(mode),[name,setName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[show,setShow]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{setAuthMode(mode)},[mode]);
 const register=authMode==='register';
 const switchMode=next=>{setAuthMode(next);setError('');setShow(false);onModeChange?.(next)};
 const submit=async event=>{
  event.preventDefault();setError('');
  if(register&&password!==confirm){setError('Passwords do not match.');return}
  setBusy(true);
  try{
   const body=register?{name,email,password}:{email,password};
   const data=await api(register?'/auth/register':'/auth/login',{method:'POST',body});
   onLogin({...data,justRegistered:register});
  }catch(e){setError(e.message)}finally{setBusy(false)}
 };
 return <main className="login-screen"><div className="login-appearance"><AppearanceControl/></div><button className="login-home-link" onClick={onHome}>Back to TAP</button><section className="login-story"><div className="login-brand"><TapMark/><span>TAP<span>.</span></span></div><span className="eyebrow">A CLEARER PATH TO PROGRESS</span><h1>Your learning.<br/><span>Moving forward.</span></h1><p>Continue your courses, put your skills into practice and turn trainer feedback into progress.</p><div className="login-proof"><div><GraduationCap size={20}/><span>Learn at your pace</span></div><div><Users size={20}/><span>Grow with your cohort</span></div><div><ShieldCheck size={20}/><span>Your own secure workspace</span></div></div></section><section className="login-card surface"><div className="auth-switch" role="tablist" aria-label="Account access"><button type="button" role="tab" aria-selected={!register} onClick={()=>switchMode('login')}>Sign in</button><button type="button" role="tab" aria-selected={register} onClick={()=>switchMode('register')}>Register</button></div><span className="eyebrow">{register?'TRAINEE REGISTRATION':'WELCOME BACK'}</span><h2>{register?'Create your trainee account.':'Your next chapter awaits.'}</h2><p>{register?'Register as a trainee to explore upcoming batches and track your progress.':'Sign in to your training workspace.'}</p>{connection&&<div className="form-error" role="alert"><AlertCircle size={18}/><span>The server is unavailable. {connection} <button type="button" onClick={retry}>Retry connection</button></span></div>}<form onSubmit={submit}>{register&&<><label className="field-label" htmlFor="register-name">Full name</label><input id="register-name" type="text" autoComplete="name" required maxLength={200} value={name} onChange={e=>setName(e.target.value)} placeholder="Your full name"/></>}<label className="field-label" htmlFor="login-email">Email address</label><input id="login-email" type="email" autoComplete={register?'email':'username'} required maxLength={200} value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@company.com"/><label className="field-label" htmlFor="login-password">Password</label><div className="password-field"><input id="login-password" type={show?'text':'password'} autoComplete={register?'new-password':'current-password'} required minLength={register?12:1} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" className="icon-button" aria-label={show?'Hide password':'Show password'} onClick={()=>setShow(!show)}>{show?<EyeOff size={19}/>:<Eye size={19}/>}</button></div>{register&&<><small className="auth-hint">Use at least 12 characters.</small><label className="field-label" htmlFor="register-confirm">Confirm password</label><div className="password-field"><input id="register-confirm" type={show?'text':'password'} autoComplete="new-password" required minLength={12} maxLength={128} value={confirm} onChange={e=>setConfirm(e.target.value)}/></div></>}{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary login-submit" disabled={busy||Boolean(connection)}>{register?(busy?'Creating account…':'Create trainee account'):(busy?'Signing in…':'Sign in')}{register?<UserPlus size={17}/>:<LogIn size={17}/>}</button></form><p className="auth-alternate">{register?'Already have an account?':'New trainee?'} <button type="button" className="text-link" onClick={()=>switchMode(register?'login':'register')}>{register?'Sign in instead':'Register an account'}</button></p><div className="login-note"><ShieldCheck size={17}/><span>{register?'Self-registration creates a trainee account. Staff accounts are created by an administrator.':'Your account determines your role and workspace.'}</span></div>{!register&&demo&&<details className="demo-logins"><summary>Using the seeded demonstration database?</summary><p>Demo records are fictional. Select an account to fill the form.</p><div>{[['Admin','admin'],['Trainer','trainer'],['Trainee','trainee']].map(([label,account])=><button type="button" key={account} onClick={()=>{setEmail(`${account}@learnspace.local`);setPassword('Learnspace@2026');setError('')}}>{label}</button>)}</div></details>}</section><footer className="login-footer">TAP · Training & progress, connected.</footer></main>;
}

