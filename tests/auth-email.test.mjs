import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import http from 'node:http';
import {connectDatabase} from '../server/db.mjs';
import {seedDemo,demoPassword} from '../server/seed.mjs';
import {createApi} from '../server/api.mjs';
import {createHttpServer} from '../server/index.mjs';
import {createMailer} from '../server/mailer.mjs';

async function emailFixture({requireVerifiedEmail=false,mailerEnv={EMAIL_LOG:'false'}}={}){
 const db=connectDatabase(':memory:');
 await seedDemo(db);
 let now=Date.now();
 const outbox=[];
 const mailer=createMailer(mailerEnv,{outbox,clock:()=>now});
 const dispatch=createApi(db,{clock:()=>now,appOrigin:'https://tap.example',mailer,requireVerifiedEmail});
 const call=(who,method,path,body={})=>dispatch({method,path,body,headers:who??{},ip:'198.51.100.1'});
 async function login(email,password=demoPassword){
  const r=await call({'content-type':'application/json'},'POST','/api/auth/login',{email,password});
  assert.equal(r.status,200);
  return {'content-type':'application/json',cookie:r.headers['Set-Cookie'].split(';')[0],'x-csrf-token':r.body.csrf};
 }
 const admin=await login('admin@learnspace.local');
 const trainer=await login('trainer@learnspace.local');
 return {db,dispatch,outbox,mailer,call,login,admin,trainer,advance:ms=>{now+=ms}};
}

function tokenFromEmail(entry){
 const u=new URL(entry.vars.url);
 return u.searchParams.get('token');
}

test('self-registration sends verification email, verifies token once, and handles expiration/resend',async()=>{
 const f=await emailFixture();
 try{
  const reg=await f.call({'content-type':'application/json'},'POST','/api/auth/register',{name:'Elena Novak',email:'elena@example.com',password:'StrongTrainee2026!'});
  assert.equal(reg.status,201);
  assert.equal(reg.body.user.emailVerified,false);
  assert.equal(f.outbox.length,1);
  assert.equal(f.outbox[0].template,'verify-email');
  assert.ok(f.outbox[0].vars.url.startsWith('https://tap.example/verify-email?token='));
  const tok1=tokenFromEmail(f.outbox[0]);

  // Resend fresh token while logged in with an active session
  const auth={'content-type':'application/json',cookie:reg.headers['Set-Cookie'].split(';')[0],'x-csrf-token':reg.body.csrf};
  const resent=await f.call(auth,'POST','/api/auth/verification/resend',{});
  assert.equal(resent.status,200);
  assert.equal(f.outbox.length,2);
  const tok2=tokenFromEmail(f.outbox[1]);
  assert.notEqual(tok1,tok2);

  // Old unused token is invalidated once new token is issued
  assert.equal((await f.call({'content-type':'application/json'},'POST','/api/auth/verify-email',{token:tok1})).status,400);

  // Expire tok2 after 25h, resend via email cleanly, then verify
  f.advance(25*3600000);
  assert.equal((await f.call({'content-type':'application/json'},'POST','/api/auth/verify-email',{token:tok2})).status,410);
  const resentAfterExpiry=await f.call({'content-type':'application/json'},'POST','/api/auth/verification/resend',{email:'elena@example.com'});
  assert.equal(resentAfterExpiry.status,200);
  assert.equal(f.outbox.length,3);
  const tok3=tokenFromEmail(f.outbox[2]);

  // Verify with fresh token succeeds and refuses replay
  const verified=await f.call({'content-type':'application/json'},'POST','/api/auth/verify-email',{token:tok3});
  assert.equal(verified.status,200);
  assert.equal((await f.call({'content-type':'application/json'},'POST','/api/auth/verify-email',{token:tok3})).status,409);
  const relogin=await f.login('elena@example.com','StrongTrainee2026!');
  assert.equal((await f.call(relogin,'GET','/api/auth/me')).body.user.emailVerified,true);
  assert.equal((await f.call(relogin,'POST','/api/auth/verification/resend',{})).status,409);
 }finally{f.db.close()}
});

