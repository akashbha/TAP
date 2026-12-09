import test from 'node:test';
import assert from 'node:assert/strict';
import {connectDatabase} from '../server/db.mjs';
import {seedDemo} from '../server/seed.mjs';
import {spatial} from '../server/spatial.mjs';

test('practice cannot postpone a fixed delayed-check baseline', async()=>{
  const db=connectDatabase(':memory:');
  try{
    await seedDemo(db);
    const user={id:'trainee-akash',role:'trainee'};
    let now=Date.now()-90000000;
    const call=(action,body={})=>spatial(db,{user,method:'POST',path:'/spatial/'+action,body:{batchId:'december',...body},now}).body;
    const [first]=call('start');
    call('submit',{id:first.id,marks:[]});
    now+=89900000;
    const [practice]=call('start');
    const rows=call('submit',{id:practice.id,marks:[]});
    assert.equal(rows[0].retention.baseline,first.id);
    const [delayed]=call('start',{retention:true});
    assert.equal(delayed.delayedCheck.baseline_id,first.id);
    assert.equal(delayed.retention.baseline,practice.id);
    assert.equal(call('start',{retention:true})[0].id,delayed.id);
  }finally{db.close()}
});

