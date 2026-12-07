import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {join,resolve,sep} from 'node:path';
import {createServer} from 'vite';
import react from '@vitejs/plugin-react';
import {createHttpServer,createDevelopmentFrontend} from '../server/index.mjs';
import {projectRoot} from '../server/db.mjs';

test('development HTML authorizes its React preamble hash without permitting arbitrary inline scripts',async()=>{
 const server=createHttpServer(()=>{throw new Error('Unexpected API request')},{development:true});
 const cacheBase=resolve(projectRoot,'node_modules'),cacheDir=await mkdtemp(join(cacheBase,'.learnspace-vite-test-'));
 const vite=await createServer({root:projectRoot,configFile:false,plugins:[react()],cacheDir,optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,hmr:{server},preTransformRequests:false},appType:'custom'});
 server.setFrontend(createDevelopmentFrontend(vite));
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const base='http://127.0.0.1:'+server.address().port;
 try{
  for(const route of ['/','/login','/app']){
   const response=await fetch(base+route,{signal:AbortSignal.timeout(10000)}),html=await response.text();
   assert.equal(response.status,200);
   const scriptPolicy=response.headers.get('content-security-policy').split(';').find(d=>d.trim().startsWith('script-src'));
   assert.ok(!scriptPolicy.includes('unsafe-inline'));
   const preamble=html.match(/<script\b[^>]*>(import \{ injectIntoGlobalHook \}[\s\S]*?)<\/script>/);
   assert.ok(preamble,'React development preamble must be included');
   assert.ok(scriptPolicy.includes("'sha256-"+createHash('sha256').update(preamble[1]).digest('base64')+"'"),'Inline preamble must match its response CSP');
   assert.ok(!scriptPolicy.includes(createHash('sha256').update('alert("untrusted")').digest('base64')));
   assert.match(html,/src="\/@vite\/client"/);
  }
  const asset=await fetch(base+'/theme-init.js',{signal:AbortSignal.timeout(3000)});
  assert.equal(asset.status,200);assert.match(asset.headers.get('content-type'),/javascript/);
 }finally{server.closeAllConnections();await new Promise(done=>server.close(done));await vite.close();assert.ok(resolve(cacheDir).startsWith(cacheBase+sep));await rm(cacheDir,{recursive:true,force:true})}
 const production=createHttpServer(()=>{});
 await new Promise(done=>production.listen(0,'127.0.0.1',done));
 try{const response=await fetch('http://127.0.0.1:'+production.address().port+'/login');const policy=response.headers.get('content-security-policy');assert.ok(!policy.includes('nonce-'));assert.ok(!policy.includes('unsafe-eval'));assert.ok(!policy.split(';').find(d=>d.trim().startsWith('script-src')).includes('unsafe-inline'));await response.text()}
 finally{production.closeAllConnections();await new Promise(done=>production.close(done))}
});
