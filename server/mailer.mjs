import net from 'node:net';
import tls from 'node:tls';
import {createHash,createHmac,randomUUID} from 'node:crypto';

const stripCtl=value=>String(value??'').replace(/[\r\n\0]+/g,' ').trim();
const escapeHtml=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const sha256Hex=value=>createHash('sha256').update(value).digest('hex');
const hmac=(key,value)=>createHmac('sha256',key).update(value).digest();

function extractAddress(fromHeader){
 const clean=stripCtl(fromHeader);
 const match=clean.match(/<([^<>\s]+@[^<>\s]+)>/);
 return (match?match[1]:clean).trim();
}

export function resolveMailerConfig(env=process.env){
 let explicit=(env.EMAIL_PROVIDER||'').trim().toLowerCase();
 if(explicit==='apps-script'||explicit==='apps_script'||explicit==='appsscript')explicit='webhook';
 const from=stripCtl(env.EMAIL_FROM||'TAP Training <no-reply@learnspace.local>');
 let provider=explicit;
 if(!provider){
  if(env.RESEND_API_KEY)provider='resend';
  else if(env.AWS_ACCESS_KEY_ID&&env.AWS_SECRET_ACCESS_KEY&&(env.SES_REGION||env.AWS_SES_REGION||env.AWS_REGION))provider='ses';
  else if(env.EMAIL_WEBHOOK_URL)provider='webhook';
  else if(env.SMTP_HOST)provider='smtp';
  else provider='outbox';
 }
 const configured=provider==='resend'||provider==='ses'||provider==='smtp'||provider==='webhook';
 return {provider,configured,from};
}

function createLineReader(socket){
 let buffer='',done=false,waiter=null;
 const lines=[];
 const onData=chunk=>{
  buffer+=chunk.toString('utf8');
  let index;
  while((index=buffer.indexOf('\n'))!==-1){
   const line=buffer.slice(0,index).replace(/\r$/,'');
   buffer=buffer.slice(index+1);
   if(waiter){const w=waiter;waiter=null;w.resolve(line)}
   else lines.push(line);
  }
 };
 const onError=err=>{done=true;if(waiter){const w=waiter;waiter=null;w.reject(err)}};
 const onClose=()=>{done=true;if(waiter){const w=waiter;waiter=null;w.reject(new Error('SMTP connection closed unexpectedly.'))}};
 socket.on('data',onData);
 socket.on('error',onError);
 socket.on('close',onClose);
 function nextLine(){
  if(lines.length)return Promise.resolve(lines.shift());
  if(done)return Promise.reject(new Error('SMTP connection is closed.'));
  return new Promise((resolve,reject)=>{waiter={resolve,reject}});
 }
 async function readResponse(){
  const collected=[];
  while(true){
   const line=await nextLine();
   collected.push(line);
   if(/^\d{3}( |$)/.test(line)){
    return {code:Number(line.slice(0,3)),lines:collected,text:collected.join('\n')};
   }
  }
 }
 function detach(){
  socket.off('data',onData);
  socket.off('error',onError);
  socket.off('close',onClose);
 }
 return {readResponse,detach};
}

async function smtpCommand(socket,reader,cmd,expectedCodes){
 if(cmd!==null)socket.write(cmd+'\r\n');
 const res=await reader.readResponse();
 if(!expectedCodes.includes(res.code)){
  throw new Error(`SMTP error (${res.code}): ${res.text}`);
 }
 return res;
}

