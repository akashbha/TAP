import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {connectDatabase} from '../server/db.mjs';
import {createApi} from '../server/api.mjs';
import {createHttpServer} from '../server/index.mjs';

test('static assets serve favicon, PWA manifest/icons, self-hosted Cardo fonts without external CSP violations',async()=>{
 const axtroid=readFileSync(new URL('../src/axtroid.css',import.meta.url),'utf8');
 assert.ok(!axtroid.includes('fonts.googleapis.com'),'axtroid.css must not import external Google Fonts blocked by CSP');
 for(const f of ['cardo-regular-latin.woff2','cardo-bold-latin.woff2','cardo-italic-latin.woff2']){
  assert.ok(existsSync(join(process.cwd(),'public/assets/fonts',f)),`Missing self-hosted font ${f}`);
 }

 const db=connectDatabase(':memory:');
 const server=createHttpServer(createApi(db),{staticDirectory:join(process.cwd(),'public')});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base=`http://127.0.0.1:${server.address().port}`;
 try{
  const checks=[
   ['/favicon.ico',/image\/x-icon/],
   ['/manifest.webmanifest',/application\/manifest\+json/],
   ['/assets/icon-192.png',/image\/png/],
   ['/assets/icon-512.png',/image\/png/],
   ['/assets/apple-touch-icon.png',/image\/png/],
   ['/assets/fonts/cardo-regular-latin.woff2',/font\/woff2/]
  ];
  for(const [path,mimePattern] of checks){
   const res=await fetch(base+path,{signal:AbortSignal.timeout(3000)});
   assert.equal(res.status,200,`Expected 200 for ${path}`);
   assert.match(res.headers.get('content-type')||'',mimePattern,`Unexpected Content-Type for ${path}`);
  }
  const manifest=await (await fetch(`${base}/manifest.webmanifest`)).json();
  assert.equal(manifest.short_name,'TAP');
  assert.ok(manifest.icons.length>=2);
 }finally{
  await new Promise(resolve=>server.close(resolve));
  db.close();
 }
});

test('all JSX form controls declare explicit id and name attributes for accessibility and autofill',()=>{
 const srcDir=join(process.cwd(),'src');
 const missing=[];
 for(const file of readdirSync(srcDir).filter(f=>f.endsWith('.jsx'))){
  const lines=readFileSync(join(srcDir,file),'utf8').split(/\r?\n/);
  lines.forEach((line,idx)=>{
   for(const match of line.matchAll(/<(input|select|textarea)\b([^>]*)/g)){
    const attrs=match[2];
    if(!/\bid=/.test(attrs)||!/\bname=/.test(attrs)){
     missing.push(`${file}:${idx+1} <${match[1]}>`);
    }
   }
  });
 }
 assert.deepEqual(missing,[],`Form controls missing id or name:\n${missing.join('\n')}`);
});
