import {randomUUID} from 'node:crypto';
import {hashPassword,verifyPassword,token,digest,HttpError,requireValue,string,email,integer,date,videoUrl,subtitleUrl,avatarDataUrl,optionalString,optionalPhone,optionalHttpUrl,skillsList,csv} from './security.mjs';
import {discussionsRoute} from './discussions.mjs';
import {requireLearnerCourseAccess} from './service.mjs';
import {transaction,audit} from './db.mjs';
import {role,courseAccess,batchAccess,learnerAccess,assessmentAccess,assignmentAccess,submissionAccess,workspace,publicUser,serializeAttempt} from './service.mjs';
import {trainingRoute} from './training-api.mjs';
import {learnerRoute} from './learner-api.mjs';
import {progressDetail} from './analytics.mjs';
import {messagingRoute} from './messaging.mjs';
import {mediaRoute} from './media.mjs';
import {pushRoute,notifyUsers} from './push.mjs';
import {learningTools,covered} from './learning-tools.mjs';
import {lessonAnswer,publicAssistantAnswer} from './lesson-answer.mjs';
import {explainLesson,generatePracticeQuiz,generateLessonDiagram} from './lesson-tutor.mjs';
import {discovery,studyRoute} from './study.mjs';
import {sessionCalendar} from './calendar.mjs';
import {labRoute} from './lab-insights.mjs';
import {practicalRoute} from './practical.mjs';
import {debrief} from './debrief.mjs';
import {createRealtimeHub,emitToAdmins,emitToBatch,emitToCourse,emitToLearnerStaff} from './realtime.mjs';
import {createMailer} from './mailer.mjs';
import {createTelemetry} from './telemetry.mjs';