export async function sendSmtp({host,port=587,secure=false,user='',pass='',from,to,subject,text,html,rejectUnauthorized=true}){
 if(!host)throw new Error('SMTP_HOST is required.');
 const cleanTo=extractAddress(to),envelopeFrom=extractAddress(from),cleanSubject=stripCtl(subject);
 const domain=(envelopeFrom.split('@')[1]||'learnspace.local').replace(/[^a-zA-Z0-9.-]/g,'')||'learnspace.local';
 let socket=secure
  ?tls.connect({host,port:Number(port),servername:host,rejectUnauthorized})
  :net.connect({host,port:Number(port)});
 socket.setTimeout(10000,()=>{socket.destroy(new Error('SMTP request timed out.'))});
 try{
  await new Promise((resolve,reject)=>{
   const event=secure?'secureConnect':'connect';
   socket.once(event,resolve);
   socket.once('error',reject);
  });
  let reader=createLineReader(socket);
  await smtpCommand(socket,reader,null,[220]);
  let ehlo=await smtpCommand(socket,reader,`EHLO ${domain}`,[250]);
  if(!secure&&ehlo.text.toUpperCase().includes('STARTTLS')){
   await smtpCommand(socket,reader,'STARTTLS',[220]);
   reader.detach();
   socket=tls.connect({socket,servername:host,rejectUnauthorized});
   socket.setTimeout(10000,()=>{socket.destroy(new Error('SMTP TLS handshake timed out.'))});
   await new Promise((resolve,reject)=>{socket.once('secureConnect',resolve);socket.once('error',reject)});
   reader=createLineReader(socket);
   ehlo=await smtpCommand(socket,reader,`EHLO ${domain}`,[250]);
  }
  if(user&&pass){
   const caps=ehlo.text.toUpperCase();
   if(caps.includes('PLAIN')){
    const encoded=Buffer.from(`\0${user}\0${pass}`,'utf8').toString('base64');
    await smtpCommand(socket,reader,`AUTH PLAIN ${encoded}`,[235]);
   }else{
    await smtpCommand(socket,reader,'AUTH LOGIN',[334]);
    await smtpCommand(socket,reader,Buffer.from(user,'utf8').toString('base64'),[334]);
    await smtpCommand(socket,reader,Buffer.from(pass,'utf8').toString('base64'),[235]);
   }
  }
  await smtpCommand(socket,reader,`MAIL FROM:<${envelopeFrom}>`,[250]);
  await smtpCommand(socket,reader,`RCPT TO:<${cleanTo}>`,[250,251]);
  await smtpCommand(socket,reader,'DATA',[354]);
  const boundary=`tap-${randomUUID()}`;
  const encodedSubject=`=?UTF-8?B?${Buffer.from(cleanSubject,'utf8').toString('base64')}?=`;
  const mime=[
   `From: ${stripCtl(from)}`,
   `To: <${cleanTo}>`,
   `Subject: ${encodedSubject}`,
   `Date: ${new Date().toUTCString()}`,
   `Message-ID: <${randomUUID()}@${domain}>`,
   'MIME-Version: 1.0',
   `Content-Type: multipart/alternative; boundary="${boundary}"`,
   '',
   `--${boundary}`,
   'Content-Type: text/plain; charset=utf-8',
   'Content-Transfer-Encoding: 8bit',
   '',
   String(text??'').replace(/\r?\n/g,'\r\n'),
   '',
   `--${boundary}`,
   'Content-Type: text/html; charset=utf-8',
   'Content-Transfer-Encoding: 8bit',
   '',
   String(html??'').replace(/\r?\n/g,'\r\n'),
   '',
   `--${boundary}--`
  ].join('\r\n').replace(/^\./gm,'..');
  await smtpCommand(socket,reader,`${mime}\r\n.`,[250]);
  await smtpCommand(socket,reader,'QUIT',[221]).catch(()=>{});
 }finally{
  socket.destroy();
 }
}

export async function sendResend({apiKey,from,to,subject,text,html,baseUrl='https://api.resend.com'}){
 if(!apiKey)throw new Error('RESEND_API_KEY is required.');
 const res=await fetch(`${baseUrl.replace(/\/+$/,'')}/emails`,{
  method:'POST',
  headers:{Authorization:`Bearer ${apiKey}`,'Content-Type':'application/json'},
  body:JSON.stringify({from:stripCtl(from),to:[extractAddress(to)],subject:stripCtl(subject),html,text}),
  signal:AbortSignal.timeout(10000)
 });
 if(!res.ok){
  const detail=await res.text().catch(()=>'');
  throw new Error(`Resend API error (${res.status}): ${detail.slice(0,240)||res.statusText}`);
 }
 return res.json().catch(()=>({ok:true}));
}

