import {spatial} from './spatial.mjs';
import {emitToBatch,emitToLearnerStaff} from './realtime.mjs';
import { randomUUID } from 'node:crypto';
import { audit, transaction } from './db.mjs';
import { batchAccess, role } from './service.mjs';
import { HttpError, requireValue, string } from './security.mjs';
import { scenarioFor, skills } from './practical-scenarios.mjs';

function visibleBatches(db, user) {
  const fields = 'SELECT b.id, b.name, l.batch_id IS NOT NULL AS enabled FROM batches b LEFT JOIN practical_labs l ON l.batch_id=b.id ';
  if (user.role === 'admin') return db.prepare(fields + 'ORDER BY b.name').all();
  if (user.role === 'trainer') return db.prepare(fields + 'WHERE b.trainer_id=? ORDER BY b.name').all(user.id);
  return db.prepare(fields + 'JOIN enrollments e ON e.batch_id=b.id WHERE e.user_id=? ORDER BY b.name').all(user.id);
}

function checkRun(db, user, id) {
  const run = db.prepare('SELECT * FROM practical_runs WHERE id=?').get(id);
  requireValue(run, 404, 'Practical attempt not found.');
  batchAccess(db, user, run.batch_id);
  if (user.role === 'trainee') requireValue(run.user_id === user.id, 403, 'This attempt belongs to another learner.');
  if (user.role === 'trainer') {
    const member = db.prepare('SELECT 1 FROM enrollments WHERE batch_id=? AND user_id=?').get(run.batch_id, run.user_id);
    requireValue(member, 403, 'Learner is outside the current batch roster.');
  }
  return run;
}

function replay(db, run) {
  const scenario = JSON.parse(run.scenario_json);
  const finished = run.completed_at !== null;
  const events = db.prepare('SELECT * FROM practical_events WHERE run_id=? ORDER BY sequence').all(run.id);
  const decisions = events.filter(event => event.kind === 'decision');
  const review = db.prepare(`SELECT r.disposition, r.note, r.reviewed_at, u.name AS reviewer
    FROM practical_reviews r JOIN users u ON u.id=r.reviewer_id WHERE r.run_id=?`).get(run.id);
  const learner = db.prepare('SELECT name FROM users WHERE id=?').get(run.user_id);
  return {
    id: run.id, learnerId: run.user_id, learner: learner.name, batchId: run.batch_id,
    name: scenario.name, specs: scenario.specs, version: run.rubric_version, variantId: run.variant_id,
    previousRunId: run.previous_run_id, startedAt: run.started_at, completedAt: run.completed_at, score: run.score,
    independent: finished && run.score === 100 && events.every(event => event.kind !== 'hint'),
    review: review || null,
    steps: scenario.steps.map(step => ({
      key: step.key, label: step.label, options: step.options, prompt: step.prompt,
      hint: events.some(e => e.step_key === step.key && e.kind === 'hint') ? step.hint : null
    })),
    events: events.map(event => {
      const step = scenario.steps.find(item => item.key === event.step_key);
      const choice = step.options.find(item => item.key === event.choice_key);
      return { sequence: event.sequence, kind: event.kind, stepKey: step.key, label: step.label,
        choice: choice?.label, chosenKey: event.choice_key, time: event.recorded_at,
        correct: finished && event.kind === 'decision' ? Boolean(event.correct) : null,
        explanation: event.kind === 'hint' ? step.hint : finished ? step.reason : null };
    }),
    nextStep: finished ? null : scenario.steps[decisions.length].key
  };
}