test('strict REQUIRE_VERIFIED_EMAIL blocks login until verified and supports unauthenticated resend',async()=>{
 const f=await emailFixture({requireVerifiedEmail:true});
 try{
  const reg=await f.call({'content-type':'application/json'},'POST','/api/auth/register',{name:'Strict Learner',email:'strict@example.com',password:'StrongTrainee2026!'});
  assert.equal(reg.status,201);
  assert.equal(reg.body.verificationRequired,true);
  assert.equal(reg.headers['Set-Cookie'],undefined);

  const denied=await f.call({'content-type':'application/json'},'POST','/api/auth/login',{email:'strict@example.com',password:'StrongTrainee2026!'});
  assert.equal(denied.status,403);
  assert.equal(denied.body.code,'EMAIL_NOT_VERIFIED');

  // Signed-out resend for unverified user
  const resend=await f.call({'content-type':'application/json'},'POST','/api/auth/verification/resend',{email:'strict@example.com'});
  assert.equal(resend.status,200);
  assert.equal(f.outbox.length,2);

  // Generic response even for unknown email (no enumeration)
  assert.equal((await f.call({'content-type':'application/json'},'POST','/api/auth/verification/resend',{email:'missing@example.com'})).status,200);
  assert.equal(f.outbox.length,2);

  const tok=tokenFromEmail(f.outbox[1]);
  assert.equal((await f.call({'content-type':'application/json'},'POST','/api/auth/verify-email',{token:tok})).status,200);

  const ok=await f.call({'content-type':'application/json'},'POST','/api/auth/login',{email:'strict@example.com',password:'StrongTrainee2026!'});
  assert.equal(ok.status,200);
  assert.equal(ok.body.user.emailVerified,true);
 }finally{f.db.close()}
});

test('self-service password reset sends expiring single-use link, updates hash and revokes existing sessions',async()=>{
 const f=await emailFixture();
 const server=createHttpServer(f.dispatch);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const baseUrl=`http://127.0.0.1:${server.address().port}`;
 try{
  // Unknown account never queues email and returns non-enumerating 200
  const unknown=await f.call({'content-type':'application/json'},'POST','/api/auth/forgot-password',{email:'nobody@example.com'});
  assert.equal(unknown.status,200);
  assert.equal(f.outbox.length,0);

  // Known trainee active session + SSE stream
  const session=await f.login('trainee@learnspace.local');
  const controller=new AbortController();
  const sseRes=await fetch(`${baseUrl}/api/events`,{headers:{cookie:session.cookie},signal:controller.signal});
  assert.equal(sseRes.status,200);

  const forgot=await f.call({'content-type':'application/json'},'POST','/api/auth/forgot-password',{email:'TRAINEE@learnspace.local'});
  assert.equal(forgot.status,200);
  assert.equal(f.outbox.length,1);
  assert.equal(f.outbox[0].template,'password-reset');
  const resetTok=tokenFromEmail(f.outbox[0]);

  const check=await f.call(null,'GET',`/api/auth/reset-password/validate?token=${encodeURIComponent(resetTok)}`);
  assert.equal(check.status,200);
  assert.equal(check.body.valid,true);

  const done=await f.call({'content-type':'application/json'},'POST','/api/auth/reset-password',{token:resetTok,password:'BrandNewSecret2026!'});
  assert.equal(done.status,200);

  // Single-use enforced & prior session revoked
  assert.equal((await f.call({'content-type':'application/json'},'POST','/api/auth/reset-password',{token:resetTok,password:'AnotherSecret2026!'})).status,409);
  assert.equal((await f.call(session,'GET','/api/auth/me')).status,401);

  const text=await sseRes.text();
  assert.match(text,/event:\s*session\.revoked/);
  controller.abort();

  // Old password rejected, new password works
  assert.equal((await f.call({'content-type':'application/json'},'POST','/api/auth/login',{email:'trainee@learnspace.local',password:demoPassword})).status,401);
  await f.login('trainee@learnspace.local','BrandNewSecret2026!');

  // Expired reset link rejected
  assert.equal((await f.call({'content-type':'application/json'},'POST','/api/auth/forgot-password',{email:'trainee@learnspace.local'})).status,200);
  const expTok=tokenFromEmail(f.outbox[1]);
  f.advance(61*60000);
  assert.equal((await f.call(null,'GET',`/api/auth/reset-password/validate?token=${encodeURIComponent(expTok)}`)).status,410);
  assert.equal((await f.call({'content-type':'application/json'},'POST','/api/auth/reset-password',{token:expTok,password:'TooLateSecret2026!'})).status,410);
 }finally{
  await new Promise(resolve=>server.close(resolve));
  f.db.close();
 }
});

