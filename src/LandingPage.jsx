import React,{useEffect,useRef,useState} from 'react';
import {motion,useReducedMotion} from 'motion/react';
import {Discovery} from './Discovery';
import AppearanceControl from './AppearanceControl';
import {Certificate} from './PublicTools';

import {BookOpen,Menu,X,Play,Check,ChevronRight,Plus,Minus,CalendarDays,ClipboardCheck,Users,ShieldCheck,ArrowUpRight} from 'lucide-react';
import './landing.css';
import TrainingPreview, {TapMark} from './TrainingPreview';
import './training-landing.css';
import FolioHero from './FolioHero';
import FolioJourney from './FolioJourney';
import './folio-landing.css';
import './folio-motion.css';

const roles={
 trainee:{label:'Trainee',title:'Your next chapter, already in reach.',text:'Pick up a lesson, put it into practice, and see how far you have come.',points:['A clear course and module path','Assessments, assignments and feedback','Personal progress, sessions and learning plans']},
 trainer:{label:'Trainer',title:'Less chasing. More teaching.',text:'Bring your courses, cohorts and feedback into a workspace that helps you see who needs a little support.',points:['Create courses and question-based assessments','Schedule sessions and record attendance','Review work and follow up with learning plans']},
 admin:{label:'Admin',title:'Keep the whole programme connected.',text:'Give the right people access to the right training, with a clear view across your organisation.',points:['Manage accounts, trainers and batches','Assign courses and enroll trainees','Review programme reports and activity history']}
};
const featureItems=[
 {title:'A place for every lesson.',text:'Organise video lessons into modules, add practical activities, and give each batch a clear learning path.',kind:'curriculum'},
 {title:'Progress you can actually read.',text:'Bring scores, errors, completion and attempt time together. Filter by course, batch and date before exporting a report.',kind:'analytics'},
 {title:'Keep the human part connected.',text:'Schedule live sessions, record attendance, and share the next important update with the right batch.',kind:'sessions'},
 {title:'Make feedback lead somewhere.',text:'Give trainees a focused learning plan, review their progress, and verify a fresh assessment target when one is required.',kind:'plans'}
];
const faqs=[
 ['Who is TAP for?','Training teams that run video courses, assessments and practical activities for organised batches. Admins, trainers and trainees each have their own authenticated workspace.'],
 ['Can we use our own training material?','Yes. Trainers can create courses, modules and lessons, add direct video links and written content, and publish assessments and assignments. Administrators assign courses and enroll people through batches.'],
 ['How are assessment results recorded?','The server grades submitted answers and records the percentage score, correct answers, errors and elapsed attempt time. Each submission remains a separate attempt so progress can be reviewed over time.'],
 ['Who can see a trainee’s information?','Trainees see their own records. Trainers work within their assigned batches and permitted courses. Administrators manage the organisation. The server checks these permissions on requests, including file downloads and reports.'],
 ['Does it support live sessions as well as self-paced learning?','Yes. Trainers can schedule batch sessions and add a meeting link. They record attendance once a session starts, while learners can continue with their assigned video lessons and activities.'],
 ['What happens after someone needs more support?','A trainer can assign a learning plan with instructions and a due date. The trainee records their progress and submits it for review. If a score target is set, a new qualifying assessment attempt is required before the trainer resolves the plan.']
];

const navLinks=[
 ['platform','About'],
 ['workflow','How it works'],
 ['architecture','Architecture'],
 ['batches','Upcoming batches']
];