function history(db, user, batchId) {
  batchAccess(db, user, batchId);
  const restriction = user.role === 'trainee' ? ' AND r.user_id=?' : '';
  const args = user.role === 'trainee' ? [batchId, user.id] : [batchId];
  const runs = db.prepare(`SELECT r.id, r.user_id AS learnerId, u.name AS learner,
      r.variant_id AS variantId, r.score, r.started_at AS startedAt, r.completed_at AS completedAt,
      rv.disposition AS disposition,
      (SELECT count(*) FROM practical_events e WHERE e.run_id=r.id AND e.kind='hint') AS hints
    FROM practical_runs r JOIN users u ON u.id=r.user_id
    JOIN enrollments en ON en.batch_id=r.batch_id AND en.user_id=r.user_id
    LEFT JOIN practical_reviews rv ON rv.run_id=r.id
    WHERE r.batch_id=?` + restriction + ' ORDER BY r.started_at DESC, r.rowid DESC').all(...args);
  const rosterRestriction = user.role === 'trainee' ? ' AND u.id=?' : '';
  const roster = db.prepare(`SELECT u.id,u.name FROM enrollments e JOIN users u ON u.id=e.user_id
    WHERE e.batch_id=? AND u.active=1` + rosterRestriction + ' ORDER BY u.name').all(...args);
  const readOutcomes = db.prepare("SELECT step_key,correct FROM practical_events WHERE run_id=? AND kind='decision'");
  const heatmap = roster.map(learner => {
    const last = runs.find(run => run.learnerId === learner.id && run.completedAt !== null);
    return { ...learner, runId:last?.id, outcomes:last ? Object.fromEntries(readOutcomes.all(last.id).map(e => [e.step_key, Boolean(e.correct)])) : {} };
  });
  return { runs, heatmap };
}

function startRun(db, user, batchId, now) {
  role(user, 'trainee');
  batchAccess(db, user, batchId);
  requireValue(db.prepare('SELECT 1 FROM practical_labs WHERE batch_id=?').get(batchId), 409, 'The trainer must enable this lab for the batch.');
  return transaction(db, () => {
    const active = db.prepare('SELECT * FROM practical_runs WHERE batch_id=? AND user_id=? AND completed_at IS NULL').get(batchId, user.id);
    if (active) return replay(db, active);
    const previous = db.prepare('SELECT id FROM practical_runs WHERE batch_id=? AND user_id=? ORDER BY rowid DESC').all(batchId, user.id);
    const scenario = scenarioFor(previous.length);
    const id = randomUUID();
    db.prepare(`INSERT INTO practical_runs(id,user_id,batch_id,variant_id,rubric_version,scenario_json,started_at,previous_run_id)
      VALUES(?,?,?,?,?,?,?,?)`).run(id, user.id, batchId, scenario.variantId, scenario.version, JSON.stringify(scenario), now, previous[0]?.id || null);
    return replay(db, checkRun(db, user, id));
  });
}

function recordEvent(db, user, id, body, now) {
  role(user, 'trainee');
  return transaction(db, () => {
    const run = checkRun(db, user, id);
    const scenario = JSON.parse(run.scenario_json);
    const kind = body.kind;
    requireValue(kind === 'decision' || kind === 'hint', 400, 'Choose a decision or hint.');
    const step = scenario.steps.find(item => item.key === body.stepKey);
    requireValue(step, 400, 'Unknown step.');
    const choice = kind === 'decision' ? body.choiceKey : null;
    requireValue(kind !== 'decision' || step.options.some(item => item.key === choice), 400, 'Choose an available option.');
    const existing = db.prepare('SELECT choice_key FROM practical_events WHERE run_id=? AND step_key=? AND kind=?').get(id, step.key, kind);
    if (existing) {
      requireValue(existing.choice_key === choice, 409, 'This step already has another recorded decision.');
      return replay(db, run);
    }
    requireValue(run.completed_at === null, 409, 'This run is complete.');
    const count = db.prepare("SELECT COUNT(*) AS n FROM practical_events WHERE run_id=? AND kind='decision'").get(id).n;
    requireValue(scenario.steps[count].key === step.key, 409, 'Complete the current step first.');
    const sequence = db.prepare('SELECT COALESCE(MAX(sequence),0)+1 AS next FROM practical_events WHERE run_id=?').get(id).next;
    db.prepare('INSERT INTO practical_events VALUES(?,?,?,?,?,?,?)').run(id, sequence, step.key, kind, choice,
      kind === 'decision' ? Number(step.answer === choice) : null, now);
    if (kind === 'decision' && count + 1 === scenario.steps.length) {
      const total = db.prepare('SELECT SUM(correct) AS points FROM practical_events WHERE run_id=?').get(id).points;
      const score = Math.round(100 * total / scenario.steps.length);
      db.prepare('UPDATE practical_runs SET completed_at=?,score=? WHERE id=?').run(now, score, id);
      audit(db, user, 'practical.completed', 'practical_run', id, { score });
    }
    return replay(db, checkRun(db, user, id));
  });
}