test('admin invitations create, resend, revoke and enroll invited staff and cohort learners',async()=>{
 const f=await emailFixture();
 try{
  // Non-admins refused
  assert.equal((await f.call(f.trainer,'POST','/api/invitations',{email:'nope@example.com',role:'trainee'})).status,403);

  // Invite a trainee directly into december cohort
  const traineeInv=await f.call(f.admin,'POST','/api/invitations',{email:'cohort.joiner@example.com',name:'Cohort Joiner',role:'trainee',batchId:'december'});
  assert.equal(traineeInv.status,201);
  assert.ok(traineeInv.body.inviteUrl.includes('/invite?token='));
  assert.equal(f.outbox.length,1);
  assert.equal(f.outbox[0].template,'invitation');
  const tok1=tokenFromEmail(f.outbox[0]);

  // Resend invalidates tok1 and issues tok2
  const resent=await f.call(f.admin,'POST',`/api/invitations/${traineeInv.body.id}/resend`,{});
  assert.equal(resent.status,200);
  assert.equal((await f.call(null,'GET',`/api/invitations/preview?token=${encodeURIComponent(tok1)}`)).status,404);
  const tok2=new URL(resent.body.inviteUrl).searchParams.get('token');
  const preview=await f.call(null,'GET',`/api/invitations/preview?token=${encodeURIComponent(tok2)}`);
  assert.equal(preview.status,200);
  assert.equal(preview.body.role,'trainee');
  assert.equal(preview.body.batchName,'December cohort');

  // Accept invite creates verified user, enrolls in cohort, and signs in
  const accepted=await f.call({'content-type':'application/json'},'POST','/api/invitations/accept',{token:tok2,name:'Cohort Joiner',password:'InvitedUser2026!'});
  assert.equal(accepted.status,201);
  assert.equal(accepted.body.user.emailVerified,true);
  assert.equal(accepted.body.user.role,'trainee');
  const wsAuth={'content-type':'application/json',cookie:accepted.headers['Set-Cookie'].split(';')[0]};
  const ws=await f.call(wsAuth,'GET','/api/workspace');
  assert.equal(ws.body.batches[0].id,'december');
  assert.ok(ws.body.courses.length>0);

  // Replay fails
  assert.equal((await f.call({'content-type':'application/json'},'POST','/api/invitations/accept',{token:tok2,name:'Replay',password:'InvitedUser2026!'})).status,409);

  // Invite a staff trainer assigned to a new batch, then test revoke on another invite
  const batch=await f.call(f.admin,'POST','/api/batches',{name:'Coach Cohort',trainerId:null,startsOn:'2028-05-01'});
  const staffInv=await f.call(f.admin,'POST','/api/invitations',{email:'new.trainer@example.com',role:'trainer',batchId:batch.body.id});
  assert.equal(staffInv.status,201);
  const staffTok=new URL(staffInv.body.inviteUrl).searchParams.get('token');
  const staffAccepted=await f.call({'content-type':'application/json'},'POST','/api/invitations/accept',{token:staffTok,name:'New Trainer',password:'TrainerPass2026!'});
  assert.equal(staffAccepted.status,201);
  assert.equal(staffAccepted.body.user.role,'trainer');
  const staffWs=await f.call({'content-type':'application/json',cookie:staffAccepted.headers['Set-Cookie'].split(';')[0]},'GET','/api/workspace');
  assert.equal(staffWs.body.batches[0].id,batch.body.id);

  // Revoke flow
  const revInv=await f.call(f.admin,'POST','/api/invitations',{email:'revoked@example.com',role:'admin'});
  assert.equal(revInv.status,201);
  const revTok=new URL(revInv.body.inviteUrl).searchParams.get('token');
  assert.equal((await f.call(f.admin,'DELETE',`/api/invitations/${revInv.body.id}`,{})).status,200);
  assert.equal((await f.call(null,'GET',`/api/invitations/preview?token=${encodeURIComponent(revTok)}`)).status,410);
 }finally{f.db.close()}
});

