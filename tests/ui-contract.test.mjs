import test from 'node:test';
import {build} from 'esbuild';
import {randomUUID} from 'node:crypto';
import {unlinkSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

test('all three dashboards render real API workspace shapes, including empty learner state',async()=>{
 const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),output=resolve(root,'tests',`.ui-contract-${randomUUID()}.mjs`);
 const source=`
  import React from 'react';
  import assert from 'node:assert/strict';
  import {renderToStaticMarkup} from 'react-dom/server';
  import StaffPortal from './src/StaffPortal.jsx';
  import TraineePortal from './src/TraineePortal.jsx';
  import FocusTimer from './src/FocusTimer.jsx';
  import MonthlyProgress from './src/MonthlyProgress.jsx';
  import WelcomeBadge from './src/WelcomeBadge.jsx';
  import LessonDiscussion from './src/LessonDiscussion.jsx';
  import ProfileSettings from './src/ProfileSettings.jsx';
  import LessonTutor,{FormattedAnswer} from './src/LessonTutor.jsx';
  import ArchitectureDiagram from './src/ArchitectureDiagram.jsx';
  import {Login,VerifyEmailScreen,ResetPasswordScreen,AcceptInviteScreen} from './src/PortalApp.jsx';
  import LearnerProgress from './src/LearnerProgress.jsx';
  import {progressDetail} from './server/analytics.mjs';
  import LearningHome from './src/LearningHome.jsx';
  import LandingPage from './src/LandingPage.jsx';
  import TrainingWorkspace from './src/TrainingWorkspace.jsx';
  import ReportsExplorer from './src/ReportsExplorer.jsx';
  import LearningDesk,{CourseSaveButton} from './src/LearningDesk.jsx';
  import {connectDatabase} from './server/db.mjs';
  import {seedDemo} from './server/seed.mjs';
  import {workspace} from './server/service.mjs';
  const db=connectDatabase(':memory:');await seedDemo(db);
  try{
   for(const id of ['admin','trainer','trainee-akash']){
    const user=db.prepare('SELECT * FROM users WHERE id=?').get(id),data=workspace(db,user);
    const html=renderToStaticMarkup(React.createElement(user.role==='trainee'?TraineePortal:StaffPortal,{user:data.user,initialData:data,onLogout:()=>{}}));
    assert.ok(html.includes('TAP'));assert.ok(html.includes('Sign out'));assert.ok(html.includes(user.role==='trainee'?'Your course path':user.role==='admin'?'The whole picture.':'Your cohort, in focus.'));
    assert.ok(html.includes('Change appearance.'));
    if(user.role==='trainee'){assert.ok(html.includes('My desk'));const desk=renderToStaticMarkup(React.createElement(LearningDesk,{data,onSaveGoal:()=>{},onSaveCourse:()=>{},onOpen:()=>{},go:()=>{},busy:false}));assert.ok(desk.includes('Your weekly rhythm.'));assert.ok(desk.includes('Keep these close.'));assert.ok(desk.includes('UTC'));const saved=renderToStaticMarkup(React.createElement(CourseSaveButton,{course:data.courses[0],saved:true,onSave:()=>{}}));assert.ok(saved.includes('aria-pressed="true"'));}
    if(user.role==='trainer')assert.ok(!html.includes('Activity log'));
    const detail=progressDetail(db,user,'trainee-akash'),profile=renderToStaticMarkup(React.createElement(LearnerProgress,{user:data.user,learnerId:'trainee-akash',initialData:detail,go:()=>{},onBack:()=>{},onPlan:()=>{}}));assert.ok(profile.includes('Practice, over time.'));assert.ok(profile.includes('Attempt history'));assert.ok(profile.includes('Compare one assessment'));assert.ok(profile.includes('Excused and unmarked sessions are excluded'));assert.ok(profile.includes('Export attempts'));

    const training=renderToStaticMarkup(React.createElement(TrainingWorkspace,{data,user:data.user,onRefresh:()=>{}}));assert.ok(training.includes(user.role==='trainee'?'Your batch, connected.':'Keep your people moving.'));assert.ok(training.includes('Excused and unmarked records are excluded'));
    if(user.role!=='trainee'){const reports=renderToStaticMarkup(React.createElement(ReportsExplorer,{data,batchId:'',setBatchId:()=>{}}));assert.ok(reports.includes('Export filtered CSV'));assert.ok(reports.includes('UTC date'));}
   }
   const landing=renderToStaticMarkup(React.createElement(LandingPage,{onEnter:()=>{}}));assert.ok(landing.includes('Track progress across training sessions.'));assert.ok(landing.includes('Docker fundamentals'));assert.ok(landing.includes('First attempt'));assert.ok(landing.includes('Second attempt'));assert.ok(landing.includes('Illustrative preview'));assert.ok(landing.includes('Change appearance.'));assert.ok(landing.includes('landing-role-panel'));assert.equal((landing.match(/<h1/g)||[]).length,1);
   const empty=renderToStaticMarkup(React.createElement(LearningHome,{courses:[],progress:{},attempts:[],user:{name:'New learner'},go:()=>{},open:()=>{}}));
   assert.ok(empty.includes('Your learning starts here.'));
   const loginHtml=renderToStaticMarkup(React.createElement(Login,{mode:'login',onLogin:()=>{},onHome:()=>{},retry:()=>{}}));
   assert.ok(loginHtml.includes('Sign in')&&loginHtml.includes('Register')&&loginHtml.includes('Forgot password?'));
   const registerHtml=renderToStaticMarkup(React.createElement(Login,{mode:'register',onLogin:()=>{},onHome:()=>{},retry:()=>{}}));
   assert.ok(registerHtml.includes('Create trainee account')&&registerHtml.includes('Sign in instead'));
   const forgotHtml=renderToStaticMarkup(React.createElement(Login,{mode:'forgot',onLogin:()=>{},onHome:()=>{},retry:()=>{}}));
   assert.ok(forgotHtml.includes('Reset your password')&&forgotHtml.includes('Send reset link'));
   const verifyHtml=renderToStaticMarkup(React.createElement(VerifyEmailScreen,{onHome:()=>{},onContinue:()=>{}}));
   assert.ok(verifyHtml.includes('EMAIL VERIFICATION'));
   const resetHtml=renderToStaticMarkup(React.createElement(ResetPasswordScreen,{onHome:()=>{},onLogin:()=>{},onForgot:()=>{}}));
   assert.ok(resetHtml.includes('PASSWORD RESET'));
   const inviteHtml=renderToStaticMarkup(React.createElement(AcceptInviteScreen,{onHome:()=>{},onLogin:()=>{},onAccepted:()=>{}}));
   assert.ok(inviteHtml.includes('INVITATION'));
   const focusHtml=renderToStaticMarkup(React.createElement(FocusTimer,{onStartLearning:()=>{},courseTitle:'Data Foundations'}));
   assert.ok(focusHtml.includes('Focus timer')&&focusHtml.includes('Deep work')&&focusHtml.includes('Start learning with focus'));
   const streakHtml=renderToStaticMarkup(React.createElement(MonthlyProgress,{data:{streak:{current:4,longest:7},activityDays:['2026-12-08','2026-12-09'],lessonCount:12}}));
   assert.ok(streakHtml.includes('My streaks')&&streakHtml.includes('Next milestone')&&streakHtml.includes('Longest streak')&&streakHtml.includes('Active days'));
   const traineeBadge=renderToStaticMarkup(React.createElement(WelcomeBadge,{user:{name:'Maya Lin',email:'maya@example.com',role:'trainee',avatarUrl:'data:image/png;base64,iVBORw0KGgo='},justRegistered:true,onContinue:()=>{}}));
   assert.ok(traineeBadge.includes('Maya Lin')&&traineeBadge.includes('TRAINEE')&&traineeBadge.includes('tap-avatar-img')&&traineeBadge.includes('Enter workspace'));
   const qaCourse=db.prepare('SELECT * FROM courses WHERE id=?').get('data');
   const qaHtml=renderToStaticMarkup(React.createElement(LessonDiscussion,{course:{id:qaCourse.id,lessonItems:[]},user:{id:'trainee-akash',name:'Akash',role:'trainee'}}));
   assert.ok(qaHtml.includes('Course Q&amp;A discussions')&&qaHtml.includes('Ask a question'));
   const tutorHtml=renderToStaticMarkup(React.createElement(LessonTutor,{lesson:{id:'lesson-1',title:'Why cleaning precedes charting'}}));
   assert.ok(tutorHtml.includes('Explain simply')&&tutorHtml.includes('Real-life example')&&tutorHtml.includes('Step-by-step breakdown')&&tutorHtml.includes('Practice quiz')&&tutorHtml.includes('Visual diagram')&&tutorHtml.includes('lesson-tutor-prompt'));
   const fmtHtml=renderToStaticMarkup(React.createElement(FormattedAnswer,{text:'Intro\\n\\n* **Pick your version:** Simple explanation.'}));
   assert.ok(fmtHtml.includes('<strong>Pick your version:</strong>')&&fmtHtml.includes('<li>')&&!fmtHtml.includes('**'));
   const diagHtml=renderToStaticMarkup(React.createElement(ArchitectureDiagram,{diagram:{title:'Kubernetes Architecture',subtitle:'Overview',layers:[{name:'Control Plane',tone:'accent',nodes:[{id:'api',label:'API Server',detail:'Gateway'}]}],connections:[]}}));
   assert.ok(diagHtml.includes('Kubernetes Architecture')&&diagHtml.includes('<svg'));
   const settingsHtml=renderToStaticMarkup(React.createElement(ProfileSettings,{user:{name:'Akash',email:'trainee@learnspace.local',role:'trainee',headline:'Cloud Trainee',location:'Pune, IN',skills:['Docker','Linux']},open:true,onClose:()=>{}}));
   assert.ok(settingsHtml.includes('Change password')&&settingsHtml.includes('Upload photo')&&settingsHtml.includes('PROFILE STRENGTH')&&settingsHtml.includes('Cloud Trainee')&&settingsHtml.includes('Docker'));
   const trainerBadge=renderToStaticMarkup(React.createElement(WelcomeBadge,{user:{name:'Kavya Rao',email:'trainer@learnspace.local',role:'trainer'},justRegistered:false,onContinue:()=>{}}));
   assert.ok(trainerBadge.includes('Kavya Rao')&&trainerBadge.includes('TRAINER')&&trainerBadge.includes('Coaching Department'));
  }finally{db.close()}
 `;
 try{await build({stdin:{contents:source,resolveDir:root,sourcefile:'ui-contract-entry.jsx'},bundle:true,platform:'node',format:'esm',packages:'external',loader:{'.css':'empty'},outfile:output,logLevel:'silent'});await import(pathToFileURL(output).href)}finally{try{unlinkSync(output)}catch{}}
});


