import {TapMark} from './TrainingPreview';
import './training-landing.css';
import React,{useEffect,useState,lazy,Suspense} from 'react';
import {BookOpen,ShieldCheck,GraduationCap,Users,Eye,EyeOff,LogIn,AlertCircle} from 'lucide-react';
import {api,setCsrf} from './api';
import {Assistant} from './Discovery';
import './study.css';
import LandingPage from './LandingPage';
import {routeForPath} from './routes';
import AppearanceControl from './AppearanceControl';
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
 const [user,setUser]=useState(null),[checking,setChecking]=useState(true),[connection,setConnection]=useState(''),[demo,setDemo]=useState(false);
 const restore=async()=>{setChecking(true);setConnection('');try{const data=await api('/auth/me');setCsrf(data.csrf);setUser(data.user)}catch(error){if(error.message!=='Please sign in to continue.')setConnection(error.message)}finally{setChecking(false)}};
 useEffect(()=>{void restore();api('/public-config').then(config=>setDemo(config.demoMode)).catch(()=>{});const expire=()=>{setUser(null);setCsrf('');navigate('/login',true)};window.addEventListener('session-expired',expire);return()=>window.removeEventListener('session-expired',expire)},[]);
 const logout=async()=>{await api('/auth/logout',{method:'POST'});setCsrf('');setUser(null);navigate('/')};
 useEffect(()=>{if(!checking&&route==='app'&&!user)navigate('/login',true);if(!checking&&route==='login'&&user)navigate('/app',true)},[checking,route,user]);
 if(route==='landing')return <><LandingPage user={user} onEnter={mode=>{setPractical(mode==='practical');navigate(user?'/app':'/login')}}/><Assistant key={user?.id||'guest'} user={user}/></>;
 if(checking)return <div className="boot-screen"><BookOpen size={35}/><p>Opening your workspace…</p></div>;
 if(!user)return <Login connection={connection} demo={demo} retry={restore} onHome={()=>navigate('/')} onLogin={data=>{setCsrf(data.csrf);setUser(data.user);navigate('/app',true)}}/>;
 return <Suspense fallback={<div className="boot-screen"><BookOpen size={35}/><p>Opening your workspace…</p></div>}>{user.role==='trainee'?<TraineePortal practical={practical} user={user} onLogout={logout}/>:<StaffPortal practical={practical} user={user} onLogout={logout}/>}<Assistant key={user.id} user={user}/></Suspense>;

}
function Login({onLogin,connection,retry,demo,onHome}){
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[show,setShow]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const submit=async event=>{event.preventDefault();setBusy(true);setError('');try{onLogin(await api('/auth/login',{method:'POST',body:{email,password}}))}catch(e){setError(e.message)}finally{setBusy(false)}};
 return <main className="login-screen"><div className="login-appearance"><AppearanceControl/></div><button className="login-home-link" onClick={onHome}>Back to TAP</button><section className="login-story"><div className="login-brand"><TapMark/><span>TAP<span>.</span></span></div><span className="eyebrow">A CLEARER PATH TO PROGRESS</span><h1>Your learning.<br/><span>Moving forward.</span></h1><p>Continue your courses, put your skills into practice and turn trainer feedback into progress.</p><div className="login-proof"><div><GraduationCap size={20}/><span>Learn at your pace</span></div><div><Users size={20}/><span>Grow with your cohort</span></div><div><ShieldCheck size={20}/><span>Your own secure workspace</span></div></div></section><section className="login-card surface"><span className="eyebrow">WELCOME BACK</span><h2>Your next chapter awaits.</h2><p>Sign in to your training workspace.</p>{connection&&<div className="form-error" role="alert"><AlertCircle size={18}/><span>The server is unavailable. {connection} <button type="button" onClick={retry}>Retry connection</button></span></div>}<form onSubmit={submit}><label className="field-label" htmlFor="login-email">Email address</label><input id="login-email" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@company.com"/><label className="field-label" htmlFor="login-password">Password</label><div className="password-field"><input id="login-password" type={show?'text':'password'} autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" className="icon-button" aria-label={show?'Hide password':'Show password'} onClick={()=>setShow(!show)}>{show?<EyeOff size={19}/>:<Eye size={19}/>}</button></div>{error&&<p className="form-error" role="alert">{error}</p>}<button className="button primary login-submit" disabled={busy||Boolean(connection)}>{busy?'Signing in…':'Sign in'}<LogIn size={17}/></button></form><div className="login-note"><ShieldCheck size={17}/><span>Your account determines your role and workspace.</span></div>{demo&&<details className="demo-logins"><summary>Using the seeded demonstration database?</summary><p>Demo records are fictional. Select an account to fill the form.</p><div>{[['Admin','admin'],['Trainer','trainer'],['Trainee','trainee']].map(([label,account])=><button type="button" key={account} onClick={()=>{setEmail(`${account}@learnspace.local`);setPassword('Learnspace@2026');setError('')}}>{label}</button>)}</div></details>}</section><footer className="login-footer">TAP · Training & progress, connected.</footer></main>;
}
