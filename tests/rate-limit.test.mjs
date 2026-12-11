import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {connectDatabase} from '../server/db.mjs';
import {seedDemo,demoPassword} from '../server/seed.mjs';
import {createApi} from '../server/api.mjs';

test('login and registration rate limits persist across server restarts in SQLite',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'learnspace-rl-'));
 const dbPath=join(dir,'portal.db');
 let now=Date.now();
 try{
  let db=connectDatabase(dbPath);
  await seedDemo(db);
  let dispatch=createApi(db,{clock:()=>now});

  for(let i=0;i<10;i++){
   const res=await dispatch({method:'POST',path:'/api/auth/login',headers:{'content-type':'application/json'},body:{email:'trainee@learnspace.local',password:'wrong-password'},ip:'203.0.113.45'});
   assert.equal(res.status,401);
  }
  assert.equal((await dispatch({method:'POST',path:'/api/auth/login',headers:{'content-type':'application/json'},body:{email:'trainee@learnspace.local',password:demoPassword},ip:'203.0.113.45'})).status,429);

  // Register attempts from another IP up to limit
  for(let i=0;i<10;i++){
   const r=await dispatch({method:'POST',path:'/api/auth/register',headers:{'content-type':'application/json'},body:{name:`R ${i}`,email:`rl-${i}@example.com`,password:'StrongTrainee2026!'},ip:'203.0.113.88'});
   assert.equal(r.status,201);
  }
  assert.equal((await dispatch({method:'POST',path:'/api/auth/register',headers:{'content-type':'application/json'},body:{name:'R 10',email:'rl-10@example.com',password:'StrongTrainee2026!'},ip:'203.0.113.88'})).status,429);

  // Simulate full process restart by closing DB and creating fresh createApi instance
  db.close();
  db=connectDatabase(dbPath);
  dispatch=createApi(db,{clock:()=>now});

  // Lockouts MUST still enforce 429 immediately after restart
  assert.equal((await dispatch({method:'POST',path:'/api/auth/login',headers:{'content-type':'application/json'},body:{email:'trainee@learnspace.local',password:demoPassword},ip:'203.0.113.45'})).status,429);
  assert.equal((await dispatch({method:'POST',path:'/api/auth/register',headers:{'content-type':'application/json'},body:{name:'R 11',email:'rl-11@example.com',password:'StrongTrainee2026!'},ip:'203.0.113.88'})).status,429);

  // Advance clock past 15-minute window and confirm lockout resets and clears on success
  now+=16*60000;
  assert.equal((await dispatch({method:'POST',path:'/api/auth/login',headers:{'content-type':'application/json'},body:{email:'trainee@learnspace.local',password:demoPassword},ip:'203.0.113.45'})).status,200);
  assert.equal((await dispatch({method:'POST',path:'/api/auth/register',headers:{'content-type':'application/json'},body:{name:'R 12',email:'rl-12@example.com',password:'StrongTrainee2026!'},ip:'203.0.113.88'})).status,201);
  db.close();
 }finally{
  rmSync(dir,{recursive:true,force:true});
 }
});