test('transactional mailer delivers over real SMTP, Resend HTTP, and signed AWS SES v2 HTTP',async()=>{
 // 1. SMTP server verification (AUTH PLAIN + CRLF dot stuffing + header sanitization)
 const smtpLog={commands:[],data:''};
 const smtpServer=net.createServer(socket=>{
  socket.write('220 mock.smtp.local ESMTP\r\n');
  let readingData=false,buf='';
  socket.on('data',chunk=>{
   buf+=chunk.toString('utf8');
   while(true){
    if(readingData){
     const end=buf.indexOf('\r\n.\r\n');
     if(end===-1)break;
     smtpLog.data=buf.slice(0,end);
     buf=buf.slice(end+5);
     readingData=false;
     socket.write('250 2.0.0 Ok\r\n');
    }else{
     const nl=buf.indexOf('\r\n');
     if(nl===-1)break;
     const line=buf.slice(0,nl);
     buf=buf.slice(nl+2);
     smtpLog.commands.push(line);
     if(line.startsWith('EHLO'))socket.write('250-mock.smtp.local\r\n250 AUTH PLAIN\r\n');
     else if(line.startsWith('AUTH PLAIN'))socket.write('235 Authentication succeeded\r\n');
     else if(line.startsWith('MAIL FROM:'))socket.write('250 Ok\r\n');
     else if(line.startsWith('RCPT TO:'))socket.write('250 Ok\r\n');
     else if(line==='DATA'){readingData=true;socket.write('354 End data with <CR><LF>.<CR><LF>\r\n')}
     else if(line==='QUIT'){socket.write('221 Bye\r\n');socket.end()}
     else socket.write('500 Unknown command\r\n');
    }
   }
  });
 });
 await new Promise(resolve=>smtpServer.listen(0,'127.0.0.1',resolve));

 // 2. Resend + AWS SES HTTP server mock
 const requests=[];
 const httpServer=http.createServer((req,res)=>{
  const chunks=[];
  req.on('data',c=>chunks.push(c));
  req.on('end',()=>{
   requests.push({url:req.url,headers:req.headers,body:JSON.parse(Buffer.concat(chunks).toString('utf8'))});
   res.writeHead(200,{'Content-Type':'application/json'});
   res.end(JSON.stringify({id:'ok-1'}));
  });
 });
 await new Promise(resolve=>httpServer.listen(0,'127.0.0.1',resolve));
 const httpBase=`http://127.0.0.1:${httpServer.address().port}`;

 try{
  const smtpMailer=createMailer({
   EMAIL_PROVIDER:'smtp',
   SMTP_HOST:'127.0.0.1',
   SMTP_PORT:String(smtpServer.address().port),
   SMTP_SECURE:'false',
   SMTP_USER:'tap-smtp',
   SMTP_PASS:'secret-pass',
   EMAIL_FROM:'TAP Team <noreply@tap.example>'
  });
  const smtpRes=await smtpMailer.send({to:'user@example.com',template:'password-reset',vars:{name:'A&B <Script>',url:'https://tap.example/reset-password?token=abc'}});
  assert.equal(smtpRes.status,'sent');
  assert.equal(smtpRes.provider,'smtp');
  assert.ok(smtpLog.commands.some(c=>c.startsWith('AUTH PLAIN ')));
  assert.ok(smtpLog.commands.includes('MAIL FROM:<noreply@tap.example>'));
  assert.ok(smtpLog.commands.includes('RCPT TO:<user@example.com>'));
  assert.ok(smtpLog.data.includes('&lt;Script&gt;'));
  assert.ok(smtpLog.data.includes('https://tap.example/reset-password?token=abc'));

  const resendMailer=createMailer({EMAIL_PROVIDER:'resend',RESEND_API_KEY:'re_test_123',RESEND_BASE_URL:httpBase,EMAIL_FROM:'TAP <no-reply@tap.example>'});
  await resendMailer.send({to:'alice@example.com',template:'verify-email',vars:{name:'Alice',url:'https://tap.example/verify-email?token=xyz'}});
  assert.equal(requests[0].url,'/emails');
  assert.equal(requests[0].headers.authorization,'Bearer re_test_123');
  assert.deepEqual(requests[0].body.to,['alice@example.com']);

  const sesMailer=createMailer({
   EMAIL_PROVIDER:'ses',
   AWS_ACCESS_KEY_ID:'AKIAIOSFODNN7EXAMPLE',
   AWS_SECRET_ACCESS_KEY:'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
   SES_REGION:'ap-south-1',
   SES_ENDPOINT:`${httpBase}/v2/email/outbound-emails`,
   EMAIL_FROM:'no-reply@tap.example'
  });
  await sesMailer.send({to:'bob@example.com',template:'invitation',vars:{name:'Bob',role:'trainer',batchName:'Fall Cohort',inviterName:'Morgan',url:'https://tap.example/invite?token=inv'}});
  assert.equal(requests[1].url,'/v2/email/outbound-emails');
  assert.match(requests[1].headers.authorization,/^AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE\/\d{8}\/ap-south-1\/ses\/aws4_request/);
  assert.ok(requests[1].headers['x-amz-date']);
  assert.ok(requests[1].headers['x-amz-content-sha256']);
  assert.equal(requests[1].body.FromEmailAddress,'no-reply@tap.example');
  assert.deepEqual(requests[1].body.Destination.ToAddresses,['bob@example.com']);

  // 3. Google Apps Script / HTTPS webhook mock (follows 302 POST->GET echo, checks secret & HTML error)
  const hookServer=http.createServer((req,res)=>{
   if(req.url==='/exec'&&req.method==='POST'){
    const chunks=[];
    req.on('data',c=>chunks.push(c));
    req.on('end',()=>{
     requests.push({url:req.url,headers:req.headers,body:JSON.parse(Buffer.concat(chunks).toString('utf8'))});
     res.writeHead(302,{Location:`/echo?status=ok`});
     res.end();
    });
    return;
   }
   if(req.url==='/echo?status=ok'){
    res.writeHead(200,{'Content-Type':'application/json'});
    res.end(JSON.stringify({ok:true}));
    return;
   }
   if(req.url==='/rejected'){
    res.writeHead(200,{'Content-Type':'application/json'});
    res.end(JSON.stringify({ok:false,error:'Invalid webhook secret'}));
    return;
   }
   res.writeHead(200,{'Content-Type':'text/html'});
   res.end('<html><body>Sign in to Google</body></html>');
  });
  await new Promise(resolve=>hookServer.listen(0,'127.0.0.1',resolve));
  const hookBase=`http://127.0.0.1:${hookServer.address().port}`;
  try{
   const hookMailer=createMailer({EMAIL_WEBHOOK_URL:`${hookBase}/exec`,EMAIL_WEBHOOK_SECRET:'apps-secret-42',EMAIL_FROM:'TAP <no-reply@tap.example>'});
   assert.equal(hookMailer.provider,'webhook');
   assert.equal(hookMailer.configured,true);
   const hookRes=await hookMailer.send({to:'claire@example.com',template:'verify-email',vars:{name:'Claire',url:'https://tap.example/verify-email?token=tok99'}});
   assert.equal(hookRes.status,'sent');
   assert.equal(hookRes.provider,'webhook');
   assert.equal(requests[2].headers['x-mailer-secret'],'apps-secret-42');
   assert.equal(requests[2].body.secret,'apps-secret-42');
   assert.equal(requests[2].body.to,'claire@example.com');
   assert.ok(requests[2].body.html.includes('https://tap.example/verify-email?token=tok99'));

   await assert.rejects(
    createMailer({EMAIL_PROVIDER:'apps-script',EMAIL_WEBHOOK_URL:`${hookBase}/rejected`}).send({to:'x@example.com',template:'verify-email',vars:{url:'https://tap.example/v'}}),
    /Invalid webhook secret/
   );
   await assert.rejects(
    createMailer({EMAIL_PROVIDER:'webhook',EMAIL_WEBHOOK_URL:`${hookBase}/html-login`}).send({to:'x@example.com',template:'verify-email',vars:{url:'https://tap.example/v'}}),
    /non-JSON response/
   );
  }finally{
   await new Promise(resolve=>hookServer.close(resolve));
  }
 }finally{
  await new Promise(resolve=>smtpServer.close(resolve));
  await new Promise(resolve=>httpServer.close(resolve));
 }
});
