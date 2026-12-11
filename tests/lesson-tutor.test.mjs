import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {connectDatabase} from '../server/db.mjs';
import {seedDemo,demoPassword} from '../server/seed.mjs';
import {createApi} from '../server/api.mjs';
import {explainLesson} from '../server/lesson-tutor.mjs';

test('lesson AI tutor provides guided mode fallbacks and includes SRT captions',async()=>{
 const db=connectDatabase(':memory:');
 const dir=mkdtempSync(join(tmpdir(),'tap-tutor-'));
 try{
  await seedDemo(db);
  const lesson=db.prepare("SELECT l.id FROM lessons l JOIN modules m ON m.id=l.module_id WHERE m.course_id='data' LIMIT 1").get();
  const srtPath=join(dir,'lesson.srt');
  writeFileSync(srtPath,'1\n00:00:04,000 --> 00:00:08,500\nMedian protects dashboards from extreme outliers in daily orders.\n\n2\n00:00:09,000 --> 00:00:13,000\nAlways check null rows before grouping totals.\n','utf8');
  db.prepare('INSERT INTO media_assets(id,lesson_id,source_path,subtitle_path,mime_type,file_size,imported_at) VALUES(?,?,?,?,?,?,?)').run('asset-tutor',lesson.id,join(dir,'lesson.mp4'),srtPath,'video/mp4',1024,Date.now());

  const trainee=db.prepare("SELECT * FROM users WHERE id='trainee-akash'").get();
  const outsider=db.prepare("SELECT * FROM users WHERE id='trainee-omar'").get();

  const savedGemini=process.env.GEMINI_API_KEY;
  const savedOllama=process.env.OLLAMA_URL;
  delete process.env.GEMINI_API_KEY;
  delete process.env.OLLAMA_URL;
  try{
   await assert.rejects(explainLesson(db,outsider,lesson.id,{mode:'explain'}));
   await assert.rejects(explainLesson(db,trainee,lesson.id,{mode:'unknown'}));
   await assert.rejects(explainLesson(db,trainee,lesson.id,{mode:'custom',prompt:''}));

   for(const mode of ['explain','example','steps','quiz']){
    const res=await explainLesson(db,trainee,lesson.id,{mode});
    assert.equal(res.provider,'fallback');
    assert.equal(res.mode,mode);
    assert.ok(res.answer.length>20);
    assert.ok(res.citations.length>=1);
   }

   const custom=await explainLesson(db,trainee,lesson.id,{mode:'custom',prompt:'Why do outliers distort averages?'});
   assert.equal(custom.provider,'fallback');
   assert.ok(custom.citations.some(c=>c.source==='Video captions'&&c.time==='00:00:04'&&/Median protects/i.test(c.text)));
  }finally{
   if(savedGemini!==undefined)process.env.GEMINI_API_KEY=savedGemini;
   if(savedOllama!==undefined)process.env.OLLAMA_URL=savedOllama;
  }
 }finally{
  rmSync(dir,{recursive:true,force:true});
  db.close();
 }
});

test('lesson AI tutor uses Gemini or Ollama when configured and enforces API auth',async()=>{
 const db=connectDatabase(':memory:');
 const originalFetch=globalThis.fetch;
 const oldGemini=process.env.GEMINI_API_KEY;
 const oldOllama=process.env.OLLAMA_URL;
 const oldOllamaModel=process.env.OLLAMA_MODEL;
 try{
  await seedDemo(db);
  const dispatch=createApi(db);
  const login=await dispatch({method:'POST',path:'/api/auth/login',headers:{'content-type':'application/json'},body:{email:'trainee@learnspace.local',password:demoPassword}});
  const headers={cookie:login.headers['Set-Cookie'].split(';')[0],'x-csrf-token':login.body.csrf,'content-type':'application/json'};
  const lesson=db.prepare("SELECT l.id FROM lessons l JOIN modules m ON m.id=l.module_id WHERE m.course_id='data' LIMIT 1").get();

  process.env.GEMINI_API_KEY='gemini-test-key';
  delete process.env.OLLAMA_URL;
  globalThis.fetch=async(url,opts)=>{
   assert.match(String(url),/generativelanguage\.googleapis\.com/);
   assert.equal(opts.headers['x-goog-api-key'],'gemini-test-key');
   return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:'In simple words: track clean inputs first.'}]}}]})};
  };
  const gRes=await dispatch({method:'POST',path:`/api/lessons/${lesson.id}/explain`,headers,body:{mode:'explain'}});
  assert.equal(gRes.status,200);
  assert.equal(gRes.body.provider,'gemini');
  assert.match(gRes.body.answer,/clean inputs first/);

  delete process.env.GEMINI_API_KEY;
  process.env.OLLAMA_URL='http://127.0.0.1:11434';
  process.env.OLLAMA_MODEL='llama3.2';
  globalThis.fetch=async(url,opts)=>{
   assert.equal(url,'http://127.0.0.1:11434/api/chat');
   const parsed=JSON.parse(opts.body);
   assert.equal(parsed.model,'llama3.2');
   assert.equal(parsed.stream,false);
   return {ok:true,json:async()=>({message:{content:'Step 1: Verify columns. Step 2: Summarize totals.'}})};
  };
  const oRes=await dispatch({method:'POST',path:`/api/lessons/${lesson.id}/explain`,headers,body:{mode:'steps'}});
  assert.equal(oRes.status,200);
  assert.equal(oRes.body.provider,'ollama');
  assert.equal(oRes.body.model,'llama3.2');
  assert.match(oRes.body.answer,/Step 1/);
 }finally{
  globalThis.fetch=originalFetch;
  if(oldGemini===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=oldGemini;
  if(oldOllama===undefined)delete process.env.OLLAMA_URL;else process.env.OLLAMA_URL=oldOllama;
  if(oldOllamaModel===undefined)delete process.env.OLLAMA_MODEL;else process.env.OLLAMA_MODEL=oldOllamaModel;
  db.close();
 }
});
