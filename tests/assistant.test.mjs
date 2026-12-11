import test from 'node:test';
import assert from 'node:assert/strict';
import {connectDatabase} from '../server/db.mjs';
import {seedDemo,demoPassword} from '../server/seed.mjs';
import {createApi} from '../server/api.mjs';

test('Ask TAP assistant serves public catalog and scoped learner answers with Gemini, Groq, or fallback',async()=>{
 const db=connectDatabase(':memory:');
 const originalFetch=globalThis.fetch;
 const oldGemini=process.env.GEMINI_API_KEY;
 const oldGroq=process.env.GROQ_API_KEY;
 const oldOllama=process.env.OLLAMA_URL;
 try{
  await seedDemo(db);
  const dispatch=createApi(db);
  delete process.env.GEMINI_API_KEY;
  delete process.env.GROQ_API_KEY;
  delete process.env.OLLAMA_URL;

  const pubFallback=await dispatch({method:'POST',path:'/api/assistant/public',headers:{'content-type':'application/json'},body:{question:'What upcoming batches do you have?'}});
  assert.equal(pubFallback.status,200);
  assert.equal(pubFallback.body.provider,'fallback');
  assert.match(pubFallback.body.answer,/cohort|schedule/i);

  const login=await dispatch({method:'POST',path:'/api/auth/login',headers:{'content-type':'application/json'},body:{email:'trainee@learnspace.local',password:demoPassword}});
  const headers={cookie:login.headers['Set-Cookie'].split(';')[0],'x-csrf-token':login.body.csrf,'content-type':'application/json'};

  process.env.GEMINI_API_KEY='test-gemini';
  globalThis.fetch=async(url,opts)=>{
   assert.match(String(url),/generativelanguage\.googleapis\.com/);
   assert.equal(opts.headers['x-goog-api-key'],'test-gemini');
   const sent=JSON.parse(opts.body).contents[0].parts[0].text;
   assert.match(sent,/Data Foundations/);
   return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:'Your next step is Data Foundations.'}]}}]})};
  };
  const gemRes=await dispatch({method:'POST',path:'/api/assistant/lesson',headers,body:{question:'What is my next lesson?'}});
  assert.equal(gemRes.status,200);
  assert.equal(gemRes.body.provider,'gemini');
  assert.match(gemRes.body.answer,/Data Foundations/);

  delete process.env.GEMINI_API_KEY;
  process.env.GROQ_API_KEY='test-groq';
  globalThis.fetch=async(url,opts)=>{
   assert.equal(url,'https://api.groq.com/openai/v1/chat/completions');
   assert.equal(opts.headers.Authorization,'Bearer test-groq');
   return {ok:true,json:async()=>({choices:[{message:{content:'TAP offers Data Foundations and upcoming batches.'}}]})};
  };
  const groqRes=await dispatch({method:'POST',path:'/api/assistant/public',headers:{'content-type':'application/json'},body:{question:'Explain TAP courses'}});
  assert.equal(groqRes.status,200);
  assert.equal(groqRes.body.provider,'groq');
  assert.match(groqRes.body.answer,/Data Foundations/);
 }finally{
  globalThis.fetch=originalFetch;
  if(oldGemini!==undefined)process.env.GEMINI_API_KEY=oldGemini; else delete process.env.GEMINI_API_KEY;
  if(oldGroq!==undefined)process.env.GROQ_API_KEY=oldGroq; else delete process.env.GROQ_API_KEY;
  if(oldOllama!==undefined)process.env.OLLAMA_URL=oldOllama; else delete process.env.OLLAMA_URL;
  db.close();
 }
});
