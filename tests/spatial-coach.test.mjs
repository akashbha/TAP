import test from 'node:test';
import assert from 'node:assert/strict';
import {connectDatabase} from '../server/db.mjs';
import {seedDemo} from '../server/seed.mjs';
import {spatial} from '../server/spatial.mjs';
import {learningTools} from '../server/learning-tools.mjs';
import {geometry} from '../shared/spatial.mjs';

test('an extra pillar leads to the clip exercise and preserves feedback across attempts', async () => {
  const db = connectDatabase(':memory:');
  try {
    await seedDemo(db);
    const learner = {role:'trainee', id:'trainee-akash'};
    const trainer = {role:'trainer', id:'trainer'};
    const post = (action, body={}, user=learner) => spatial(db, {
      user, method:'POST', path:'/practical/spatial/'+action, now:Date.now(), body:{batchId:'december', ...body}
    }).body;
    const [first] = post('start');
    const shelf = ['5','6','7'].flatMap(x => ['3','4','5'].map(z => x+','+z));
    const [result] = post('submit', {id:first.id, marks:[...shelf,'0,0']});
    assert.deepEqual(result.result, {missed:0, extra:1, met:false});
    assert.equal(result.coach.nextPart,'Cable clip');
    post('review', {id:first.id, note:'Look for the gap between the two prongs.'}, trainer);
    const [retry] = post('start');
    assert.equal(retry.name,result.coach.nextPart);
    assert.equal(post('start')[0].id,retry.id);
    const clip = ['1','2','3'].flatMap(x => (x==='3'?['3','4','5']:['3','5']).map(z => x+','+z));
    const [passed, prior] = post('submit',{id:retry.id, marks:clip});
    assert.equal(passed.result.met,true);
    assert.equal(passed.hinted,0);
    assert.ok(prior.feedback);
    const award = () => learningTools(db,trainer,'/tools/practical-award',null,{batch:'december',learner:learner.id},'POST');
    await assert.rejects(award,/two different parts/);
    const [third] = post('start');
    assert.equal(third.variant,0);
    post('submit',{id:third.id, marks:shelf});
    await award();
    await award();
    const certificates = db.prepare('SELECT code FROM spatial_awards WHERE learner=?').all(learner.id);
    assert.equal(certificates.length,1);
    assert.ok(certificates[0].code);
    assert.equal(geometry(retry.variant).name,'Cable clip');
  } finally { db.close(); }
});