const lifetime=24*60*60*1000;
const verifyLifetime=24*60*60*1000;
const resetLifetime=60*60*1000;
const inviteLifetime=7*24*60*60*1000;
const dummyHash=hashPassword('nonexistent-account-comparison');
const artwork={lime:'/assets/course-data.webp',coral:'/assets/course-communication.webp',lavender:'/assets/course-problem.webp'};
export function createApi(db,{secureCookies=false,appOrigin='',demoMode=false,clock=()=>Date.now(),realtime,mailer,telemetry,requireVerifiedEmail=process.env.REQUIRE_VERIFIED_EMAIL==='true'}={}){
 const hub=realtime||createRealtimeHub(),mail=mailer||createMailer(process.env,{clock}),metrics=telemetry||createTelemetry(process.env,{clock});
 const cookie=(value,maxAge=86400)=>`learnspace_session=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secureCookies?'; Secure':''}`;
 const response=(status,body,headers={})=>({status,body,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers}});
 function assertRateLimit(scope,key,now,limit=10,message='Too many attempts. Try again in 15 minutes.',increment=true){
  db.prepare('DELETE FROM rate_limits WHERE reset_at<?').run(now);
  const row=db.prepare('SELECT count,reset_at FROM rate_limits WHERE scope=? AND key=?').get(scope,key);
  const current=row&&row.reset_at>=now?row.count:0;
  requireValue(current<limit,429,message);
  if(increment)hitRateLimit(scope,key,now);
 }
 function hitRateLimit(scope,key,now,windowMs=15*60000){
  db.prepare(`
   INSERT INTO rate_limits(scope,key,count,reset_at) VALUES(?,?,1,?)
   ON CONFLICT(scope,key) DO UPDATE SET
    count=CASE WHEN rate_limits.reset_at<? THEN 1 ELSE rate_limits.count+1 END,
    reset_at=CASE WHEN rate_limits.reset_at<? THEN excluded.reset_at ELSE rate_limits.reset_at END
  `).run(scope,key,now+windowMs,now,now);
 }
 function clearRateLimit(scope,key){
  db.prepare('DELETE FROM rate_limits WHERE scope=? AND key=?').run(scope,key);
 }
 function resolveOrigin(reqHeaders){
  if(appOrigin)return appOrigin.replace(/\/+$/,'');
  if(reqHeaders.origin){
   try{const u=new URL(reqHeaders.origin);if(['http:','https:'].includes(u.protocol))return u.origin}catch{}
  }
  const rawHost=String(reqHeaders.host||'').trim();
  if(rawHost&&!/[\s/\\@]/.test(rawHost)){
   try{return new URL(`${secureCookies?'https':'http'}://${rawHost}`).origin}catch{}
  }
  return 'http://127.0.0.1:4173';
 }
 async function deliverEmail({to,template,vars,notifyAdmin=false}){
  const ts=clock();
  let status='skipped',provider=mail.provider||'outbox',subject=template,errorMsg='';
  try{
   const result=await mail.send({to,template,vars});
   status=result?.status||(mail.configured?'sent':'skipped');
   provider=result?.provider||provider;
   subject=result?.subject||template;
  }catch(err){
   status='failed';
   errorMsg=String(err?.message||'Delivery failed.').slice(0,500);
   console.error(`Email delivery failed (${template} -> ${to}):`,err?.message||err);
  }
  try{
   db.prepare('INSERT INTO email_deliveries(id,recipient,template,subject,provider,status,error,created_at) VALUES(?,?,?,?,?,?,?,?)')
    .run(randomUUID(),to,template,subject,provider,status,errorMsg,ts);
  }catch{}
  if(notifyAdmin)emitToAdmins(db,hub,'workspace.updated',{kind:'email.delivery'});
  return {sent:status==='sent',status,provider,error:errorMsg};
 }
 function issueAuthToken(userId,address,purpose,ttl,now){
  const raw=token();
  db.prepare('DELETE FROM auth_tokens WHERE user_id=? AND purpose=? AND used_at IS NULL').run(userId,purpose);
  db.prepare('INSERT INTO auth_tokens(token_hash,user_id,purpose,email,expires_at,used_at,created_at) VALUES(?,?,?,?,?,NULL,?)').run(digest(raw),userId,purpose,address,now+ttl,now);
  return raw;
 }
 function activeTrainer(id){if(id===null||id==='')return null;requireValue(typeof id==='string',400,'Choose an active trainer.');requireValue(db.prepare("SELECT 1 FROM users WHERE id=? AND role='trainer' AND active=1").get(id),400,'Choose an active trainer.');return id}
 function addModules(courseId,modules){
  requireValue(Array.isArray(modules)&&modules.length>=1&&modules.length<=12,400,'Add between 1 and 12 modules.');
  modules.forEach((module,position)=>{
   const title=string(module.title,'Module title'),id=randomUUID();
   requireValue(Array.isArray(module.lessons)&&module.lessons.length>=1&&module.lessons.length<=25,400,'Each module needs 1–25 lessons.');
   db.prepare('INSERT INTO modules VALUES(?,?,?,?)').run(id,courseId,title,position);
   module.lessons.forEach((lesson,i)=>db.prepare('INSERT INTO lessons(id,module_id,title,position,video_url,subtitle_url,content) VALUES(?,?,?,?,?,?,?)').run(randomUUID(),id,string(lesson.title,'Lesson title'),i,videoUrl(lesson.videoUrl),subtitleUrl(lesson.subtitleUrl),string(lesson.content??'','Lesson content',{min:0,max:30000})));
  });
 }
  async function dispatch({method,path,headers={},body={},ip='local'}){
  headers=Object.fromEntries(Object.entries(headers).map(([key,value])=>[key.toLowerCase(),value]));
  try{
   const url=new URL(path,'http://internal'),p=url.pathname,now=clock();
   const unsafe=!['GET','HEAD','OPTIONS'].includes(method);
   if(unsafe){
    requireValue(headers['content-type']?.split(';')[0]==='application/json',415,'Send application/json.');
    requireValue(body&&typeof body==='object'&&!Array.isArray(body),400,'The request must be a JSON object.');
    if(headers.origin){let origin;try{origin=new URL(headers.origin).origin}catch{throw new HttpError(403,'Origin is not allowed.')}
     requireValue(appOrigin?origin===appOrigin:new URL(origin).host===headers.host,403,'Origin is not allowed.');}
    requireValue(headers['sec-fetch-site']!=='cross-site',403,'Cross-site requests are not allowed.');
   }
   if(method==='GET'&&p==='/api/health')return response(200,{status:'ok',database:'connected',...metrics.snapshot({sseConnections:hub.connectionCount})});
   if(method==='GET'&&p==='/api/discovery')return response(200,discovery(db,now));
   if(method==='GET'&&p==='/api/public-config')return response(200,{demoMode,emailConfigured:mail.configured,emailProvider:mail.provider,requireVerifiedEmail});
   if(method==='POST'&&p==='/api/auth/login'){
    const address=email(body.email),password=string(body.password,'Password',{min:1,max:128}),key=`${ip}:${address}`;
    assertRateLimit('login',key,now,10,'Too many login attempts. Try again in 15 minutes.',false);
    const user=db.prepare('SELECT * FROM users WHERE email=?').get(address);
    const valid=await verifyPassword(password,user?.password_hash??await dummyHash);
    if(!valid||!user?.active){hitRateLimit('login',key,now);throw new HttpError(401,'Email or password is incorrect.')}
    clearRateLimit('login',key);
    if(requireVerifiedEmail&&!user.email_verified){
     return response(403,{error:'Verify your email address before signing in. Check your inbox or request a new verification email.',code:'EMAIL_NOT_VERIFIED',email:user.email});
    }
    db.prepare('DELETE FROM sessions WHERE expires_at<?').run(now);
    const session=token(),csrf=token();db.prepare('INSERT INTO sessions VALUES(?,?,?,?,?)').run(digest(session),user.id,csrf,now+lifetime,now);
    db.prepare('INSERT INTO access_history VALUES(?,?,?,?,?,NULL)').run(digest(session),user.id,now,now,now+lifetime);
    audit(db,user,'auth.login','user',user.id);
    return response(200,{user:publicUser(user),csrf},{'Set-Cookie':cookie(session)});
   }
   if(method==='POST'&&p==='/api/auth/register'){
    assertRateLimit('register',ip,now,10,'Too many registration attempts. Try again in 15 minutes.');
    requireValue(body.role===undefined||body.role==='trainee',403,'Self-registration is available only for trainee accounts.');
    const name=string(body.name,'Name'),address=email(body.email),password=string(body.password,'Password',{min:12,max:128});
    requireValue(!db.prepare('SELECT 1 FROM users WHERE email=?').get(address),409,'An account with this email already exists. Sign in instead.');
    const id=randomUUID(),encoded=await hashPassword(password),session=token(),csrf=token();
    const {created,verifyToken}=transaction(db,()=>{
     requireValue(!db.prepare('SELECT 1 FROM users WHERE email=?').get(address),409,'An account with this email already exists. Sign in instead.');
     db.prepare('DELETE FROM sessions WHERE expires_at<?').run(now);
     db.prepare("INSERT INTO users(id,name,email,password_hash,role,email_verified,email_verified_at) VALUES(?,?,?,?,'trainee',0,NULL)").run(id,name,address,encoded);
     const rawVerify=issueAuthToken(id,address,'verify_email',verifyLifetime,now);
     if(!requireVerifiedEmail){
      db.prepare('INSERT INTO sessions VALUES(?,?,?,?,?)').run(digest(session),id,csrf,now+lifetime,now);
      db.prepare('INSERT INTO access_history VALUES(?,?,?,?,?,NULL)').run(digest(session),id,now,now,now+lifetime);
     }
     audit(db,{id},'auth.register','user',id,{name,role:'trainee'});
     return {created:db.prepare('SELECT * FROM users WHERE id=?').get(id),verifyToken:rawVerify};
    });
    const verifyUrl=`${resolveOrigin(headers)}/verify-email?token=${encodeURIComponent(verifyToken)}`;
    const delivery=await deliverEmail({to:address,template:'verify-email',vars:{name,url:verifyUrl},notifyAdmin:true});
    emitToAdmins(db,hub,'workspace.updated',{kind:'user',userId:id});
    if(requireVerifiedEmail){
     return response(201,{user:publicUser(created),verificationRequired:true,verificationEmailSent:delivery.sent,emailStatus:delivery.status});
    }
    return response(201,{user:publicUser(created),csrf,verificationEmailSent:delivery.sent,emailStatus:delivery.status},{'Set-Cookie':cookie(session)});
   }
   if(method==='POST'&&p==='/api/auth/verify-email'){
    const raw=string(body.token,'Verification token',{min:16,max:300});
    const record=db.prepare("SELECT * FROM auth_tokens WHERE token_hash=? AND purpose='verify_email'").get(digest(raw));
    requireValue(record,400,'This verification link is invalid.');
    requireValue(record.used_at===null,409,'This verification link has already been used.');
    requireValue(record.expires_at>now,410,'This verification link has expired. Request a new verification email.');
    const target=db.prepare('SELECT * FROM users WHERE id=? AND active=1').get(record.user_id);
    requireValue(target&&target.email===record.email,400,'This verification link is no longer valid for this account.');
    transaction(db,()=>{
     requireValue(db.prepare('UPDATE auth_tokens SET used_at=? WHERE token_hash=? AND used_at IS NULL').run(now,record.token_hash).changes===1,409,'This verification link has already been used.');
     db.prepare('UPDATE users SET email_verified=1,email_verified_at=? WHERE id=?').run(now,target.id);
     audit(db,target,'auth.email_verified','user',target.id,{email:target.email});
    });
    hub.emitToUsers([target.id],'workspace.updated',{kind:'user.verified',userId:target.id});
    emitToAdmins(db,hub,'workspace.updated',{kind:'user',userId:target.id});
    return response(200,{ok:true,email:target.email});
   }
   if(method==='POST'&&p==='/api/auth/forgot-password'){
    assertRateLimit('forgot_ip',`ip:${ip}`,now,10,'Too many password reset requests. Try again in 15 minutes.');
    const address=email(body.email);
    assertRateLimit('forgot_addr',`addr:${ip}:${address}`,now,5,'Too many password reset requests for this email. Try again in 15 minutes.');
    const target=db.prepare('SELECT * FROM users WHERE email=? AND active=1').get(address);
    if(target){
     const rawReset=transaction(db,()=>{
      const tok=issueAuthToken(target.id,target.email,'password_reset',resetLifetime,now);
      audit(db,target,'auth.password_reset_requested','user',target.id);
      return tok;
     });
     const resetUrl=`${resolveOrigin(headers)}/reset-password?token=${encodeURIComponent(rawReset)}`;
     await deliverEmail({to:target.email,template:'password-reset',vars:{name:target.name,url:resetUrl},notifyAdmin:true});
    }
    return response(200,{ok:true,message:'If an account exists for that email address, reset instructions have been sent.'});
   }
   if(method==='GET'&&p==='/api/auth/reset-password/validate'){
    const raw=string(url.searchParams.get('token')||'','Reset token',{min:16,max:300});
    const record=db.prepare("SELECT * FROM auth_tokens WHERE token_hash=? AND purpose='password_reset'").get(digest(raw));
    requireValue(record,400,'This password reset link is invalid.');
    requireValue(record.used_at===null,409,'This password reset link has already been used.');
    requireValue(record.expires_at>now,410,'This password reset link has expired. Request a new one.');
    const target=db.prepare('SELECT id FROM users WHERE id=? AND active=1').get(record.user_id);
    requireValue(target,400,'This account is no longer active.');
    return response(200,{valid:true});
   }
   if(method==='POST'&&p==='/api/auth/reset-password'){
    assertRateLimit('reset_complete',`complete:${ip}`,now,10,'Too many password reset attempts. Try again in 15 minutes.');
    const raw=string(body.token,'Reset token',{min:16,max:300});
    const newPassword=string(body.password,'Password',{min:12,max:128});
    const record=db.prepare("SELECT * FROM auth_tokens WHERE token_hash=? AND purpose='password_reset'").get(digest(raw));
    requireValue(record,400,'This password reset link is invalid.');
    requireValue(record.used_at===null,409,'This password reset link has already been used.');
    requireValue(record.expires_at>now,410,'This password reset link has expired. Request a new one.');
    const target=db.prepare('SELECT * FROM users WHERE id=? AND active=1').get(record.user_id);
    requireValue(target,400,'This account is no longer active.');
    const encoded=await hashPassword(newPassword);
    transaction(db,()=>{
     requireValue(db.prepare('UPDATE auth_tokens SET used_at=? WHERE token_hash=? AND used_at IS NULL').run(now,record.token_hash).changes===1,409,'This password reset link has already been used.');
     db.prepare('UPDATE users SET password_hash=?,email_verified=1,email_verified_at=COALESCE(email_verified_at,?) WHERE id=?').run(encoded,now,target.id);
     db.prepare('UPDATE access_history SET ended=? WHERE user_id=? AND ended IS NULL').run(now,target.id);
     db.prepare('DELETE FROM sessions WHERE user_id=?').run(target.id);
     audit(db,target,'auth.password_reset_completed','user',target.id);
    });
    hub.revokeUser(target.id);
    emitToAdmins(db,hub,'workspace.updated',{kind:'user',userId:target.id});
    return response(200,{ok:true,message:'Your password has been updated. Sign in with your new password.'});
   }
   if(method==='GET'&&p==='/api/invitations/preview'){
    const raw=string(url.searchParams.get('token')||'','Invitation token',{min:16,max:300});
    const inv=db.prepare('SELECT i.*,b.name batch_name FROM invitations i LEFT JOIN batches b ON b.id=i.batch_id WHERE i.token_hash=?').get(digest(raw));
    requireValue(inv,404,'Invitation not found.');
    requireValue(inv.revoked_at===null,410,'This invitation has been revoked.');
    requireValue(inv.accepted_at===null,409,'This invitation has already been accepted. Sign in instead.');
    requireValue(inv.expires_at>now,410,'This invitation has expired. Ask an administrator to resend it.');
    return response(200,{email:inv.email,name:inv.name,role:inv.role,batchId:inv.batch_id,batchName:inv.batch_name||null,expiresAt:inv.expires_at});
   }
   if(method==='POST'&&p==='/api/invitations/accept'){
    assertRateLimit('register',ip,now,10,'Too many registration attempts. Try again in 15 minutes.');
    const raw=string(body.token,'Invitation token',{min:16,max:300});
    const name=string(body.name,'Name',{min:1,max:200});
    const password=string(body.password,'Password',{min:12,max:128});
    const inv=db.prepare('SELECT * FROM invitations WHERE token_hash=?').get(digest(raw));
    requireValue(inv,404,'Invitation not found.');
    requireValue(inv.revoked_at===null,410,'This invitation has been revoked.');
    requireValue(inv.accepted_at===null,409,'This invitation has already been accepted. Sign in instead.');
    requireValue(inv.expires_at>now,410,'This invitation has expired. Ask an administrator to resend it.');
    requireValue(!db.prepare('SELECT 1 FROM users WHERE email=?').get(inv.email),409,'An account with this email already exists. Sign in instead.');
    const userId=randomUUID(),encoded=await hashPassword(password),session=token(),csrf=token();
    const created=transaction(db,()=>{
     const latest=db.prepare('SELECT * FROM invitations WHERE id=? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>?').get(inv.id,now);
     requireValue(latest,409,'This invitation is no longer active.');
     requireValue(!db.prepare('SELECT 1 FROM users WHERE email=?').get(latest.email),409,'An account with this email already exists. Sign in instead.');
     db.prepare('DELETE FROM sessions WHERE expires_at<?').run(now);
     db.prepare('INSERT INTO users(id,name,email,password_hash,role,email_verified,email_verified_at) VALUES(?,?,?,?,?,1,?)').run(userId,name,latest.email,encoded,latest.role,now);
     requireValue(db.prepare('UPDATE invitations SET accepted_at=?,accepted_user_id=? WHERE id=? AND accepted_at IS NULL AND revoked_at IS NULL').run(now,userId,latest.id).changes===1,409,'This invitation has already been accepted.');
     if(latest.batch_id&&db.prepare('SELECT 1 FROM batches WHERE id=?').get(latest.batch_id)){
      if(latest.role==='trainee')db.prepare('INSERT OR IGNORE INTO enrollments VALUES(?,?)').run(latest.batch_id,userId);
      else if(latest.role==='trainer')db.prepare('UPDATE batches SET trainer_id=? WHERE id=?').run(userId,latest.batch_id);
     }
     db.prepare('INSERT INTO sessions VALUES(?,?,?,?,?)').run(digest(session),userId,csrf,now+lifetime,now);
     db.prepare('INSERT INTO access_history VALUES(?,?,?,?,?,NULL)').run(digest(session),userId,now,now,now+lifetime);
     audit(db,{id:userId},'invitation.accepted','invitation',latest.id,{userId,role:latest.role,batchId:latest.batch_id});
     return db.prepare('SELECT * FROM users WHERE id=?').get(userId);
    });
    emitToAdmins(db,hub,'workspace.updated',{kind:'invitation.accepted',userId,invitationId:inv.id});
    if(inv.batch_id)emitToBatch(db,hub,inv.batch_id,'workspace.updated',{kind:'enrollment',batchId:inv.batch_id,userId});
    return response(201,{user:publicUser(created),csrf,justRegistered:true,role:created.role},{'Set-Cookie':cookie(session)});
   }
   if(method==='GET' && p.startsWith('/api/verify/')){const code=p.slice(12);const item=db.prepare('SELECT title,holder,issued,code FROM certificates WHERE code=? UNION ALL SELECT title,holder,issued,code FROM spatial_awards WHERE code=? UNION ALL SELECT c.title,u.name AS holder,sc.issued,sc.id AS code FROM study_certificates sc JOIN courses c ON c.id=sc.course_id JOIN users u ON u.id=sc.user_id WHERE sc.id=?').get(code,code,code);requireValue(item,404,'Unknown certificate.');return response(200,item);}
   if(method==='GET' && p==='/api/upcoming-batches')return response(200,db.prepare("SELECT name,starts_on FROM batches WHERE status='active' AND starts_on>=date('now') ORDER BY starts_on LIMIT 6").all());
   if(method==='POST'&&p==='/api/assistant/public'){assertRateLimit('assistant_public',ip,now,30,'Too many assistant questions. Try again shortly.');return response(200,await publicAssistantAnswer(db,body.question,now));}
   const rawCookie=(headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith('learnspace_session='))?.slice('learnspace_session='.length);
   const session=rawCookie&&db.prepare('SELECT * FROM sessions WHERE token_hash=? AND expires_at>?').get(digest(rawCookie),now);
   const user=session&&db.prepare('SELECT * FROM users WHERE id=? AND active=1').get(session.user_id);
   if(method==='POST'&&p==='/api/auth/verification/resend'){
    assertRateLimit('verify_ip',`ip:${ip}`,now,10,'Too many verification requests. Try again in 15 minutes.');
    let target=null;
    if(user){
     requireValue(headers['x-csrf-token']===session.csrf,403,'Your request could not be verified. Refresh and try again.');
     requireValue(!user.email_verified,409,'Your email address is already verified.');
     target=user;
    }else{
     const address=email(body.email);
     assertRateLimit('verify_addr',`addr:${ip}:${address}`,now,5,'Too many verification requests for this email. Try again in 15 minutes.');
     const candidate=db.prepare('SELECT * FROM users WHERE email=? AND active=1').get(address);
     if(candidate&&!candidate.email_verified)target=candidate;
    }
    if(target){
     const verifyToken=transaction(db,()=>{
      const tok=issueAuthToken(target.id,target.email,'verify_email',verifyLifetime,now);
      audit(db,target,'auth.verification_sent','user',target.id,{email:target.email});
      return tok;
     });
     const verifyUrl=`${resolveOrigin(headers)}/verify-email?token=${encodeURIComponent(verifyToken)}`;
     const delivery=await deliverEmail({to:target.email,template:'verify-email',vars:{name:target.name,url:verifyUrl},notifyAdmin:true});
     return response(200,{ok:true,sent:delivery.sent,status:delivery.status,message:delivery.sent?'Verification email sent. Check your inbox.':'Verification link created (configure SMTP, Resend, or SES to send external email).'});
    }
    return response(200,{ok:true,sent:false,message:'If an unverified account exists for that email, a verification link has been sent.'});
   }
   requireValue(user,401,'Please sign in to continue.');
   if(unsafe)requireValue(headers['x-csrf-token']===session.csrf,403,'Your request could not be verified. Refresh and try again.');
   db.prepare('INSERT INTO access_history VALUES(?,?,?,?,?,NULL) ON CONFLICT(session_key) DO UPDATE SET last_seen=excluded.last_seen').run(session.token_hash,user.id,session.created_at,now,session.expires_at);
   if(method==='GET'&&p==='/api/events')return {status:200,headers:{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'},sse:({req,res})=>hub.attach(req,res,user,session.token_hash)};
   if(method==='POST'&&p==='/api/assistant/lesson')return response(200,await lessonAnswer(db,user,body.question,now));
   if(p.startsWith('/api/study')){const result=studyRoute(db,user,method,p,body,now,hub);if(result)return response(200,result)}
   if(method==='GET'&&p==='/api/auth/me')return response(200,{user:publicUser(user),csrf:session.csrf});
   if(method==='POST'&&p==='/api/auth/logout'){audit(db,user,'auth.logout','user',user.id);db.prepare('UPDATE access_history SET ended=? WHERE session_key=?').run(now,session.token_hash);db.prepare('DELETE FROM sessions WHERE token_hash=?').run(session.token_hash);hub.revokeSession(session.token_hash);return response(200,{ok:true},{'Set-Cookie':cookie('',0)})}
   if(p==='/api/push')return response(200,pushRoute(db,user,method,body));
   if(p.startsWith('/api/tools/'))return response(200,await learningTools(db,user,p,url,body,method,hub,now));
   if(method==='POST'&&p==='/api/practical/debrief')return response(200,await debrief(db,user,body));
   if(p==='/api/practical'||p.startsWith('/api/practical/')){
    const result=practicalRoute(db,{user,method,path:p,body,now,url,realtime:hub});
    return response(result.status,result.body);
   }
   if(p.startsWith('/api/messaging')){const result=messagingRoute(db,{user,method,path:p,body,now,url,realtime:hub});if(result)return response(result.status,result.body);}
   if(p.startsWith('/api/media/')||p.endsWith('/playback')||p.endsWith('/watch')){const result=await mediaRoute(db,{user,method,path:p,body,now});if(result)return result.stream?{...response(result.status,result.body,result.headers),stream:result.stream}:response(result.status,result.body,result.headers);}
   if(method==='GET'&&p==='/api/workspace')return response(200,{...workspace(db,user,now),...(user.role==='admin'?{mailer:{provider:mail.provider,configured:mail.configured,requireVerifiedEmail}}:{})});
   if(method==='PUT'&&p==='/api/me/profile'){
    const name=body.name===undefined?user.name:string(body.name,'Full name');
    const avatar=body.avatarUrl===undefined?(user.avatar_url||''):avatarDataUrl(body.avatarUrl);
    const headline=body.headline===undefined?(user.headline||''):optionalString(body.headline,'Headline',{max:120});
    const bio=body.bio===undefined?(user.bio||''):optionalString(body.bio,'Bio',{max:600});
    const phone=body.phone===undefined?(user.phone||''):optionalPhone(body.phone);
    const location=body.location===undefined?(user.location||''):optionalString(body.location,'Location',{max:120});
    const timezone=body.timezone===undefined?(user.timezone||''):optionalString(body.timezone,'Timezone',{max:80});
    const department=body.department===undefined?(user.department||''):optionalString(body.department,'Department or track',{max:120});
    const learningGoals=body.learningGoals===undefined?(user.learning_goals||''):optionalString(body.learningGoals,'Focus and goals',{max:400});
    const skills=body.skills===undefined?(user.skills_json||'[]'):skillsList(body.skills);
    const linkedinUrl=body.linkedinUrl===undefined?(user.linkedin_url||''):optionalHttpUrl(body.linkedinUrl,'LinkedIn URL');
    const portfolioUrl=body.portfolioUrl===undefined?(user.portfolio_url||''):optionalHttpUrl(body.portfolioUrl,'Portfolio or GitHub URL');
    const changed=[];
    if(name!==user.name)changed.push('name');
    if(body.avatarUrl!==undefined&&avatar!==(user.avatar_url||''))changed.push('avatarUrl');
    for(const [k,next,prev] of [['headline',headline,user.headline||''],['bio',bio,user.bio||''],['phone',phone,user.phone||''],['location',location,user.location||''],['timezone',timezone,user.timezone||''],['department',department,user.department||''],['learningGoals',learningGoals,user.learning_goals||''],['skills',skills,user.skills_json||'[]'],['linkedinUrl',linkedinUrl,user.linkedin_url||''],['portfolioUrl',portfolioUrl,user.portfolio_url||'']]){
     if(next!==prev)changed.push(k);
    }
    transaction(db,()=>{
     db.prepare('UPDATE users SET name=?,avatar_url=?,headline=?,bio=?,phone=?,location=?,timezone=?,department=?,learning_goals=?,skills_json=?,linkedin_url=?,portfolio_url=?,profile_updated_at=? WHERE id=?').run(name,avatar,headline,bio,phone,location,timezone,department,learningGoals,skills,linkedinUrl,portfolioUrl,now,user.id);
     audit(db,user,'profile.updated','user',user.id,{nameChanged:name!==user.name,avatarUpdated:body.avatarUrl!==undefined,fieldsChanged:changed});
    });
    emitToLearnerStaff(db,hub,user.id,'workspace.updated',{kind:'user.profile',userId:user.id});
    if(user.role!=='trainee')hub.emitToAllAuthenticated('workspace.updated',{kind:'user.profile',userId:user.id});
    return response(200,{user:publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(user.id))});
   }
   if(method==='PUT'&&p==='/api/me/password'){
    const pwKey=`pw:${ip}:${user.id}`;
    assertRateLimit('password_change',pwKey,now,10,'Too many password attempts. Try again in 15 minutes.',false);
    const current=string(body.currentPassword,'Current password',{min:1,max:128});
    const next=string(body.newPassword,'New password',{min:12,max:128});
    if(!await verifyPassword(current,user.password_hash)){hitRateLimit('password_change',pwKey,now);throw new HttpError(401,'Current password is incorrect.')}
    requireValue(next!==current,400,'Choose a different new password.');
    clearRateLimit('password_change',pwKey);
    const encoded=await hashPassword(next);
    transaction(db,()=>{
     db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(encoded,user.id);
     db.prepare('UPDATE access_history SET ended=? WHERE user_id=? AND session_key<>? AND ended IS NULL').run(now,user.id,session.token_hash);
     db.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?').run(user.id,session.token_hash);
     audit(db,user,'auth.password_changed','user',user.id);
    });
    hub.revokeUserExcept(user.id,session.token_hash);
    return response(200,{ok:true,message:'Password updated. Other active sessions were signed out.'});
   }
   if(p.startsWith('/api/discussions')||/^\/api\/courses\/[^/]+\/discussions$/.test(p)){
    const result=discussionsRoute(db,{user,method,path:p,body,now,url,realtime:hub});
    if(result)return response(result.status,result.body);
   }
   if(p.startsWith('/api/me/')){const result=learnerRoute(db,{user,method,path:p,body,now});if(result)return response(result.status,result.body);}
   if (p.startsWith('/api/lab/')) {
    const result = labRoute(db, {user, method, url, body, now});
    if (result) {if(unsafe)emitToBatch(db,hub,body.batchId,'practical.updated',{kind:'lab',batchId:body.batchId});return response(result.status, result.body);}
   }
   const calendarMatch=p.match(/^\/api\/training\/sessions\/([^/]+)\/calendar\.ics$/);
   if(method==='GET'&&calendarMatch){const item=db.prepare('SELECT * FROM training_sessions WHERE id=?').get(calendarMatch[1]);requireValue(item,404,'Session not found.');batchAccess(db,user,item.batch_id);return response(200,sessionCalendar(item,now),{'Content-Type':'text/calendar; charset=utf-8','Content-Disposition':'attachment; filename="learnspace-session.ics"'});}
   if(p.startsWith('/api/training/')){const result=trainingRoute(db,{user,method,path:p,body,now,realtime:hub});if(result)return response(result.status,result.body);}

   if(method==='POST'&&p==='/api/users'){
    role(user,'admin');const name=string(body.name,'Name'),address=email(body.email),password=string(body.password,'Password',{min:12,max:128});
    requireValue(['admin','trainer','trainee'].includes(body.role),400,'Choose a valid role.');
    const id=randomUUID(),encoded=await hashPassword(password);transaction(db,()=>{db.prepare('INSERT INTO users(id,name,email,password_hash,role) VALUES(?,?,?,?,?)').run(id,name,address,encoded,body.role);audit(db,user,'user.created','user',id,{name,role:body.role})});emitToAdmins(db,hub,'workspace.updated',{kind:'user',userId:id});return response(201,{id});
   }
   if(method==='GET'&&p==='/api/invitations'){
    role(user,'admin');
    return response(200,{invitations:db.prepare('SELECT i.id,i.email,i.name,i.role,i.batch_id batchId,b.name batchName,u.name inviterName,i.expires_at expiresAt,i.accepted_at acceptedAt,i.revoked_at revokedAt,i.created_at createdAt FROM invitations i LEFT JOIN batches b ON b.id=i.batch_id LEFT JOIN users u ON u.id=i.invited_by ORDER BY i.created_at DESC LIMIT 100').all(),mailer:{provider:mail.provider,configured:mail.configured}});
   }
   if(method==='POST'&&p==='/api/invitations'){
    role(user,'admin');
    const address=email(body.email),name=string(body.name??'','Name',{min:0,max:200}),targetRole=body.role||'trainee';
    requireValue(['admin','trainer','trainee'].includes(targetRole),400,'Choose a valid role.');
    requireValue(!db.prepare('SELECT 1 FROM users WHERE email=?').get(address),409,'An account with this email already exists. Manage roles or enrollment from People & Batches.');
    const batchId=body.batchId?string(body.batchId,'Batch'):null;
    let batch=null;
    if(batchId){
     requireValue(targetRole!=='admin',400,'Batch assignment applies only to trainee or trainer invitations.');
     batch=db.prepare('SELECT * FROM batches WHERE id=?').get(batchId);
     requireValue(batch,404,'Batch not found.');
    }
    const id=randomUUID(),raw=token(),expiresAt=now+inviteLifetime;
    transaction(db,()=>{
     db.prepare('UPDATE invitations SET revoked_at=? WHERE email=? AND accepted_at IS NULL AND revoked_at IS NULL').run(now,address);
     db.prepare('INSERT INTO invitations(id,token_hash,email,name,role,batch_id,invited_by,expires_at,created_at) VALUES(?,?,?,?,?,?,?,?,?)').run(id,digest(raw),address,name,targetRole,batchId,user.id,expiresAt,now);
     audit(db,user,'invitation.created','invitation',id,{email:address,role:targetRole,batchId});
    });
    const invitePath=`/invite?token=${encodeURIComponent(raw)}`;
    const inviteUrl=`${resolveOrigin(headers)}${invitePath}`;
    const delivery=await deliverEmail({to:address,template:'invitation',vars:{name,role:targetRole,batchName:batch?.name||'',inviterName:user.name,url:inviteUrl},notifyAdmin:true});
    emitToAdmins(db,hub,'workspace.updated',{kind:'invitation',id});
    return response(201,{id,email:address,name,role:targetRole,batchId,batchName:batch?.name||null,expiresAt,invitePath,inviteUrl,emailSent:delivery.sent,emailStatus:delivery.status,emailProvider:delivery.provider,deliveryError:delivery.error});
   }
   let match;
   if(method==='POST'&&(match=p.match(/^\/api\/invitations\/([^/]+)\/resend$/))){
    role(user,'admin');
    const inv=db.prepare('SELECT i.*,b.name batch_name FROM invitations i LEFT JOIN batches b ON b.id=i.batch_id WHERE i.id=?').get(match[1]);
    requireValue(inv,404,'Invitation not found.');
    requireValue(inv.accepted_at===null,409,'This invitation has already been accepted.');
    requireValue(inv.revoked_at===null,409,'This invitation was revoked.');
    requireValue(!db.prepare('SELECT 1 FROM users WHERE email=?').get(inv.email),409,'An account with this email already exists.');
    const raw=token(),expiresAt=now+inviteLifetime;
    transaction(db,()=>{
     db.prepare('UPDATE invitations SET token_hash=?,expires_at=? WHERE id=?').run(digest(raw),expiresAt,inv.id);
     audit(db,user,'invitation.resent','invitation',inv.id,{email:inv.email});
    });
    const invitePath=`/invite?token=${encodeURIComponent(raw)}`;
    const inviteUrl=`${resolveOrigin(headers)}${invitePath}`;
    const delivery=await deliverEmail({to:inv.email,template:'invitation',vars:{name:inv.name,role:inv.role,batchName:inv.batch_name||'',inviterName:user.name,url:inviteUrl},notifyAdmin:true});
    emitToAdmins(db,hub,'workspace.updated',{kind:'invitation',id:inv.id});
    return response(200,{id:inv.id,email:inv.email,expiresAt,invitePath,inviteUrl,emailSent:delivery.sent,emailStatus:delivery.status,emailProvider:delivery.provider,deliveryError:delivery.error});
   }
   if(method==='DELETE'&&(match=p.match(/^\/api\/invitations\/([^/]+)$/))){
    role(user,'admin');
    const inv=db.prepare('SELECT * FROM invitations WHERE id=?').get(match[1]);
    requireValue(inv,404,'Invitation not found.');
    requireValue(inv.accepted_at===null,409,'Accepted invitations cannot be revoked.');
    transaction(db,()=>{
     db.prepare('UPDATE invitations SET revoked_at=COALESCE(revoked_at,?) WHERE id=?').run(now,inv.id);
     audit(db,user,'invitation.revoked','invitation',inv.id,{email:inv.email});
    });
    emitToAdmins(db,hub,'workspace.updated',{kind:'invitation',id:inv.id});
    return response(200,{ok:true});
   }
   if(method==='PATCH'&&(match=p.match(/^\/api\/users\/([^/]+)$/))){
    role(user,'admin');const target=db.prepare('SELECT * FROM users WHERE id=?').get(match[1]);requireValue(target,404,'User not found.');
    const active=body.active===undefined?target.active:(typeof body.active==='boolean'?Number(body.active):null);requireValue(active!==null,400,'Active must be true or false.');
    requireValue(body.role===undefined||body.role===target.role,400,'Roles are fixed after account creation. Create an account with the required role.');
    if(!active){requireValue(target.id!==user.id,400,'You cannot deactivate your own account.');if(target.role==='admin')requireValue(db.prepare("SELECT COUNT(*) n FROM users WHERE role='admin' AND active=1").get().n>1,409,'Keep at least one active administrator.');}
    const name=body.name===undefined?target.name:string(body.name,'Name');
    transaction(db,()=>{db.prepare('UPDATE users SET name=?,active=? WHERE id=?').run(name,active,target.id);if(!active)db.prepare('DELETE FROM sessions WHERE user_id=?').run(target.id);audit(db,user,'user.updated','user',target.id,{active:Boolean(active),name})});if(!active)hub.revokeUser(target.id);emitToAdmins(db,hub,'workspace.updated',{kind:'user',userId:target.id});return response(200,{ok:true});
   }
   if(method==='POST'&&(match=p.match(/^\/api\/users\/([^/]+)\/password$/))){
    role(user,'admin');requireValue(db.prepare('SELECT 1 FROM users WHERE id=?').get(match[1]),404,'User not found.');const password=await hashPassword(string(body.password,'Password',{min:12,max:128}));
    transaction(db,()=>{db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(password,match[1]);db.prepare('DELETE FROM sessions WHERE user_id=?').run(match[1]);audit(db,user,'password.reset','user',match[1])});hub.revokeUser(match[1]);return response(200,{ok:true});
   }
   if(method==='POST'&&p==='/api/batches'){
    role(user,'admin');const id=randomUUID(),name=string(body.name,'Batch name'),trainer=activeTrainer(body.trainerId??null),starts=date(body.startsOn,'Start date');
    transaction(db,()=>{db.prepare('INSERT INTO batches(id,name,trainer_id,starts_on) VALUES(?,?,?,?)').run(id,name,trainer,starts);audit(db,user,'batch.created','batch',id,{name})});emitToBatch(db,hub,id,'workspace.updated',{kind:'batch',batchId:id});hub.emitToAllAuthenticated('discovery.updated',{kind:'batch'});return response(201,{id});
   }
   if(method==='PATCH'&&(match=p.match(/^\/api\/batches\/([^/]+)$/))){
    role(user,'admin');const current=batchAccess(db,user,match[1]);const name=body.name===undefined?current.name:string(body.name,'Batch name'),trainer=body.trainerId===undefined?current.trainer_id:activeTrainer(body.trainerId),status=body.status??current.status;
    requireValue(['active','completed'].includes(status),400,'Invalid batch status.');transaction(db,()=>{db.prepare('UPDATE batches SET name=?,trainer_id=?,status=? WHERE id=?').run(name,trainer,status,current.id);audit(db,user,'batch.updated','batch',current.id,{name,trainer,status})});emitToBatch(db,hub,current.id,'workspace.updated',{kind:'batch',batchId:current.id});if(current.trainer_id&&current.trainer_id!==trainer)hub.emitToUsers([current.trainer_id],'workspace.updated',{kind:'batch',batchId:current.id});hub.emitToAllAuthenticated('discovery.updated',{kind:'batch'});return response(200,{ok:true});
   }
   if(method==='POST'&&(match=p.match(/^\/api\/batches\/([^/]+)\/enrollments$/))){
    role(user,'admin');batchAccess(db,user,match[1]);requireValue(typeof body.userId==='string',400,'Choose an active trainee.');const trainee=db.prepare("SELECT * FROM users WHERE id=? AND role='trainee' AND active=1").get(body.userId);requireValue(trainee,400,'Choose an active trainee.');
    transaction(db,()=>{db.prepare('INSERT OR IGNORE INTO enrollments VALUES(?,?)').run(match[1],trainee.id);audit(db,user,'trainee.enrolled','batch',match[1],{userId:trainee.id})});emitToBatch(db,hub,match[1],'workspace.updated',{kind:'enrollment',batchId:match[1],userId:trainee.id});return response(201,{ok:true});
   }
   if(method==='DELETE'&&(match=p.match(/^\/api\/batches\/([^/]+)\/enrollments\/([^/]+)$/))){
    role(user,'admin');batchAccess(db,user,match[1]);transaction(db,()=>{db.prepare('DELETE FROM enrollments WHERE batch_id=? AND user_id=?').run(match[1],match[2]);audit(db,user,'trainee.unenrolled','batch',match[1],{userId:match[2]})});emitToBatch(db,hub,match[1],'workspace.updated',{kind:'enrollment',batchId:match[1],userId:match[2]});hub.emitToUsers([match[2]],'workspace.updated',{kind:'enrollment',batchId:match[1]});return response(200,{ok:true});
   }
   if(method==='POST'&&(match=p.match(/^\/api\/batches\/([^/]+)\/courses$/))){
    role(user,'admin','trainer');batchAccess(db,user,match[1]);courseAccess(db,user,body.courseId,{edit:true});transaction(db,()=>{db.prepare('INSERT OR IGNORE INTO batch_courses VALUES(?,?)').run(match[1],body.courseId);audit(db,user,'course.assigned','batch',match[1],{courseId:body.courseId})});emitToBatch(db,hub,match[1],'workspace.updated',{kind:'course.assigned',batchId:match[1],courseId:body.courseId});hub.emitToAllAuthenticated('discovery.updated',{kind:'course'});return response(201,{ok:true});
   }
   if(method==='DELETE'&&(match=p.match(/^\/api\/batches\/([^/]+)\/courses\/([^/]+)$/))){
    role(user,'admin');batchAccess(db,user,match[1]);transaction(db,()=>{db.prepare('DELETE FROM batch_courses WHERE batch_id=? AND course_id=?').run(match[1],match[2]);audit(db,user,'course.unassigned','batch',match[1],{courseId:match[2]})});emitToBatch(db,hub,match[1],'workspace.updated',{kind:'course.unassigned',batchId:match[1],courseId:match[2]});hub.emitToAllAuthenticated('discovery.updated',{kind:'course'});return response(200,{ok:true});
   }
   if(method==='POST'&&p==='/api/courses'){
    role(user,'admin','trainer');const id=randomUUID(),title=string(body.title,'Course title'),category=string(body.category,'Category'),description=string(body.description,'Description',{max:3000}),color=body.color??'lime';
    requireValue(artwork[color],400,'Choose an available artwork style.');
    requireValue(body.published===undefined||typeof body.published==='boolean',400,'Published must be true or false.');
    transaction(db,()=>{db.prepare('INSERT INTO courses(id,owner_id,title,category,description,image,color,published) VALUES(?,?,?,?,?,?,?,?)').run(id,user.id,title,category,description,artwork[color],color,Number(Boolean(body.published)));addModules(id,body.modules);audit(db,user,'course.created','course',id,{title})});emitToCourse(db,hub,id,'workspace.updated',{kind:'course',courseId:id});if(body.published)hub.emitToAllAuthenticated('discovery.updated',{kind:'course'});return response(201,{id});
   }
   if(method==='PATCH'&&(match=p.match(/^\/api\/courses\/([^/]+)$/))){
    role(user,'admin','trainer');const course=courseAccess(db,user,match[1],{edit:true});requireValue(body.published===undefined||typeof body.published==='boolean',400,'Published must be true or false.');
    const title=body.title===undefined?course.title:string(body.title,'Course title'),description=body.description===undefined?course.description:string(body.description,'Description',{max:3000});
    transaction(db,()=>{db.prepare('UPDATE courses SET title=?,description=?,published=? WHERE id=?').run(title,description,body.published===undefined?course.published:Number(body.published),course.id);audit(db,user,'course.updated','course',course.id,{title,published:body.published??Boolean(course.published)})});emitToCourse(db,hub,course.id,'workspace.updated',{kind:'course',courseId:course.id});hub.emitToAllAuthenticated('discovery.updated',{kind:'course'});return response(200,{ok:true});
   }
   if(method==='PUT'&&(match=p.match(/^\/api\/lessons\/([^/]+)$/))){
    role(user,'admin','trainer');const lesson=db.prepare('SELECT l.*,m.course_id FROM lessons l JOIN modules m ON m.id=l.module_id WHERE l.id=?').get(match[1]);requireValue(lesson,404,'Lesson not found.');courseAccess(db,user,lesson.course_id,{edit:true});
    transaction(db,()=>{db.prepare('UPDATE lessons SET title=?,video_url=?,subtitle_url=?,content=? WHERE id=?').run(string(body.title,'Lesson title'),videoUrl(body.videoUrl),subtitleUrl(body.subtitleUrl),string(body.content??'','Lesson content',{min:0,max:30000}),lesson.id);audit(db,user,'lesson.updated','lesson',lesson.id)});emitToCourse(db,hub,lesson.course_id,'workspace.updated',{kind:'lesson',courseId:lesson.course_id});return response(200,{ok:true});
   }
   if(method==='POST'&&(match=p.match(/^\/api\/lessons\/([^/]+)\/complete$/))){
    role(user,'trainee');const lesson=db.prepare('SELECT l.id,m.course_id FROM lessons l JOIN modules m ON m.id=l.module_id WHERE l.id=?').get(match[1]);requireValue(lesson,404,'Lesson not found.');courseAccess(db,user,lesson.course_id);
    transaction(db,()=>{const lessons=db.prepare('SELECT l.id FROM lessons l JOIN modules m ON m.id=l.module_id WHERE m.course_id=? ORDER BY m.position,l.position').all(lesson.course_id);const completed=new Set(db.prepare('SELECT lesson_id FROM completions WHERE user_id=?').all(user.id).map(c=>c.lesson_id));if(!completed.has(lesson.id)&&db.prepare('SELECT video_url FROM lessons WHERE id=?').get(lesson.id).video_url){const credit=db.prepare('SELECT frontier,duration FROM watch_credit WHERE user_id=? AND lesson_id=?').get(user.id,lesson.id);requireValue(credit&&credit.duration>0&&credit.frontier>=credit.duration-0.05,409,'Watch the entire video before completing this lesson.');}const next=lessons.find(l=>!completed.has(l.id));requireValue(completed.has(lesson.id)||next?.id===lesson.id,409,'Complete the earlier lessons first.');db.prepare('INSERT OR IGNORE INTO completions(user_id,lesson_id) VALUES(?,?)').run(user.id,lesson.id);audit(db,user,'lesson.completed','lesson',lesson.id)});emitToLearnerStaff(db,hub,user.id,'workspace.updated',{kind:'lesson.completed',courseId:lesson.course_id});return response(200,{ok:true});
   }
   if(method==='PUT'&&(match=p.match(/^\/api\/lessons\/([^/]+)\/notes$/))){
    role(user,'trainee');const lesson=db.prepare('SELECT m.course_id FROM lessons l JOIN modules m ON m.id=l.module_id WHERE l.id=?').get(match[1]);requireValue(lesson,404,'Lesson not found.');courseAccess(db,user,lesson.course_id);const content=string(body.content??'','Notes',{min:0,max:30000});db.prepare('INSERT INTO notes(user_id,lesson_id,content) VALUES(?,?,?) ON CONFLICT(user_id,lesson_id) DO UPDATE SET content=excluded.content,updated_at=CURRENT_TIMESTAMP').run(user.id,match[1],content);return response(200,{ok:true});
   }
   if(method==='POST'&&(match=p.match(/^\/api\/lessons\/([^/]+)\/(explain|quiz|diagram)$/))){
    assertRateLimit('lesson_tutor',`tutor:${user.id}`,now,45,'Too many study tutor requests. Wait a few minutes and try again.');
    const handlers={explain:explainLesson,quiz:generatePracticeQuiz,diagram:generateLessonDiagram};
    return response(200,await handlers[match[2]](db,user,match[1],body));
   }
   if(method==='POST'&&p==='/api/assessments'){
    role(user,'admin','trainer');courseAccess(db,user,body.courseId,{edit:true});const title=string(body.title,'Assessment title'),pass=integer(body.passScore??60,'Pass score',0,100),qs=body.questions;
    requireValue(Array.isArray(qs)&&qs.length>=1&&qs.length<=50,400,'Add 1–50 questions.');const id=randomUUID();
    transaction(db,()=>{db.prepare('INSERT INTO assessments VALUES(?,?,?,?,?,?)').run(id,body.courseId,user.id,title,pass,Number(body.published===true));qs.forEach((q,i)=>{const prompt=string(q.prompt,'Question',{max:2000});requireValue(Array.isArray(q.options)&&q.options.length===4,400,'Each question needs four options.');const options=q.options.map(v=>string(v,'Answer option',{max:1000}));requireValue(new Set(options).size===4,400,'Answer options must be distinct.');db.prepare('INSERT INTO questions VALUES(?,?,?,?,?,?,?)').run(randomUUID(),id,i,prompt,JSON.stringify(options),integer(q.correctIndex,'Correct answer',0,3),string(q.explanation??'','Explanation',{min:0,max:3000}))});audit(db,user,'assessment.created','assessment',id,{title})});emitToCourse(db,hub,body.courseId,'workspace.updated',{kind:'assessment',courseId:body.courseId,id});return response(201,{id});
   }
   if(method==='PATCH'&&(match=p.match(/^\/api\/assessments\/([^/]+)$/))){
    role(user,'admin','trainer');const item=assessmentAccess(db,user,match[1],{edit:true});requireValue(typeof body.published==='boolean',400,'Published must be true or false.');transaction(db,()=>{db.prepare('UPDATE assessments SET published=? WHERE id=?').run(Number(body.published),item.id);audit(db,user,'assessment.publication','assessment',item.id,{published:body.published})});emitToCourse(db,hub,item.course_id,'workspace.updated',{kind:'assessment',courseId:item.course_id,id:item.id});return response(200,{ok:true});
   }
   if(method==='POST'&&(match=p.match(/^\/api\/assessments\/([^/]+)\/start$/))){
    role(user,'trainee');assessmentAccess(db,user,match[1]);let attempt=db.prepare('SELECT * FROM attempts WHERE assessment_id=? AND user_id=? AND submitted_at IS NULL').get(match[1],user.id);
    if(attempt&&now-attempt.started_at>2*3600000){db.prepare('DELETE FROM attempts WHERE id=?').run(attempt.id);attempt=null;}
    if(!attempt){const id=randomUUID();db.prepare('INSERT INTO attempts(id,assessment_id,user_id,started_at) VALUES(?,?,?,?)').run(id,match[1],user.id,now);attempt=db.prepare('SELECT * FROM attempts WHERE id=?').get(id);}
    const questions=db.prepare('SELECT id,prompt,options_json FROM questions WHERE assessment_id=? ORDER BY position').all(match[1]).map(q=>({id:q.id,prompt:q.prompt,options:JSON.parse(q.options_json)}));requireValue(questions.length,409,'This assessment has no questions.');
    return response(201,{id:attempt.id,startedAt:attempt.started_at,questions});
   }
   if((method==='GET'||method==='DELETE')&&(match=p.match(/^\/api\/attempts\/([^/]+)$/))){
    const attempt = db.prepare('SELECT * FROM attempts WHERE id=?').get(match[1]);
    requireValue(attempt, 404, 'Attempt not found.');
    const assessment = assessmentAccess(db, user, attempt.assessment_id);
    requireLearnerCourseAccess(db, user, attempt.user_id, assessment.course_id);
    if(method==='DELETE'){role(user,'trainee');requireValue(attempt.user_id===user.id,403,'This is not your attempt.');requireValue(attempt.submitted_at===null,409,'Submitted attempts cannot be removed.');db.prepare('DELETE FROM attempts WHERE id=?').run(attempt.id);return response(200,{ok:true})}
    requireValue(attempt.submitted_at!==null,409,'Submit the assessment before reviewing answers.');return response(200,serializeAttempt(db,attempt,{review:true}));
   }
   if(method==='POST'&&(match=p.match(/^\/api\/attempts\/([^/]+)\/submit$/))){
    role(user,'trainee');const attempt=db.prepare('SELECT * FROM attempts WHERE id=?').get(match[1]);requireValue(attempt,404,'Attempt not found.');requireValue(attempt.user_id===user.id,403,'This is not your attempt.');assessmentAccess(db,user,attempt.assessment_id);requireValue(attempt.submitted_at===null,409,'This attempt is already submitted.');requireValue(now-attempt.started_at<=2*3600000,409,'This attempt expired. Start a new attempt.');
    const qs=db.prepare('SELECT * FROM questions WHERE assessment_id=? ORDER BY position').all(attempt.assessment_id);requireValue(Array.isArray(body.answers)&&body.answers.length===qs.length,400,'Answer every question.');body.answers.forEach(a=>integer(a,'Answer',0,3));
    const correct=qs.reduce((n,q,i)=>n+Number(body.answers[i]===q.correct_index),0),score=Math.round(correct/qs.length*10000)/100;
    transaction(db,()=>{db.prepare('UPDATE attempts SET submitted_at=?,score=?,errors=?,seconds=?,answers_json=?,correct=?,total=? WHERE id=? AND submitted_at IS NULL').run(now,score,qs.length-correct,Math.max(1,Math.round((now-attempt.started_at)/1000)),JSON.stringify(body.answers),correct,qs.length,attempt.id);audit(db,user,'assessment.submitted','attempt',attempt.id,{score})});emitToLearnerStaff(db,hub,user.id,'workspace.updated',{kind:'attempt.submitted',attemptId:attempt.id});return response(200,serializeAttempt(db,db.prepare('SELECT * FROM attempts WHERE id=?').get(attempt.id),{review:true}));
   }
   if(method==='POST'&&p==='/api/assignments'){
    role(user,'admin','trainer');courseAccess(db,user,body.courseId,{edit:true});const id=randomUUID(),title=string(body.title,'Assignment title'),brief=string(body.brief,'Brief',{max:30000}),due=date(body.dueOn,'Due date'),max=integer(body.maxScore??100,'Maximum score',1,1000);
    transaction(db,()=>{db.prepare('INSERT INTO assignments(id,course_id,owner_id,title,brief,due_on,max_score) VALUES(?,?,?,?,?,?,?)').run(id,body.courseId,user.id,title,brief,due,max);audit(db,user,'assignment.created','assignment',id,{title})});emitToCourse(db,hub,body.courseId,'workspace.updated',{kind:'assignment',courseId:body.courseId,id});return response(201,{id});
   }
   if(method==='PUT'&&(match=p.match(/^\/api\/assignments\/([^/]+)\/submission$/))){
    role(user,'trainee');assignmentAccess(db,user,match[1]);const existing=db.prepare('SELECT * FROM submissions WHERE assignment_id=? AND user_id=?').get(match[1],user.id);requireValue(existing?.score==null,409,'A graded submission cannot be edited.');
    const text=string(body.response??'','Response',{min:0,max:30000});let file=body.removeAttachment?null:existing?.file_data??null,name=body.removeAttachment?null:existing?.file_name??null,type=body.removeAttachment?null:existing?.file_type??null;
    if(body.file){name=string(body.file.name,'Filename',{max:180});requireValue(!/[\r\n\\/]/.test(name)&&/\.(pdf|txt|doc|docx|csv|xlsx|png|jpe?g)$/i.test(name),400,'Unsupported filename or file type.');const base64=body.file.base64;requireValue(typeof base64==='string'&&base64.length<=13981016&&/^[A-Za-z0-9+/]*={0,2}$/.test(base64),400,'Invalid attachment.');file=Buffer.from(base64,'base64');requireValue(file.length>0&&file.length<=10*1024*1024,400,'Choose a file of at most 10 MB.');type='application/octet-stream';}
    requireValue(text||file,400,'Add a response or attach your work.');const id=existing?.id??randomUUID();transaction(db,()=>{db.prepare('INSERT INTO submissions(id,assignment_id,user_id,response,file_name,file_type,file_data) VALUES(?,?,?,?,?,?,?) ON CONFLICT(assignment_id,user_id) DO UPDATE SET response=excluded.response,file_name=excluded.file_name,file_type=excluded.file_type,file_data=excluded.file_data,submitted_at=CURRENT_TIMESTAMP').run(id,match[1],user.id,text,name,type,file);audit(db,user,'assignment.submitted','submission',id)});emitToLearnerStaff(db,hub,user.id,'workspace.updated',{kind:'submission',id});return response(200,{id});
   }
   if(method==='POST'&&(match=p.match(/^\/api\/submissions\/([^/]+)\/grade$/))){
    role(user,'admin','trainer');const submission=submissionAccess(db,user,match[1]),assignment=assignmentAccess(db,user,submission.assignment_id);requireValue(typeof body.score==='number'&&Number.isFinite(body.score)&&body.score>=0&&body.score<=assignment.max_score,400,`Score must be between 0 and ${assignment.max_score}.`);const feedback=string(body.feedback??'','Feedback',{min:0,max:10000});
    transaction(db,()=>{db.prepare('UPDATE submissions SET score=?,feedback=?,graded_by=?,graded_at=CURRENT_TIMESTAMP WHERE id=?').run(body.score,feedback,user.id,submission.id);audit(db,user,'submission.graded','submission',submission.id,{score:body.score})});emitToLearnerStaff(db,hub,submission.user_id,'workspace.updated',{kind:'submission.graded',id:submission.id});void notifyUsers(db,[submission.user_id],{title:'Assignment graded',body:`${assignment.title}: ${body.score}/${assignment.max_score}`});return response(200,{ok:true});
   }
   if(method==='GET'&&(match=p.match(/^\/api\/submissions\/([^/]+)\/file$/))){
    const item=submissionAccess(db,user,match[1]);requireValue(item.file_data,404,'No attachment found.');return response(200,Buffer.from(item.file_data),{'Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename*=UTF-8''${encodeURIComponent(item.file_name)}`});
   }
   if(method==='GET'&&p==='/api/me/progress'){role(user,'trainee');return response(200,progressDetail(db,user,user.id,now));}
   if(method==='GET'&&(match=p.match(/^\/api\/learners\/([^/]+)\/progress$/))){role(user,'admin','trainer');return response(200,progressDetail(db,user,match[1],now));}
   if(method==='GET'&&['/api/reports/attempts.csv','/api/me/attempts.csv'].includes(p)){
    const own=p==='/api/me/attempts.csv';role(user,...(own?['trainee']:['admin','trainer']));const data=workspace(db,user),batchId=own?null:url.searchParams.get('batchId');let rows=data.attempts;if(batchId){const batch=batchAccess(db,user,batchId);const memberIds=db.prepare('SELECT user_id FROM enrollments WHERE batch_id=?').all(batch.id).map(e=>e.user_id),courseIds=db.prepare('SELECT course_id FROM batch_courses WHERE batch_id=?').all(batch.id).map(c=>c.course_id);rows=rows.filter(a=>memberIds.includes(a.userId)&&courseIds.includes(a.courseId));}
    const userId=own?user.id:url.searchParams.get('userId'),assessmentId=url.searchParams.get('assessmentId');
    if(userId){learnerAccess(db,user,userId);rows=rows.filter(a=>a.userId===userId);}
    if(assessmentId){assessmentAccess(db,user,assessmentId);rows=rows.filter(a=>a.assessmentId===assessmentId);}
    const courseId=url.searchParams.get('courseId'),from=url.searchParams.get('from'),to=url.searchParams.get('to');
    if(courseId){courseAccess(db,user,courseId);rows=rows.filter(a=>a.courseId===courseId);}
    if(from){date(from,'From date');rows=rows.filter(a=>a.submittedAt>=Date.parse(from+'T00:00:00.000Z'));}
    if(to){date(to,'To date');rows=rows.filter(a=>a.submittedAt<Date.parse(to+'T00:00:00.000Z')+86400000);}
    requireValue(!from||!to||from<=to,400,'The from date must be on or before the to date.');
    const query=(url.searchParams.get('q')||'').toLowerCase();if(query)rows=rows.filter(a=>`${a.name} ${a.title}`.toLowerCase().includes(query));
    return response(200,csv([['Trainee','Assessment','Score (%)','Errors','Seconds','Submitted at'],...rows.map(a=>[a.name||user.name,a.title,a.score,a.errors,a.seconds,new Date(a.submittedAt).toISOString()])]),{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="training-attempts.csv"'});
   }
   throw new HttpError(404,'API route not found.');
  }catch(error){
   if(error instanceof HttpError)return response(error.status,{error:error.message});
   if(/UNIQUE constraint failed/.test(error.message))return response(409,{error:'A record with these details already exists.'});
   if(/FOREIGN KEY constraint failed/.test(error.message))return response(400,{error:'A referenced record does not exist.'});
   void metrics.captureError(error,{requestId:headers['x-request-id']||'',method,path:String(path||'').split('?')[0],status:500});return response(500,{error:'The request could not be completed.'});
  }
 };
 dispatch.realtime=hub;
 dispatch.telemetry=metrics;
 return dispatch;
}

