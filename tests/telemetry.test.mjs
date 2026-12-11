import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {connectDatabase} from '../server/db.mjs';
import {createApi} from '../server/api.mjs';
import {createHttpServer} from '../server/index.mjs';
import {createTelemetry,parseSentryDsn} from '../server/telemetry.mjs';

test('parseSentryDsn extracts endpoint and auth header cleanly',()=>{
 const parsed=parseSentryDsn('https://publicKey123@sentry.example.com/42');
 assert.equal(parsed.endpoint,'https://sentry.example.com/api/42/store/');
 assert.match(parsed.authHeader,/sentry_key=publicKey123/);
 assert.equal(parseSentryDsn('not-a-url'),null);
});

test('telemetry records request metrics, X-Request-Id, redacted structured logs, and Sentry/webhook errors',async()=>{
 const captured=[];
 const logs=[];
 const hookServer=http.createServer((req,res)=>{
  const chunks=[];
  req.on('data',c=>chunks.push(c));
  req.on('end',()=>{
   captured.push({url:req.url,headers:req.headers,body:JSON.parse(Buffer.concat(chunks).toString('utf8'))});
   res.writeHead(200);res.end('ok');
  });
 });
 await new Promise(resolve=>hookServer.listen(0,'127.0.0.1',resolve));
 const port=hookServer.address().port;

 const db=connectDatabase(':memory:');
 let now=Date.now();
 const telemetry=createTelemetry({
  STRUCTURED_LOGS:'true',
  SENTRY_DSN:`http://testkey@127.0.0.1:${port}/7`,
  ERROR_WEBHOOK_URL:`http://127.0.0.1:${port}/webhook`
 },{clock:()=>now,sink:logs,silent:true});
 const dispatch=createApi(db,{clock:()=>now,telemetry});
 const server=createHttpServer(dispatch);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base=`http://127.0.0.1:${server.address().port}`;

 try{
  const h1=await fetch(`${base}/api/health`,{headers:{'X-Request-Id':'req-trace-001'},signal:AbortSignal.timeout(3000)});
  assert.equal(h1.status,200);
  assert.equal(h1.headers.get('x-request-id'),'req-trace-001');
  const body=await h1.json();
  assert.equal(body.status,'ok');
  assert.equal(body.database,'connected');
  assert.equal(body.errorTracking.sentry,true);
  assert.equal(body.errorTracking.webhook,true);

  const missing=await fetch(`${base}/api/verify/does-not-exist`,{signal:AbortSignal.timeout(3000)});
  assert.equal(missing.status,404);
  assert.ok(missing.headers.get('x-request-id'));

  await telemetry.captureError(new Error('Simulated failure'),{requestId:'req-err-1',method:'POST',path:'/api/test'});
  await new Promise(r=>setTimeout(r,80));

  assert.equal(captured.length,2);
  const sentryReq=captured.find(r=>r.url==='/api/7/store/');
  assert.ok(sentryReq);
  assert.match(sentryReq.headers['x-sentry-auth'],/sentry_key=testkey/);
  assert.equal(sentryReq.body.exception.values[0].value,'Simulated failure');
  assert.ok(captured.some(r=>r.url==='/webhook'&&r.body.requestId==='req-err-1'));

  const redacted=telemetry.emitLog('info','audit.check',{password:'secret',token:'tok',safe:'ok'});
  assert.equal(redacted.password,'[redacted]');
  assert.equal(redacted.token,'[redacted]');
  assert.equal(redacted.safe,'ok');

  const health2=await (await fetch(`${base}/api/health`)).json();
  assert.ok(health2.totalRequests>=2);
  assert.ok(health2.statusBuckets['4xx']>=1);
 }finally{
  await new Promise(resolve=>server.close(resolve));
  await new Promise(resolve=>hookServer.close(resolve));
  db.close();
 }
});