export async function sendSes({accessKeyId,secretAccessKey,sessionToken='',region='us-east-1',endpoint='',from,to,subject,text,html,clock=()=>Date.now()}){
 if(!accessKeyId||!secretAccessKey)throw new Error('AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY are required.');
 const targetUrl=new URL(endpoint||`https://email.${region}.amazonaws.com/v2/email/outbound-emails`);
 const payload=JSON.stringify({
  FromEmailAddress:stripCtl(from),
  Destination:{ToAddresses:[extractAddress(to)]},
  Content:{Simple:{
   Subject:{Data:stripCtl(subject),Charset:'UTF-8'},
   Body:{Text:{Data:text,Charset:'UTF-8'},Html:{Data:html,Charset:'UTF-8'}}
  }}
 });
 const now=new Date(clock()),amzDate=now.toISOString().replace(/[:-]|\.\d{3}/g,''),dateStamp=amzDate.slice(0,8);
 const payloadHash=sha256Hex(payload);
 const headers={'content-type':'application/json','host':targetUrl.host,'x-amz-content-sha256':payloadHash,'x-amz-date':amzDate};
 if(sessionToken)headers['x-amz-security-token']=sessionToken;
 const sortedKeys=Object.keys(headers).sort();
 const canonicalHeaders=sortedKeys.map(k=>`${k}:${headers[k]}\n`).join('');
 const signedHeaders=sortedKeys.join(';');
 const canonicalRequest=['POST',targetUrl.pathname||'/',''+targetUrl.search.replace(/^\?/,''),canonicalHeaders,signedHeaders,payloadHash].join('\n');
 const scope=`${dateStamp}/${region}/ses/aws4_request`;
 const stringToSign=['AWS4-HMAC-SHA256',amzDate,scope,sha256Hex(canonicalRequest)].join('\n');
 const kDate=hmac(`AWS4${secretAccessKey}`,dateStamp);
 const kRegion=hmac(kDate,region);
 const kService=hmac(kRegion,'ses');
 const kSigning=hmac(kService,'aws4_request');
 const signature=createHmac('sha256',kSigning).update(stringToSign).digest('hex');
 headers.Authorization=`AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
 const res=await fetch(targetUrl.toString(),{method:'POST',headers,body:payload,signal:AbortSignal.timeout(10000)});
 if(!res.ok){
  const detail=await res.text().catch(()=>'');
  throw new Error(`AWS SES error (${res.status}): ${detail.slice(0,240)||res.statusText}`);
 }
 return res.json().catch(()=>({ok:true}));
}

export async function sendWebhook({url,secret='',from,to,subject,text,html}){
 if(!url)throw new Error('EMAIL_WEBHOOK_URL is required.');
 let target;
 try{target=new URL(String(url).trim())}catch{throw new Error('EMAIL_WEBHOOK_URL must be a valid URL.')}
 if(target.protocol!=='https:'&&target.protocol!=='http:')throw new Error('EMAIL_WEBHOOK_URL must use http or https.');
 const headers={'Content-Type':'application/json'};
 if(secret)headers['X-Mailer-Secret']=secret;
 const res=await fetch(target.toString(),{
  method:'POST',
  headers,
  body:JSON.stringify({
   ...(secret?{secret}:{}),
   from:stripCtl(from),
   to:extractAddress(to),
   subject:stripCtl(subject),
   text:String(text??''),
   html:String(html??'')
  }),
  signal:AbortSignal.timeout(15000)
 });
 const raw=await res.text().catch(()=>'');
 let data=null;
 try{data=raw?JSON.parse(raw):null}catch{}
 if(!res.ok){
  const detail=(data&&data.error)||raw.slice(0,240)||res.statusText;
  throw new Error(`Email webhook error (${res.status}): ${detail}`);
 }
 if(data&&data.ok===false){
  throw new Error(`Email webhook rejected: ${String(data.error||'Unknown error').slice(0,240)}`);
 }
 if(raw&&!data){
  throw new Error('Email webhook returned non-JSON response (check Apps Script "Who has access: Anyone" deployment).');
 }
 return data||{ok:true};
}

function layoutHtml({eyebrow,heading,lead,ctaLabel,ctaUrl,footnote}){
 return `<!doctype html><html><body style="margin:0;padding:32px 16px;background:#f7f5f0;font-family:Inter,system-ui,-apple-system,sans-serif;color:#171717"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e4e0d7;border-radius:18px;overflow:hidden"><tr><td style="padding:28px 32px 10px"><div style="font-weight:700;font-size:20px;letter-spacing:-0.03em">TAP<span style="color:#f07c19">.</span></div><p style="margin:18px 0 6px;font-size:11px;font-weight:700;letter-spacing:0.12em;color:#726d65;text-transform:uppercase">${escapeHtml(eyebrow)}</p><h1 style="margin:0 0 12px;font-size:24px;line-height:1.25;letter-spacing:-0.02em">${escapeHtml(heading)}</h1><p style="margin:0 0 22px;font-size:15px;line-height:1.65;color:#3d3a35">${escapeHtml(lead)}</p><p style="margin:0 0 24px"><a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:12px 22px;border-radius:12px;background:#f07c19;color:#ffffff;font-weight:600;font-size:14px;text-decoration:none">${escapeHtml(ctaLabel)}</a></p><p style="margin:0 0 8px;font-size:12px;line-height:1.6;color:#6c675f">Or copy this link into your browser:</p><p style="margin:0 0 20px;font-size:12px;line-height:1.5;word-break:break-all;color:#3d3a35">${escapeHtml(ctaUrl)}</p><p style="margin:0;padding-top:16px;border-top:1px solid #ece8df;font-size:12px;line-height:1.6;color:#6c675f">${escapeHtml(footnote)}</p></td></tr><tr><td style="padding:14px 32px 24px;font-size:11px;color:#7e7971">TAP · Training &amp; Progress</td></tr></table></body></html>`;
}

