import test from 'node:test';
import assert from 'node:assert/strict';
import {connectDatabase} from '../server/db.mjs';
import {seedDemo,demoPassword} from '../server/seed.mjs';
import {createApi} from '../server/api.mjs';
import {buildPlanner} from '../src/planner.js';
import {sessionCalendar} from '../server/calendar.mjs';

async function fixture(){const db=connectDatabase(':memory:');await seedDemo(db);let now=Date.parse('2026-12-09T12:00:00Z');const dispatch=createApi(db,{clock:()=>now});
 const call=(auth,method,path,body={})=>dispatch({method,path,body,headers:{'content-type':'application/json',...(auth||{})}});
 async function login(email){const r=await call({'content-type':'application/json'},'POST','/api/auth/login',{email,password:demoPassword});assert.equal(r.status,200);return {'content-type':'application/json',cookie:r.headers['Set-Cookie'].split(';')[0],'x-csrf-token':r.body.csrf}}
 const trainee=await login('trainee@learnspace.local'),peer=await login('riya@learnspace.local'),outsider=await login('omar@learnspace.local'),trainer=await login('trainer@learnspace.local'),admin=await login('admin@learnspace.local');
 return {db,call,login,trainee,peer,outsider,trainer,admin,setTime:value=>{now=value}};
}
test('saved courses are private, require enrollment, remain idempotent and disappear after access revocation',async()=>{const f=await fixture();try{
 assert.equal((await f.call(null,'PUT','/api/me/bookmarks/data')).status,401);assert.equal((await f.call(f.trainer,'PUT','/api/me/bookmarks/data')).status,403);assert.equal((await f.call(f.outsider,'PUT','/api/me/bookmarks/data')).status,403);
 assert.equal((await f.call(f.trainee,'PUT','/api/me/bookmarks/data',{userId:'trainee-riya'})).status,200);await f.call(f.trainee,'PUT','/api/me/bookmarks/data');
 assert.equal(f.db.prepare('SELECT COUNT(*) n FROM course_bookmarks WHERE user_id=?').get('trainee-akash').n,1);
 assert.deepEqual((await f.call(f.trainee,'GET','/api/workspace')).body.learning.bookmarkedCourseIds,['data']);assert.deepEqual((await f.call(f.peer,'GET','/api/workspace')).body.learning.bookmarkedCourseIds,[]);
 await f.call(f.peer,'PUT','/api/me/bookmarks/data');await f.call(f.admin,'DELETE','/api/batches/december/courses/data');
 assert.deepEqual((await f.call(f.trainee,'GET','/api/workspace')).body.learning.bookmarkedCourseIds,[]);assert.equal((await f.call(f.trainee,'PUT','/api/me/bookmarks/data')).status,403);
 assert.equal((await f.call(f.trainee,'DELETE','/api/me/bookmarks/data')).status,200);assert.equal(f.db.prepare('SELECT COUNT(*) n FROM course_bookmarks WHERE user_id=?').get('trainee-riya').n,1);
}finally{f.db.close()}});
test('weekly goals belong to the learner and count each completed lesson inside the UTC Monday week',async()=>{const f=await fixture();try{
 assert.equal((await f.call(f.trainer,'PUT','/api/me/learning-goal',{weeklyLessonGoal:10})).status,403);
 for(const target of [0,51,2.5,'5'])assert.equal((await f.call(f.trainee,'PUT','/api/me/learning-goal',{weeklyLessonGoal:target})).status,400);
 assert.equal((await f.call(f.trainee,'PUT','/api/me/learning-goal',{weeklyLessonGoal:12,userId:'trainee-riya'})).status,200);
 f.db.prepare('DELETE FROM completions WHERE user_id=?').run('trainee-akash');const lessons=f.db.prepare('SELECT id FROM lessons ORDER BY id LIMIT 4').all();const times=['2026-12-06 23:59:59','2026-12-07 00:00:00','2026-12-13 23:59:59','2026-12-14 00:00:00'];
 lessons.forEach((l,i)=>f.db.prepare('INSERT INTO completions VALUES(?,?,?)').run('trainee-akash',l.id,times[i]));
 const goal=(await f.call(f.trainee,'GET','/api/workspace')).body.learning.weeklyGoal;assert.equal(goal.target,12);assert.equal(goal.completed,2);assert.equal(goal.weekStart,'2026-12-07T00:00:00.000Z');assert.equal(goal.weekEnd,'2026-12-14T00:00:00.000Z');
 assert.equal((await f.call(f.peer,'GET','/api/workspace')).body.learning.weeklyGoal.target,5);
 f.setTime(Date.parse('2026-12-14T00:00:00Z'));const renewed=await f.login('trainee@learnspace.local');assert.equal((await f.call(renewed,'GET','/api/workspace')).body.learning.weeklyGoal.completed,1);
}finally{f.db.close()}});
test('calendar downloads retain batch permissions and UTC event times',async()=>{const f=await fixture();try{
 const created=await f.call(f.trainer,'POST','/api/training/sessions',{batchId:'december',courseId:'data',title:'A focused workshop',description:'Bring your questions.',startsAt:'2026-12-11T10:30:00Z',durationMinutes:45,locationUrl:'https://meeting.example/room'});assert.equal(created.status,201);const path=`/api/training/sessions/${created.body.id}/calendar.ics`;
 assert.equal((await f.call(null,'GET',path)).status,401);assert.equal((await f.call(f.outsider,'GET',path)).status,403);
 const downloaded=await f.call(f.trainee,'GET',path);assert.equal(downloaded.status,200);assert.match(downloaded.headers['Content-Type'],/text\/calendar/);assert.match(downloaded.body,/DTSTART:20261211T103000Z\r\n/);assert.match(downloaded.body,/DTEND:20261211T111500Z\r\n/);assert.match(downloaded.body,/URL:https:\/\/meeting.example\/room/);
}finally{f.db.close()}});
test('calendar text escapes injected lines and folds UTF-8 without splitting characters',()=>{
 const calendar=sessionCalendar({id:'safe-id',starts_at:Date.parse('2026-12-11T10:30:00Z'),duration_minutes:45,title:'क'.repeat(80)+', practicum',description:'Line one; notes\\check\nBEGIN:VEVENT\nATTENDEE:someone@example.com',location_url:'https://example.com/room\r\n?meeting=1'},Date.parse('2026-12-09T12:00:00Z'));
 for(const line of calendar.split('\r\n'))assert.ok(Buffer.byteLength(line)<=75);
 assert.equal(calendar.split('\r\n').filter(line=>line==='BEGIN:VEVENT').length,1);assert.equal(calendar.split('\r\n').some(line=>line.startsWith('ATTENDEE:')),false);
 const unfolded=calendar.replace(/\r\n /g,'');assert.ok(unfolded.includes('SUMMARY:'+'क'.repeat(80)+'\\, practicum'));assert.ok(unfolded.includes('Line one\\; notes\\\\check\\nBEGIN:VEVENT'));assert.match(unfolded,/URL:https:\/\/example.com\/room\?meeting=1/);
 const relativeCal=sessionCalendar({id:'rel-id',starts_at:Date.parse('2026-12-11T10:30:00Z'),duration_minutes:30,title:'Relative session',location_url:'/app/live-room'},Date.parse('2026-12-09T12:00:00Z')).replace(/\r\n /g,'');
 assert.match(relativeCal,/URL:http:\/\/localhost\/app\/live-room/);assert.match(relativeCal,/LOCATION:\/app\/live-room/);
 const plainLocCal=sessionCalendar({id:'room-id',starts_at:Date.parse('2026-12-11T10:30:00Z'),duration_minutes:30,title:'In-person lab',location_url:'Room 204'},Date.parse('2026-12-09T12:00:00Z')).replace(/\r\n /g,'');
 assert.ok(!plainLocCal.includes('URL:'));assert.match(plainLocCal,/LOCATION:Room 204/);
});
test('planner combines real open assignments, plans and live/upcoming sessions without completed work',()=>{
 const now=Date.parse('2026-12-09T12:00:00Z');const data={assignments:[{id:'done',title:'Submitted task',due_on:'2026-12-01'},{id:'late',title:'Overdue task',due_on:'2026-12-08'},{id:'later',title:'Next task',due_on:'2026-12-12'}],submissions:[{assignmentId:'done'}],training:{plans:[{id:'resolved',status:'resolved',due_on:'2026-12-01'},{id:'review',title:'Plan under review',status:'submitted',due_on:'2026-12-08'}],sessions:[{id:'ended',starts_at:now-7200000,duration_minutes:30},{id:'live',starts_at:now-600000,duration_minutes:60},{id:'next',starts_at:now+7200000,duration_minutes:60}]}};
 const items=buildPlanner(data,now);assert.ok(!items.some(p=>['assignment-done','plan-resolved','session-ended'].includes(p.id)));assert.equal(items.find(p=>p.id==='assignment-late').overdue,true);assert.equal(items.find(p=>p.id==='plan-review').waiting,true);assert.equal(items.find(p=>p.id==='plan-review').overdue,false);assert.ok(items.some(p=>p.id==='session-live'));assert.ok(items.every((item,i)=>i===0||items[i-1].when<=item.when));
});
