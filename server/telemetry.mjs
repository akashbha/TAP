import {randomUUID} from 'node:crypto';

const SENSITIVE_KEYS=new Set(['password','currentpassword','newpassword','token','csrf','cookie','authorization','set-cookie','secret','apikey']);

function redact(value,depth=0){
 if(depth>3||value==null)return value;
 if(typeof value!=='object')return value;
 if(Array.isArray(value))return value.slice(0,20).map(v=>redact(v,depth+1));
 const out={};
 for(const [k,v] of Object.entries(value)){
  if(SENSITIVE_KEYS.has(k.toLowerCase()))out[k]='[redacted]';
  else out[k]=redact(v,depth+1);
 }
 return out;
}

export function parseSentryDsn(dsn=''){
 if(!dsn)return null;
 try{
  const u=new URL(dsn.trim());
  const key=decodeURIComponent(u.username);
  const projectId=u.pathname.replace(/^\/+|\/+$/g,'').split('/').pop();
  if(!key||!projectId)return null;
  return {
   endpoint:`${u.protocol}//${u.host}/api/${projectId}/store/`,
   authHeader:`Sentry sentry_version=7, sentry_client=tap-learnspace/1.0, sentry_key=${key}`
  };
 }catch{
  return null;
 }
}

export function createTelemetry(env=process.env,{clock=()=>Date.now(),sink=null,silent=undefined}={}){
 const startedAt=clock();
 const isTest=Boolean(env.NODE_TEST_CONTEXT)||env.NODE_ENV==='test';
 const quiet=silent!==undefined?silent:(isTest&&env.STRUCTURED_LOGS!=='true');
 const structured=env.STRUCTURED_LOGS==='true'||env.NODE_ENV==='production';
 const sentry=parseSentryDsn(env.SENTRY_DSN||'');
 const webhook=(env.ERROR_WEBHOOK_URL||'').trim();

 const stats={
  totalRequests:0,
  apiRequests:0,
  status2xx:0,
  status3xx:0,
  status4xx:0,
  status5xx:0,
  totalDurationMs:0,
  maxDurationMs:0,
  errorsCaptured:0
 };

 function emitLog(level,event,fields={}){
  const entry={
   ts:new Date(clock()).toISOString(),
   level,
   service:'learnspace',
   event,
   ...redact(fields)
  };
  if(sink)sink.push(entry);
  if(quiet)return entry;
  if(structured){
   const line=JSON.stringify(entry);
   if(level==='error')console.error(line);
   else console.info(line);
  }else if(level==='error'){
   console.error(`[${entry.ts}] ${event}: ${entry.message||''}`,entry.requestId?`(req=${entry.requestId})`:'');
  }
  return entry;
 }

 function recordRequest({requestId,method,path,status,durationMs,ip=''}){
  stats.totalRequests++;
  if(String(path).startsWith('/api/'))stats.apiRequests++;
  const bucket=Math.floor(Number(status||200)/100);
  if(bucket===2)stats.status2xx++;
  else if(bucket===3)stats.status3xx++;
  else if(bucket===4)stats.status4xx++;
  else if(bucket===5)stats.status5xx++;
  const ms=Math.max(0,Math.round(Number(durationMs||0)*100)/100);
  stats.totalDurationMs+=ms;
  if(ms>stats.maxDurationMs)stats.maxDurationMs=ms;

  if(status>=500||structured){
   emitLog(status>=500?'error':'info','http.request',{
    requestId,
    method,
    path:String(path).split('?')[0],
    status,
    durationMs:ms,
    ip:ip||undefined
   });
  }
 }

 async function captureError(error,{requestId='',method='',path='',userId='',status=500}={}){
  stats.errorsCaptured++;
  const message=String(error?.message||error||'Internal server error');
  const stack=typeof error?.stack==='string'?error.stack.split('\n').slice(0,8).join('\n'):'';
  const payload=emitLog('error','server.error',{
   requestId,
   method,
   path:String(path||'').split('?')[0],
   status,
   userId:userId||undefined,
   message,
   stack
  });

  if(sentry){
   const eventId=randomUUID().replaceAll('-','');
   const sentryEvent={
    event_id:eventId,
    timestamp:Math.floor(clock()/1000),
    platform:'node',
    level:'error',
    environment:env.NODE_ENV||'development',
    logger:'learnspace.server',
    request:{method,url:String(path||'').split('?')[0]},
    user:userId?{id:userId}:undefined,
    tags:{request_id:requestId||'none'},
    exception:{values:[{type:error?.name||'Error',value:message}]}
   };
   void fetch(sentry.endpoint,{
    method:'POST',
    headers:{'Content-Type':'application/json','X-Sentry-Auth':sentry.authHeader},
    body:JSON.stringify(sentryEvent),
    signal:AbortSignal.timeout(3000)
   }).catch(()=>{});
  }

  if(webhook){
   void fetch(webhook,{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify(payload),
    signal:AbortSignal.timeout(3000)
   }).catch(()=>{});
  }
  return payload;
 }

 function snapshot({sseConnections=0}={}){
  const mem=process.memoryUsage();
  return {
   uptimeSeconds:Math.max(0,Math.floor((clock()-startedAt)/1000)),
   totalRequests:stats.totalRequests,
   apiRequests:stats.apiRequests,
   statusBuckets:{'2xx':stats.status2xx,'3xx':stats.status3xx,'4xx':stats.status4xx,'5xx':stats.status5xx},
   avgDurationMs:stats.totalRequests?Math.round((stats.totalDurationMs/stats.totalRequests)*100)/100:0,
   maxDurationMs:stats.maxDurationMs,
   errorsCaptured:stats.errorsCaptured,
   sseConnections,
   memoryMb:{rss:Math.round(mem.rss/1048576),heapUsed:Math.round(mem.heapUsed/1048576)},
   errorTracking:{sentry:Boolean(sentry),webhook:Boolean(webhook)}
  };
 }

 return {
  requestId:()=>randomUUID(),
  emitLog,
  recordRequest,
  captureError,
  snapshot
 };
}
