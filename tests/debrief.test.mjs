import test from 'node:test';
import assert from 'node:assert/strict';
import {connectDatabase} from '../server/db.mjs';
import {seedDemo} from '../server/seed.mjs';
import {spatial} from '../server/spatial.mjs';
import {debrief} from '../server/debrief.mjs';

test('debrief limits attempts to their learner and builds evidence without a configured model', async()=>{
 const db=connectDatabase(':memory:');
 try{
  await seedDemo(db);
  const user={id:'trainee-akash',role:'trainee'}, batchId='december';
  const call=(action,body)=>spatial(db,{user,method:'POST',path:'/spatial/'+action,body:{batchId,...body},now:Date.now()}).body;
  const [started]=call('start',{});
  call('submit',{id:started.id,marks:['0,0']});
  const saved=process.env.GEMINI_API_KEY; delete process.env.GEMINI_API_KEY;
  try{
   const result=await debrief(db,user,{batchId,id:started.id,question:'Why did I lose marks?'});
   assert.equal(result.available,false);
   assert.equal(result.evidence.missed.length,9);
   assert.deepEqual(result.evidence.extra,['0,0']);
   assert.equal(result.evidence.hintUsed,false);
  }finally{if(saved!==undefined)process.env.GEMINI_API_KEY=saved}
  await assert.rejects(debrief(db,{id:'trainee-unknown',role:'trainee'},{batchId,id:started.id,question:'Why?'}));
 }finally{db.close()}
});

test('Gemini adapter sends scoped exercise evidence and reads the model response', async()=>{
 const db=connectDatabase(':memory:'); const originalFetch=globalThis.fetch; const oldKey=process.env.GEMINI_API_KEY;
 try{
  await seedDemo(db);
  const user={id:'trainee-akash',role:'trainee'},batchId='december';
  const call=(action,body)=>spatial(db,{user,method:'POST',path:'/spatial/'+action,body:{batchId,...body},now:Date.now()}).body;
  const [run]=call('start',{});call('submit',{id:run.id,marks:['0,0']});
  process.env.GEMINI_API_KEY='test-only-key';
  globalThis.fetch=async(url,options)=>{
   assert.match(url,/generativelanguage\.googleapis\.com/);
   assert.equal(options.headers['x-goog-api-key'],'test-only-key');
   const payload=JSON.parse(options.body);const input=JSON.parse(payload.contents[0].parts[0].text);
   assert.equal(input.evidence.missed.length,9);assert.equal(input.evidence.extra[0],'0,0');
   assert.ok(!JSON.stringify(input).includes('trainee-akash'));
   return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:'The saved attempt missed nine cells and included one extra.'}]}}]})};
  };
  const result=await debrief(db,user,{batchId,id:run.id,question:'Why did I lose marks?'});
  assert.match(result.answer,/missed nine/);assert.equal(result.available,true);
 }finally{globalThis.fetch=originalFetch;if(oldKey===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=oldKey;db.close()}
});