export function practicalRoute(db, { user, path, method, body, now, url, realtime }) {
  if (path.startsWith('/api/practical/spatial')) return spatial(db,{user,path,method,body,now,url,realtime});
  if (path === '/api/practical' && method === 'GET') {
    const batches = visibleBatches(db, user);
    const batchId = url.searchParams.get('batchId') || batches[0]?.id;
    const data = batchId ? history(db, user, batchId) : { runs: [], heatmap: [] };
    return { status:200, body:{ batches, batchId, skills: skills.map(({key,label}) => ({key,label})), ...data } };
  }
  if (path === '/api/practical/enable' && method === 'POST') {
    role(user, 'admin', 'trainer');
    batchAccess(db, user, body.batchId);
    db.prepare('INSERT OR IGNORE INTO practical_labs VALUES(?,?,?)').run(body.batchId, user.id, now);
    emitToBatch(db, realtime, body.batchId, 'practical.updated', { kind: 'enable', batchId: body.batchId });
    return { status:200, body:{ok:true} };
  }
  if (path === '/api/practical/runs' && method === 'POST') {
    const bodyOut = startRun(db,user,body.batchId,now);
    emitToLearnerStaff(db, realtime, user.id, 'practical.updated', { kind: 'run', batchId: body.batchId });
    return {status:201,body:bodyOut};
  }
  const match = path.match(/^\/api\/practical\/runs\/([^/]+)(?:\/(events|review))?$/);
  if (!match) throw new HttpError(404,'Unknown practical route.');
  const [,id,action] = match;
  if (!action && method === 'GET') return {status:200,body:replay(db,checkRun(db,user,id))};
  if (action === 'events' && method === 'POST') {
    const detail = recordEvent(db,user,id,body,now);
    if (detail.completedAt !== null) emitToLearnerStaff(db, realtime, user.id, 'practical.updated', { kind: 'run.completed', batchId: detail.batchId, id });
    return {status:200,body:detail};
  }
  if (action === 'review' && method === 'POST') {
    role(user,'admin','trainer');
    return transaction(db, () => {
      const run = checkRun(db,user,id);
      const detail = replay(db,run);
      requireValue(detail.completedAt !== null,409,'Finish the attempt before review.');
      requireValue(['approved','practice'].includes(body.disposition),400,'Choose a review outcome.');
      requireValue(body.disposition !== 'approved' || detail.independent,409,'Sign-off requires four correct unassisted decisions.');
      const note = string(body.note,'Trainer feedback',{max:2000});
      if (detail.review) {
        requireValue(detail.review.disposition === body.disposition && detail.review.note === note,409,'This attempt already has a review.');
      } else {
        db.prepare('INSERT INTO practical_reviews VALUES(?,?,?,?,?)').run(id,user.id,body.disposition,note,now);
        audit(db,user,'practical.reviewed','practical_run',id,{disposition:body.disposition});
      }
      emitToLearnerStaff(db, realtime, run.user_id, 'practical.updated', { kind: 'run.reviewed', batchId: run.batch_id, id });
      return {status:200,body:replay(db,run)};
    });
  }
  throw new HttpError(405,'Method unavailable for this practical route.');
}

