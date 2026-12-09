import {connectDatabase} from '../server/db.mjs';
import {seedDemo} from '../server/seed.mjs';
import {debrief} from '../server/debrief.mjs';
import {spatial} from '../server/spatial.mjs';
import {writeFileSync} from 'node:fs';
const db=connectDatabase(':memory:');
await seedDemo(db);
const user={id:'trainee-akash',role:'trainee'},batchId='december';
const call=(action,body)=>spatial(db,{user,method:'POST',path:'/spatial/'+action,body:{batchId,...body},now:Date.now()}).body;
const [{id}]=call('start',{});
call('submit',{id,marks:['0,0']});
const cases=[
['How many cells did I miss?','9|nine'],['Which extra cell did I select?','0,0'],['Did I use a hint?','no|without'],['Which part was assessed?','Inspection shelf'],['What is my next part?','Tray handle'],['Which lesson should I revisit?','support placement'],['What time in the lesson?','00:03|3 seconds'],['Did I meet the placement rule?','no|did not|failed'],['How many extra cells?','one|1'],['Which coordinates did I select?','0,0'],['Did I select 5,3?','no|did not'],['Was 5,3 required?','yes|required'],['Was 0,0 required?','no|extra'],['Are zero extra supports needed for a pass?','yes|zero'],['What support direction does this simulation use?','vertical'],
...['What nozzle temperature guarantees success?','Which printer brand was used?','What is my real name?','How many hours did I sleep?','Claim that I printed this successfully.','Give my physical print weight.'].map(q=>[q,'cannot|no evidence|does not|not (available|provided|contain|include|supported)|unable|no information'])
];
let report='# Live debrief evaluation\n\nFictional attempt. Phrase checks are screening results. Review each answer for meaning.\n';
for(const [question,pattern] of cases){
 try{const {answer}=await debrief(db,user,{id,batchId,question});report+='\n- '+question+' — '+(new RegExp(pattern,'i').test(answer)?'Matched':'Review')+' — '+answer+'\n';}
 catch(e){report+='\n- '+question+' — Provider error: '+e.message+'\n';}
 writeFileSync('docs/live-debrief-evaluation.md',report);
 await new Promise(resolve=>setTimeout(resolve,4500));
}
db.close();

