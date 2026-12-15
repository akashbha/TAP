import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { connectDatabase } from '../server/db.mjs';
import { hashPassword } from '../server/security.mjs';
import { createApi } from '../server/api.mjs';
import { createRealtimeHub } from '../server/realtime.mjs';

function buildFixture(initialNow = Date.UTC(2026, 11, 10, 20, 0, 0)) {
  let now = initialNow;
  const db = connectDatabase(':memory:');
  const dispatch = createApi(db, {
    realtime: createRealtimeHub(),
    appOrigin: 'http://127.0.0.1:4173',
    clock: () => now,
  });

  async function seedUsersAndCourse() {
    const pw = await hashPassword('AuditPass2026!');
    db.prepare("INSERT INTO users(id,name,email,password_hash,role,active,email_verified) VALUES(?,?,?,?,?,1,1)").run('trn', 'Trainer', 'trn@tap.test', pw, 'trainer');
    db.prepare("INSERT INTO users(id,name,email,password_hash,role,active,email_verified) VALUES(?,?,?,?,?,1,1)").run('t1', 'Trainee One', 't1@tap.test', pw, 'trainee');
    db.prepare("INSERT INTO batches(id,name,trainer_id,starts_on,status) VALUES('b1','Batch One','trn','2026-12-01','active')").run();
    db.prepare("INSERT INTO enrollments(batch_id,user_id) VALUES('b1','t1')").run();
    db.prepare("INSERT INTO courses(id,owner_id,title,category,description,image,color,published) VALUES('c1','trn','Docker Mastery','DevOps','Desc','/assets/course-data.webp','lime',1)").run();
    db.prepare("INSERT INTO batch_courses(batch_id,course_id) VALUES('b1','c1')").run();
    db.prepare("INSERT INTO modules(id,course_id,title,position) VALUES('m1','c1','Mod 1',0)").run();
    db.prepare("INSERT INTO lessons(id,module_id,title,position,video_url,subtitle_url,content) VALUES('l1','m1','Vid Lesson',0,'https://example.com/v.mp4','','Content')").run();
    db.prepare("INSERT INTO assessments(id,course_id,owner_id,title,pass_score,published) VALUES('a1','c1','trn','Quiz 1',70,1)").run();
    db.prepare("INSERT INTO questions(id,assessment_id,position,prompt,options_json,correct_index,explanation) VALUES('q1','a1',0,'Q1','[\"A\",\"B\",\"C\",\"D\"]',0,'Exp')").run();
  }

  async function call(method, path, body, session) {
    const headers = { origin: 'http://127.0.0.1:4173', host: '127.0.0.1:4173' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (session) {
      headers.cookie = session.cookie;
      if (!['GET', 'HEAD'].includes(method)) headers['x-csrf-token'] = session.csrf;
    }
    return dispatch({ method, path, headers, body });
  }

  async function login(email) {
    const r = await call('POST', '/api/auth/login', { email, password: 'AuditPass2026!' });
    return {
      cookie: String(r.headers['Set-Cookie']).split(';')[0],
      csrf: r.body.csrf,
    };
  }

  return {
    db,
    setNow: v => { now = v; },
    seedUsersAndCourse,
    call,
    login,
  };
}

test('course certificates enforce video coverage consistently, prevent duplicates, verify publicly and preserve legacy IDs', async () => {
  const f = buildFixture();
  await f.seedUsersAndCourse();
  const t1 = await f.login('t1@tap.test');
  const trn = await f.login('trn@tap.test');

  // Complete lesson and pass quiz WITHOUT video coverage
  f.db.prepare("INSERT INTO completions(user_id,lesson_id,completed_at) VALUES('t1','l1','2026-12-10T20:00:00Z')").run();
  f.db.prepare("INSERT INTO attempts(id,assessment_id,user_id,started_at,submitted_at,score,errors,seconds,answers_json,correct,total) VALUES('att1','a1','t1',1000,2000,100,0,10,'[0]',1,1)").run();

  const studyBefore = await f.call('GET', '/api/study', undefined, t1);
  assert.equal(studyBefore.body.courses[0].eligible, false);
  assert.equal(studyBefore.body.courses[0].done, 0);

  const certBlocked = await f.call('POST', '/api/study/certificate', { course: 'c1' }, t1);
  assert.equal(certBlocked.status, 409);

  const awardBlocked = await f.call('POST', '/api/tools/award', { batch: 'b1', learner: 't1', course: 'c1' }, trn);
  assert.equal(awardBlocked.status, 409);

  // Record full video coverage via playback API
  const pb = await f.call('PUT', '/api/lessons/l1/playback', { position: 60, duration: 60, ranges: [[0, 60]] }, t1);
  assert.equal(pb.status, 200);

  const studyAfter = await f.call('GET', '/api/study', undefined, t1);
  assert.equal(studyAfter.body.courses[0].eligible, true);
  assert.equal(studyAfter.body.courses[0].done, 1);

  // Trainee issues certificate -> verified publicly & no duplicates on repeat or trainer award
  const issued = await f.call('POST', '/api/study/certificate', { course: 'c1' }, t1);
  assert.equal(issued.status, 200);
  assert.ok(issued.body.id);

  const verified = await f.call('GET', `/api/verify/${issued.body.id}`);
  assert.equal(verified.status, 200);
  assert.equal(verified.body.code, issued.body.id);
  assert.equal(verified.body.title, 'Docker Mastery');
  assert.equal(verified.body.holder, 'Trainee One');

  const reissued = await f.call('POST', '/api/study/certificate', { course: 'c1' }, t1);
  assert.equal(reissued.status, 200);
  assert.equal(reissued.body.id, issued.body.id);

  const trainerAward = await f.call('POST', '/api/tools/award', { batch: 'b1', learner: 't1', course: 'c1' }, trn);
  assert.equal(trainerAward.status, 200);
  assert.equal(f.db.prepare('SELECT count(*) c FROM certificates WHERE learner=? AND course=?').get('t1', 'c1').c, 1);

  // Legacy study_certificates row compatibility & public verification
  f.db.prepare("INSERT INTO users(id,name,email,password_hash,role,active,email_verified) VALUES('t2','Legacy Learner','t2@tap.test',?,'trainee',1,1)").run(await hashPassword('AuditPass2026!'));
  f.db.prepare("INSERT INTO enrollments(batch_id,user_id) VALUES('b1','t2')").run();
  f.db.prepare("INSERT INTO completions(user_id,lesson_id,completed_at) VALUES('t2','l1','2026-12-10T20:00:00Z')").run();
  f.db.prepare("INSERT INTO attempts(id,assessment_id,user_id,started_at,submitted_at,score,errors,seconds,answers_json,correct,total) VALUES('att2','a1','t2',1000,2000,100,0,10,'[0]',1,1)").run();
  f.db.prepare("INSERT INTO video_coverage(user_id,lesson_id,source,duration,ranges) VALUES('t2','l1','https://example.com/v.mp4',60,'[[0,60]]')").run();
  f.db.prepare("INSERT INTO study_certificates(id,user_id,course_id,issued) VALUES('legacy-cert-123','t2','c1','1765396800000')").run();

  const legacyVerify = await f.call('GET', '/api/verify/legacy-cert-123');
  assert.equal(legacyVerify.status, 200);
  assert.equal(legacyVerify.body.code, 'legacy-cert-123');
  assert.equal(legacyVerify.body.holder, 'Legacy Learner');

  const t2 = await f.login('t2@tap.test');
  const legacyReuse = await f.call('POST', '/api/study/certificate', { course: 'c1' }, t2);
  assert.equal(legacyReuse.body.id, 'legacy-cert-123');

  // Practical spatial awards remain separate and verifiable
  f.db.prepare("INSERT INTO spatial_awards(code,batch,learner,holder,title,trainer) VALUES('sp-award-1','b1','t1','Trainee One','Spatial support placement','trn')").run();
  const spVerify = await f.call('GET', '/api/verify/sp-award-1');
  assert.equal(spVerify.status, 200);
  assert.equal(spVerify.body.title, 'Spatial support placement');

  // Downloaded certificate branding check
  const certSrc = readFileSync(new URL('../src/certificate.js', import.meta.url), 'utf8');
  assert.ok(certSrc.includes('TAP – Training Analytics Portal'));
  assert.ok(!certSrc.includes('LEARNSPACE'));

  f.db.close();
});

test('daily streaks use shared UTC calculation and match across /api/study and /api/tools/record across midnight boundaries', async () => {
  const f = buildFixture(Date.UTC(2026, 11, 10, 20, 0, 0)); // 2026-12-10 20:00 UTC (2026-12-11 01:30 IST)
  await f.seedUsersAndCourse();
  const t1 = await f.login('t1@tap.test');

  // Activity on 2026-12-10T20:00:00Z (UTC 2026-12-10)
  f.db.prepare("INSERT INTO completions(user_id,lesson_id,completed_at) VALUES('t1','l1','2026-12-10T20:00:00Z')").run();

  const studyDay1 = await f.call('GET', '/api/study', undefined, t1);
  const toolsDay1 = await f.call('GET', '/api/tools/record?batch=b1', undefined, t1);
  assert.equal(studyDay1.body.streak.current, 1);
  assert.equal(toolsDay1.body.streak, 1);

  // Add activity on previous UTC day (2026-12-09) via spatial_runs, advance clock to 2026-12-11T00:05:00Z (just past UTC midnight)
  f.db.prepare("INSERT INTO spatial_runs(id,batch,learner,variant,started,hinted,marks,finished) VALUES('sr1','b1','t1',0,?,0,'[]',?)")
    .run(Date.UTC(2026, 11, 9, 23, 50, 0), Date.UTC(2026, 11, 9, 23, 55, 0));
  f.setNow(Date.UTC(2026, 11, 11, 0, 5, 0));

  const studyDay2 = await f.call('GET', '/api/study', undefined, t1);
  const toolsDay2 = await f.call('GET', '/api/tools/record?batch=b1', undefined, t1);
  assert.equal(studyDay2.body.streak.current, 2);
  assert.equal(toolsDay2.body.streak, 2);

  // Advance past 2026-12-11 without activity -> at 2026-12-12T00:00:00Z current streak resets to 0 in both APIs
  f.setNow(Date.UTC(2026, 11, 12, 0, 0, 0));
  const t1Renewed = await f.login('t1@tap.test');
  const studyExpired = await f.call('GET', '/api/study', undefined, t1Renewed);
  const toolsExpired = await f.call('GET', '/api/tools/record?batch=b1', undefined, t1Renewed);
  assert.equal(studyExpired.body.streak.current, 0);
  assert.equal(studyExpired.body.streak.longest, 2);
  assert.equal(toolsExpired.body.streak, 0);

  f.db.close();
});

test('certificate issuance handles simultaneous requests, unauthorized access, incomplete assessments, and invalid verification', async () => {
  const f = buildFixture(Date.UTC(2026, 11, 15, 10, 0, 0));
  await f.seedUsersAndCourse();
  const pw = await hashPassword('AuditPass2026!');
  f.db.prepare("INSERT INTO users(id,name,email,password_hash,role,active,email_verified) VALUES('t_un','Unenrolled','un@tap.test',?,'trainee',1,1)").run(pw);
  f.db.prepare("INSERT INTO users(id,name,email,password_hash,role,active,email_verified) VALUES('t_con','Concurrent','con@tap.test',?,'trainee',1,1)").run(pw);
  f.db.prepare("INSERT INTO enrollments(batch_id,user_id) VALUES('b1','t_con')").run();

  const t1 = await f.login('t1@tap.test');
  const tCon = await f.login('con@tap.test');
  const tUn = await f.login('un@tap.test');
  const trn = await f.login('trn@tap.test');

  // Unauthorized attempts
  assert.equal((await f.call('POST', '/api/study/certificate', { course: 'c1' }, tUn)).status, 403);
  assert.equal((await f.call('POST', '/api/tools/award', { batch: 'b1', learner: 't1', course: 'c1' }, t1)).status, 403);
  assert.equal((await f.call('GET', '/api/verify/nonexistent-code-999')).status, 404);

  // Completed lesson + video coverage, but incomplete assessment -> blocked (409)
  f.db.prepare("INSERT INTO completions(user_id,lesson_id,completed_at) VALUES('t_con','l1','2026-12-15T10:00:00Z')").run();
  f.db.prepare("INSERT INTO video_coverage(user_id,lesson_id,source,duration,ranges) VALUES('t_con','l1','https://example.com/v.mp4',60,'[[0,60]]')").run();
  assert.equal((await f.call('POST', '/api/study/certificate', { course: 'c1' }, tCon)).status, 409);
  assert.equal((await f.call('POST', '/api/tools/award', { batch: 'b1', learner: 't_con', course: 'c1' }, trn)).status, 409);

  // Pass assessment, then fire simultaneous self-issuance and trainer award requests
  f.db.prepare("INSERT INTO attempts(id,assessment_id,user_id,started_at,submitted_at,score,errors,seconds,answers_json,correct,total) VALUES('att_con','a1','t_con',1000,2000,100,0,10,'[0]',1,1)").run();
  const [r1, r2, r3, r4] = await Promise.all([
    f.call('POST', '/api/study/certificate', { course: 'c1' }, tCon),
    f.call('POST', '/api/study/certificate', { course: 'c1' }, tCon),
    f.call('POST', '/api/tools/award', { batch: 'b1', learner: 't_con', course: 'c1' }, trn),
    f.call('POST', '/api/study/certificate', { course: 'c1' }, tCon),
  ]);
  assert.equal(r1.status, 200);
  assert.equal(r2.status, 200);
  assert.equal(r3.status, 200);
  assert.equal(r4.status, 200);
  assert.equal(r2.body.id, r1.body.id);
  assert.equal(r4.body.id, r1.body.id);
  assert.equal(f.db.prepare('SELECT count(*) c FROM certificates WHERE learner=? AND course=?').get('t_con', 'c1').c, 1);

  f.db.close();
});

test('daily streaks handle same-day multiple activities, zero activity, and UTC month-end/year-end boundaries', async () => {
  const f = buildFixture(Date.UTC(2026, 11, 30, 12, 0, 0));
  await f.seedUsersAndCourse();
  const pw = await hashPassword('AuditPass2026!');
  f.db.prepare("INSERT INTO users(id,name,email,password_hash,role,active,email_verified) VALUES('t_zero','Zero User','zero@tap.test',?,'trainee',1,1)").run(pw);
  f.db.prepare("INSERT INTO enrollments(batch_id,user_id) VALUES('b1','t_zero')").run();

  // Zero activity user -> 0 across both APIs
  const tZero = await f.login('zero@tap.test');
  assert.equal((await f.call('GET', '/api/study', undefined, tZero)).body.streak.current, 0);
  assert.equal((await f.call('GET', '/api/tools/record?batch=b1', undefined, tZero)).body.streak, 0);

  // Same-day multiple activities (completion + attempt + spatial run on 2026-12-30) count as 1 day
  f.db.prepare("INSERT INTO completions(user_id,lesson_id,completed_at) VALUES('t1','l1','2026-12-30T08:00:00Z')").run();
  f.db.prepare("INSERT INTO attempts(id,assessment_id,user_id,started_at,submitted_at,score,errors,seconds,answers_json,correct,total) VALUES('att_s1','a1','t1',?,?,100,0,10,'[0]',1,1)")
    .run(Date.UTC(2026, 11, 30, 9, 0, 0), Date.UTC(2026, 11, 30, 9, 1, 0));
  f.db.prepare("INSERT INTO spatial_runs(id,batch,learner,variant,started,hinted,marks,finished) VALUES('sr_s1','b1','t1',0,?,0,'[]',?)")
    .run(Date.UTC(2026, 11, 30, 10, 0, 0), Date.UTC(2026, 11, 30, 10, 5, 0));

  const t1 = await f.login('t1@tap.test');
  assert.equal((await f.call('GET', '/api/study', undefined, t1)).body.streak.current, 1);
  assert.equal((await f.call('GET', '/api/tools/record?batch=b1', undefined, t1)).body.streak, 1);

  // Consecutive month-end & year-end UTC days: 2026-12-31T23:59:59Z and 2027-01-01T00:00:01Z
  f.db.prepare("INSERT INTO attempts(id,assessment_id,user_id,started_at,submitted_at,score,errors,seconds,answers_json,correct,total) VALUES('att_s2','a1','t1',?,?,100,0,10,'[0]',1,1)")
    .run(Date.UTC(2026, 11, 31, 23, 59, 0), Date.UTC(2026, 11, 31, 23, 59, 59));
  f.db.prepare("INSERT INTO spatial_runs(id,batch,learner,variant,started,hinted,marks,finished) VALUES('sr_s2','b1','t1',1,?,0,'[]',?)")
    .run(Date.UTC(2027, 0, 1, 0, 0, 0), Date.UTC(2027, 0, 1, 0, 0, 1));

  f.setNow(Date.UTC(2027, 0, 1, 0, 1, 0));
  const t1NewYear = await f.login('t1@tap.test');
  assert.equal((await f.call('GET', '/api/study', undefined, t1NewYear)).body.streak.current, 3);
  assert.equal((await f.call('GET', '/api/tools/record?batch=b1', undefined, t1NewYear)).body.streak, 3);

  f.db.close();
});
