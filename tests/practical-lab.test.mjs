import test from 'node:test';
import assert from 'node:assert/strict';
import {connectDatabase} from '../server/db.mjs';
import {seedDemo} from '../server/seed.mjs';
import {practicalRoute} from '../server/practical.mjs';
import {labReport} from '../server/lab-insights.mjs';
import {scenarioFor} from '../server/practical-scenarios.mjs';

test('independent practical, assisted reassessment, signed evidence and synthetic forecast', async () => {
  const db = connectDatabase(':memory:');
  try {
    await seedDemo(db);
    const learner = {id:'trainee-akash', role:'trainee'};
    const trainer = {id:'trainer', role:'trainer'};
    const call = (user,path,body) => practicalRoute(db,{user,path,method:'POST',body,now:Date.now()}).body;
    let previous;
    for(let variant=0; variant<2; variant++) {
      let run=call(learner,'/api/practical/runs',{batchId:'december'});
      assert.equal(run.previousRunId,previous ?? null);
      const path='/api/practical/runs/'+run.id;
      for(const step of scenarioFor(variant).steps) {
        if(variant===1 && step.key==='orientation') call(learner,path+'/events',{kind:'hint',stepKey:step.key});
        run=call(learner,path+'/events',{kind:'decision',stepKey:step.key,choiceKey:step.answer});
      }
      assert.equal(run.score,100);
      assert.equal(run.independent,variant===0);
      if(variant===0) assert.equal(call(trainer,path+'/review',{disposition:'approved',note:'Reviewed each decision.'}).review.disposition,'approved');
      else assert.throws(()=>call(trainer,path+'/review',{disposition:'approved',note:'Reviewed.'}),/unassisted/);
      previous=run.id;
    }
    const report=labReport(db,db.prepare('select * from batches where id=?').get('december'),Date.now());
    assert.equal(report.learners[0].completedRuns,2);
    assert.ok(report.learners[0].score>0 && report.learners[0].score<1);
  } finally {db.close();}
});