export function renderEmail(template,vars){
 if(template==='verify-email'){
  const subject='Confirm your TAP email address';
  const greeting=vars.name?`Hi ${vars.name}, thanks for creating a TAP trainee account. `:'Thanks for creating a TAP trainee account. ';
  const lead=`${greeting}Verify your email address within 24 hours to confirm your workspace identity.`;
  return {
   subject,
   text:`Confirm your TAP email address\n\n${lead}\n\nOpen this link:\n${vars.url}\n\nIf you did not create an account, you can ignore this email.`,
   html:layoutHtml({eyebrow:'Email verification',heading:'Confirm your email address',lead,ctaLabel:'Verify email address',ctaUrl:vars.url,footnote:'This verification link expires in 24 hours. If you did not register an account, you can safely ignore this message.'})
  };
 }
 if(template==='password-reset'){
  const subject='Reset your TAP password';
  const lead=`We received a request to reset the password for ${vars.name||'your TAP account'}. Use the button below to choose a new password within 1 hour.`;
  return {
   subject,
   text:`Reset your TAP password\n\n${lead}\n\nOpen this link:\n${vars.url}\n\nIf you did not request a password reset, you can ignore this email — your password stays unchanged.`,
   html:layoutHtml({eyebrow:'Security & password reset',heading:'Set a new password',lead,ctaLabel:'Reset password',ctaUrl:vars.url,footnote:'This reset link expires in 1 hour and can be used once. If you did not request a reset, no change was made to your account.'})
  };
 }
 if(template==='invitation'){
  const roleLabel=vars.role==='admin'?'Administrator':vars.role==='trainer'?'Trainer':'Trainee';
  const cohortText=vars.batchName?` and join the ${vars.batchName} cohort`:'';
  const subject=vars.batchName?`You’re invited to join ${vars.batchName} on TAP`:`You’re invited to TAP as a ${roleLabel}`;
  const lead=`${vars.inviterName||'An administrator'} invited ${vars.name||'you'} to join TAP as a ${roleLabel}${cohortText}. Accept your invitation below to set your password and enter your workspace.`;
  return {
   subject,
   text:`${subject}\n\n${lead}\n\nAccept invitation:\n${vars.url}\n\nThis invitation expires in 7 days.`,
   html:layoutHtml({eyebrow:`Workspace invitation · ${roleLabel}`,heading:subject,lead,ctaLabel:'Accept invitation',ctaUrl:vars.url,footnote:'This invitation expires in 7 days and is intended for the recipient email address.'})
  };
 }
 throw new Error(`Unknown email template: ${template}`);
}