export default function LandingPage({onEnter,user}){
 const [menu,setMenu]=useState(false),[role,setRole]=useState('trainer'),[feature,setFeature]=useState(0),[faq,setFaq]=useState(null),[activeSection,setActiveSection]=useState('platform');
 const scrollLock=useRef(0);
 useEffect(()=>{
  document.title='TAP · Turn learning into progress';
  const escape=e=>{if(e.key==='Escape')setMenu(false)};
  document.addEventListener('keydown',escape);
  const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
   if(Date.now()<scrollLock.current)return;
   const visible=entries.filter(e=>e.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio)[0];
   if(visible?.target?.id)setActiveSection(visible.target.id);
  },{rootMargin:'-25% 0px -55% 0px',threshold:[0.1,0.4]});
  if(observer)navLinks.forEach(([id])=>{const el=document.getElementById(id);if(el)observer.observe(el)});
  const reveal=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting)entry.target.classList.add('folio-visible')}),{threshold:.12});
  if(reveal)document.querySelectorAll('.landing-preview-section,.landing-platform-band,.landing-workflow,.landing-people,.landing-faq,.landing-close,.landing-footer').forEach(el=>reveal.observe(el));
  return()=>{document.removeEventListener('keydown',escape);observer?.disconnect();reveal?.disconnect()};
 },[]);
 const reduced=useReducedMotion();
 const navigate=()=>{setMenu(false);onEnter()};
 const goRegister=()=>{setMenu(false);onEnter('register')};
 const code=new URLSearchParams(globalThis.location?.search).get("certificate");if(code)return <Certificate code={code}/>;
 return <div className="landing-page"><a className="landing-skip" href="#landing-main">Skip to content</a><header className="landing-nav"><div className="landing-nav-inner"><a href="/" className="landing-brand" aria-label="TAP home"><TapMark/><span>TAP<span>.</span></span></a><nav aria-label="Main navigation" className={menu?'is-open':''}>{navLinks.map(([id,label])=><a key={id} href={`#${id}`} className={activeSection===id?'is-active':''} aria-current={activeSection===id?'location':undefined} onClick={()=>{scrollLock.current=Date.now()+700;setActiveSection(id);setMenu(false)}}>{label}</a>)}<div className="landing-mobile-extras">{!user&&<button type="button" className="landing-mobile-register" onClick={goRegister}>Register</button>}<div className="landing-mobile-appearance"><span>Appearance</span><AppearanceControl onOpen={()=>{}}/></div></div></nav><div className="landing-nav-actions"><div className="landing-nav-theme"><AppearanceControl onOpen={()=>setMenu(false)}/></div>{!user&&<button type="button" className="landing-register-link" onClick={goRegister}>Register</button>}<button className="landing-signin" onClick={navigate}>{user?'Your workspace':'Sign in'}<ArrowUpRight size={16}/></button><button className="landing-menu" aria-label={menu?'Close navigation':'Open navigation'} aria-expanded={menu} onClick={()=>setMenu(!menu)}>{menu?<X size={23}/>:<Menu size={23}/>}</button></div></div></header>

 <main id="landing-main" className="landing-main"><FolioHero onEnter={navigate}/><FolioJourney onEnter={navigate}/><Discovery user={user} onEnter={onEnter}/>

 <section className="landing-preview-section" id="workspace-preview" aria-labelledby="preview-title"><div className="landing-preview-intro"><h2 id="preview-title">A different view.<br/>The same direction.</h2><p>Everyone has a part to play. Explore how each workspace brings the next step into focus.</p></div><div className="landing-product-window"><div className="landing-window-toolbar"><span><BookOpen size={18}/>Inside TAP</span><div className="landing-role-tabs" role="tablist" aria-label="Preview a workspace">{Object.entries(roles).map(([key,value])=><button id={`preview-tab-${key}`} key={key} role="tab" aria-selected={role===key} aria-controls="landing-role-panel" tabIndex={role===key?0:-1} onKeyDown={e=>{const keys=Object.keys(roles),i=keys.indexOf(key);let next;if(e.key==='ArrowRight')next=keys[(i+1)%keys.length];if(e.key==='ArrowLeft')next=keys[(i+keys.length-1)%keys.length];if(e.key==='Home')next=keys[0];if(e.key==='End')next=keys.at(-1);if(next){e.preventDefault();setRole(next);document.getElementById(`preview-tab-${next}`)?.focus()}}} onClick={()=>setRole(key)}>{role===key&&<motion.span className="lp-role-selection" layoutId={reduced?undefined:'landing-role-selection'} transition={{duration:.22,ease:[.16,1,.3,1]}}/>}<span>{value.label}</span></button>)}</div><span className="landing-example-label">Illustrative preview</span></div><motion.div key={role} id="landing-role-panel" role="tabpanel" aria-labelledby={`preview-tab-${role}`} className="landing-preview-content" initial={{opacity:.7}} animate={{opacity:1}} transition={{duration:reduced?.08:.2}}><WorkspacePreview role={role}/></motion.div><div className="landing-window-footer"><span>Sample figures show how the workspace works.</span><button onClick={navigate}>Open your own workspace<ChevronRight size={16}/></button></div></div></section>

 <section className="landing-platform-band" id="platform"><div className="landing-platform-inner"><div className="landing-section-intro"><h2>Everything connects.<br/>That changes things.</h2><p>Training works better when the lesson, the practice and the next conversation belong in the same place.</p></div><div className="landing-feature-layout"><div className="landing-feature-accordion">{featureItems.map((item,index)=><section className={feature===index?'selected':''} key={item.kind}><h3><button aria-expanded={feature===index} aria-controls={`feature-panel-${index}`} onClick={()=>setFeature(index)}>{item.title}{feature===index?<Minus size={20}/>:<Plus size={20}/>}</button></h3><div id={`feature-panel-${index}`} hidden={feature!==index}><p>{item.text}</p></div></section>)}</div><motion.div key={feature} className="landing-feature-visual" aria-live="polite" initial={{opacity:.6}} animate={{opacity:1}} transition={{duration:reduced?.08:.2}}><FeaturePreview kind={featureItems[feature].kind}/></motion.div></div></div></section>

 <section className="landing-workflow" id="workflow"><div className="landing-section-intro"><h2>From the first lesson<br/>to the next breakthrough.</h2><p>A practical rhythm for training that keeps moving.</p></div><ol>{[['Set a clear path.','Create your courses, organise the batch, and put the right material in front of the right people.'],['Make room for practice.','Learn through lessons, assessments and practical work. Keep notes and join your scheduled sessions.'],['Turn results into a next step.','Review scores and submissions, share useful feedback, and follow up with a focused learning plan.']].map(([title,text],i)=><li key={title}><span className="landing-step-number">{i+1}</span><h3>{title}</h3><p>{text}</p></li>)}</ol></section>

 <section className="landing-people" id="people"><div className="landing-section-intro"><h2>Built around people.<br/>Organised around progress.</h2></div>{Object.entries(roles).map(([key,value])=><article key={key}><div className="landing-role-label"><span>{key==='trainee'?<BookOpen size={23}/>:key==='trainer'?<Users size={23}/>:<ShieldCheck size={23}/>}</span><h3>For {key==='admin'?'administrators':key+'s'}</h3></div><div><h4>{value.title}</h4><p>{value.text}</p></div><ul>{value.points.map(point=><li key={point}><Check size={16}/>{point}</li>)}</ul></article>)}</section>

 <section className="landing-faq" id="questions"><div><h2>A few good<br/>questions.</h2><p>The practical details, before your next step.</p><button className="landing-text-button" onClick={navigate}>Go to sign in<ArrowUpRight size={17}/></button></div><div>{faqs.map(([question,answer],index)=><section key={question}><h3><button aria-expanded={faq===index} aria-controls={`faq-answer-${index}`} onClick={()=>setFaq(faq===index?null:index)}>{question}{faq===index?<Minus size={19}/>:<Plus size={19}/>}</button></h3><p id={`faq-answer-${index}`} hidden={faq!==index}>{answer}</p></section>)}</div></section>

 <section className="landing-close"><h2>Give progress<br/>a place to happen.</h2><div><p>For the people learning something new.<br/>And the people helping them get there.</p><button className="landing-button ink" onClick={navigate}>{user?'Return to your workspace':'Open your workspace'}<ArrowUpRight size={18}/></button></div></section></main>

 <footer className="landing-footer"><div className="landing-footer-top"><div><a href="/" className="landing-brand"><TapMark/><span>TAP<span>.</span></span></a><p>Learning, practice and progress.<br/>Better together.</p></div><div><strong>Explore</strong><a href="#platform">About platform</a><a href="#workspace-preview">Workspace preview</a><a href="#workflow">How it works</a></div><div><strong>Your people</strong><a href="#people">Trainees</a><a href="#people">Trainers</a><a href="#people">Administrators</a></div><div><strong>Next steps</strong><button onClick={navigate}>{user?'Your workspace':'Sign in'}</button>{!user&&<button onClick={()=>{setMenu(false);onEnter('register')}}>Register as trainee</button>}<a href="#questions">Questions & answers</a><a href="#questions" onClick={()=>setFaq(3)}>Data access</a></div></div><div className="landing-footer-wordmark" aria-hidden="true">Always learning.</div><div className="landing-footer-bottom"><span>© {new Date().getFullYear()} TAP</span><span>Make the next step a meaningful one.</span><a href="#landing-main">Back to top</a></div></footer></div>;
}

