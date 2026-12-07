import test from 'node:test';
import assert from 'node:assert/strict';
import {gradeAttempt} from '../server/grading.mjs';
import {questions} from '../server/fixtures.mjs';
test('complete attempt produces correct score, error count and elapsed time',()=>{
 const answers=questions.map(q=>q[2]);answers[0]=(answers[0]+1)%4;answers[4]=(answers[4]+1)%4;
 const result=gradeAttempt(answers,1000,62500);
 assert.equal(result.score,80);assert.equal(result.correct,8);assert.equal(result.errors,2);assert.equal(result.seconds,62);
});
test('unanswered and invalid choices cannot be submitted',()=>{
 assert.throws(()=>gradeAttempt(Array(10).fill(null),0,1000),/Answer every/);
 assert.throws(()=>gradeAttempt(Array(9).fill(1),0,1000),/Answer every/);
 assert.throws(()=>gradeAttempt(Array(10).fill(4),0,1000),/Answer every/);
});
test('a zero-score attempt remains a completed attempt',()=>{
 const result=gradeAttempt(questions.map(q=>(q[2]+1)%4),10000,5000);
 assert.equal(result.score,0);assert.equal(result.errors,10);assert.equal(result.total,10);assert.equal(result.seconds,0);
});