export function createMailer(env=process.env,{outbox=null,clock=()=>Date.now()}={}){
 const config=resolveMailerConfig(env);
 return {
  provider:config.provider,
  configured:config.configured,
  async send({to,template,vars}){
   const rendered=renderEmail(template,vars);
   const payload={to:extractAddress(to),from:config.from,subject:rendered.subject,text:rendered.text,html:rendered.html,template,vars};
   if(outbox)outbox.push(payload);
   if(config.provider==='resend'){
    await sendResend({apiKey:env.RESEND_API_KEY,from:config.from,to:payload.to,subject:payload.subject,text:payload.text,html:payload.html,baseUrl:env.RESEND_BASE_URL});
    return {status:'sent',provider:'resend',subject:payload.subject};
   }
   if(config.provider==='ses'){
    await sendSes({
     accessKeyId:env.AWS_ACCESS_KEY_ID,
     secretAccessKey:env.AWS_SECRET_ACCESS_KEY,
     sessionToken:env.AWS_SESSION_TOKEN||'',
     region:env.SES_REGION||env.AWS_SES_REGION||env.AWS_REGION||'us-east-1',
     endpoint:env.SES_ENDPOINT||'',
     from:config.from,
     to:payload.to,
     subject:payload.subject,
     text:payload.text,
     html:payload.html,
     clock
    });
    return {status:'sent',provider:'ses',subject:payload.subject};
   }
   if(config.provider==='webhook'){
    await sendWebhook({
     url:env.EMAIL_WEBHOOK_URL,
     secret:env.EMAIL_WEBHOOK_SECRET||'',
     from:config.from,
     to:payload.to,
     subject:payload.subject,
     text:payload.text,
     html:payload.html
    });
    return {status:'sent',provider:'webhook',subject:payload.subject};
   }
   if(config.provider==='smtp'){
    await sendSmtp({
     host:env.SMTP_HOST,
     port:Number(env.SMTP_PORT||587),
     secure:env.SMTP_SECURE==='true'||Number(env.SMTP_PORT)===465,
     user:env.SMTP_USER||'',
     pass:env.SMTP_PASS||'',
     from:config.from,
     to:payload.to,
     subject:payload.subject,
     text:payload.text,
     html:payload.html,
     rejectUnauthorized:env.SMTP_TLS_REJECT_UNAUTHORIZED!=='false'
    });
    return {status:'sent',provider:'smtp',subject:payload.subject};
   }
   if(!env.NODE_TEST_CONTEXT&&env.NODE_ENV!=='test'&&env.EMAIL_LOG!=='false'){
    console.info(`[mail:outbox] template=${template} to=${payload.to} subject="${payload.subject}"`);
   }
   return {status:'skipped',provider:'outbox',subject:payload.subject};
  }
 };
}