function WorkspacePreview({role}){
 if(role==='trainee')return <div className="lp-workspace-grid"><div className="lp-preview-course"><div><span className="lp-micro-label">Continue your course</span><h3>Data<br/>Foundations.</h3><p>Working with real datasets</p><span className="lp-preview-progress">7 of 12 lessons complete</span><progress value={7} max={12} aria-label="Illustrative course completion"/></div><img src="/assets/course-data.webp" alt="" loading="lazy" width="1024" height="1024"/></div><div className="lp-preview-next"><h3>A clear next step.</h3><div><span className="lp-icon teal"><ClipboardCheck size={20}/></span><span><strong>Module checkpoint</strong><small>Assessment · Ready to start</small></span></div><div><span className="lp-icon lavender"><CalendarDays size={20}/></span><span><strong>Data practice workshop</strong><small>Your next live session</small></span></div><div className="lp-note">Your lessons. Your feedback. Your progress.</div></div></div>;
 if(role==='admin')return <div className="lp-workspace-grid"><div className="lp-preview-scores"><h3>The whole picture.</h3><p>Assessment averages across example batches</p>{[['Data foundations',82],['Workplace skills',76],['Problem solving',69]].map(([title,score])=><div className="lp-score-row" key={title}><span>{title}</span><progress value={score} max={100} aria-label={`${title}, illustrative average`}/><strong>{score}%</strong></div>)}</div><div className="lp-preview-next"><h3>Keep everyone connected.</h3>{[['People & access','The right role for every person',Users],['Batches & courses','An organised learning programme',BookOpen],['Activity history','A clear record of changes',ShieldCheck]].map(([title,text,Icon])=><div key={title}><span className="lp-icon teal"><Icon size={20}/></span><span><strong>{title}</strong><small>{text}</small></span></div>)}</div></div>;
 return <div className="lp-workspace-grid"><div className="lp-preview-scores"><h3>Your cohort, in focus.</h3><p>Latest assessment scores · Example cohort</p>{[['Learner A',88],['Learner B',74],['Learner C',52]].map(([name,score])=><div className={`lp-score-row ${score<60?'needs-focus':''}`} key={name}><span>{name}</span><progress value={score} max={100} aria-label={`${name}, illustrative score`}/><strong>{score}%</strong></div>)}<div className="lp-score-insight"><CheckCircleIcon/><span>See the result. Find the next useful conversation.</span></div></div><div className="lp-preview-next"><h3>Make feedback count.</h3><div><span className="lp-icon lavender"><ClipboardCheck size={20}/></span><span><strong>Dataset exploration</strong><small>Practical work waiting for review</small></span></div><div className="lp-plan-sample"><span>Learning plan</span><strong>Build confidence with data quality.</strong><p>Review the lesson, practise, then take a fresh checkpoint.</p><small>Assigned → In progress → Trainer review</small></div></div></div>;
}
function CheckCircleIcon(){return <span className="lp-mini-check"><Check size={14}/></span>}
function FeaturePreview({kind}){
 if(kind==='curriculum')return <div className="lp-curriculum"><div className="lp-curriculum-title"><BookOpen size={22}/><span>A library with a clear direction.</span></div>{[['Data Foundations','/assets/course-data.webp','sage'],['Workplace Communication','/assets/course-communication.webp','coral'],['Problem Solving','/assets/course-problem.webp','lavender']].map(([title,image,color])=><div className={`lp-curriculum-row ${color}`} key={title}><img src={image} alt="" width="100" height="90" loading="lazy"/><div><strong>{title}</strong><small>Lessons, practice and a next step.</small></div><ChevronRight size={18}/></div>)}</div>;
 if(kind==='analytics')return <div className="lp-light-report"><h3>See where the effort is going.</h3><p>Illustrative assessment report</p><div className="lp-report-table"><div><strong>Attempt</strong><strong>Score</strong><strong>Errors</strong><strong>Time</strong></div>{[['First',60,4,'18m'],['Second',70,3,'15m'],['Latest',90,1,'12m']].map(([label,score,errors,time])=><div key={label}><span>{label}</span><b>{score}%</b><span>{errors}</span><span>{time}</span></div>)}</div><div className="lp-light-note"><Check size={17}/><span>Scores, errors and time—in the same conversation.</span></div></div>;
 if(kind==='sessions')return <div className="lp-session-preview"><span className="lp-session-date"><CalendarDays size={20}/>Live learning, thoughtfully organised.</span><h3>Data practice workshop</h3><p>Example session · 60 minutes</p><div className="lp-attendance-list">{[['Learner A','Present'],['Learner B','Present'],['Learner C','Excused']].map(([name,status])=><div key={name}><span>{name}</span><strong>{status}</strong></div>)}</div><div className="lp-light-note"><Users size={17}/><span>Trainer-recorded attendance, shared batch updates.</span></div></div>;
 return <div className="lp-feedback-preview"><ClipboardCheck size={29}/><h3>One focused plan.<br/>A meaningful next step.</h3><p>Review the data quality lesson, explain your checks, and take a fresh assessment.</p><ol><li><Check size={16}/>Assigned by your trainer</li><li><Check size={16}/>Progress recorded by you</li><li><ShieldCheck size={16}/>Reviewed before resolution</li></ol><small>Illustrative learning-plan preview</small></div>;
}

