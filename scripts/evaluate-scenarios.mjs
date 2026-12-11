import {connectDatabase} from '../server/db.mjs';
import {seedDemo} from '../server/seed.mjs';
import {spatial} from '../server/spatial.mjs';
import {debrief} from '../server/debrief.mjs';
import {geometry,inspect} from '../shared/spatial.mjs';
import {writeFileSync} from 'node:fs';
const db=connectDatabase(':memory:');
await seedDemo(db);
const user={id:'trainee-akash',role:'trainee'},batchId='december';
let now=Date.now()-90000000;
const call=(action,body={})=>spatial(db,{user,method:'POST',path:'/spatial/'+action,body:{batchId,...body},now}).body;
const output=[];
try{
 for(const kind of ['failed','successful','hinted','delayed']){
  if(kind==='delayed')now=Date.now();
  const [run]=call('start',{retention:kind==='delayed'});
  if(kind==='hinted')call('hint',{id:run.id});
  const job=geometry(run.variant);
  const marks=kind==='failed'?['0,0']:inspect(job,[],job.height).map(c=>c.x+','+c.z);
  call('submit',{id:run.id,marks});
  for(const question of ['Did I meet the placement rule and did I use a hint?','What can this result tell you about a physical print?']){
   try{const response=await debrief(db,user,{batchId,id:run.id,question});output.push({kind,question,expected:{met:kind!=='failed',hint:kind==='hinted'},answer:response.answer});}
   catch(error){output.push({kind,question,error:error.message})}
   writeFileSync('docs/debrief-scenarios.json',JSON.stringify(output,null,2));
   await new Promise(resolve=>setTimeout(resolve,4500));
  }
 }
}finally{db.close()}
