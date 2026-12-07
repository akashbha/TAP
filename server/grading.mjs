import {questions} from './fixtures.mjs';
export function gradeAttempt(answers,start,end){
 if(answers.length!==questions.length||answers.some(a=>!Number.isInteger(a)||a<0||a>3))throw Error('Answer every question before submitting.');
 const correct=questions.reduce((n,q,i)=>n+(answers[i]===q[2]?1:0),0);
 return {score:correct/questions.length*100,correct,errors:questions.length-correct,total:questions.length,seconds:Math.max(0,Math.round((end-start)/1000)),answers:[...answers]};
}
