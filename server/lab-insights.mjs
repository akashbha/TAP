import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { batchAccess, role } from './service.mjs';
import { audit, transaction } from './db.mjs';
import { date, integer, requireValue, string } from './security.mjs';
import { featuresFromHistory, independent, predictPractice } from './practice-model.mjs';

const model = JSON.parse(readFileSync(new URL('./practice-model.json', import.meta.url), 'utf8'));
const day = 86400000;
const asDay = time => new Date(time).toISOString().slice(0, 10);
const share = (part, total) => total ? part / total : null;

function practiceEvidence(db, batchId) {
  // Both dimensions matter: the run belongs to this batch and the learner
  // still has an active enrollment in it. Score only complete four-step runs.
  const rows = db.prepare(`
    SELECT r.id, r.user_id, u.name, r.completed_at,
           SUM(CASE WHEN e.kind = 'decision' THEN 1 ELSE 0 END) AS decisions,
           SUM(CASE WHEN e.kind = 'decision' AND e.correct = 1 THEN 1 ELSE 0 END) AS correctSteps,
           COUNT(DISTINCT CASE WHEN e.kind = 'hint' THEN e.step_key END) AS hintedSteps
    FROM practical_runs r
    JOIN enrollments n ON n.user_id = r.user_id AND n.batch_id = r.batch_id
    JOIN users u ON u.id = r.user_id AND u.active = 1
    JOIN practical_events e ON e.run_id = r.id
    WHERE r.batch_id = ? AND r.completed_at IS NOT NULL
    GROUP BY r.id HAVING decisions = 4
    ORDER BY r.completed_at, r.rowid
  `).all(batchId);
  const histories = new Map();
  for (const row of rows) {
    if (!histories.has(row.user_id)) histories.set(row.user_id, []);
    histories.get(row.user_id).push(row);
  }
  return [...histories.values()].map(history => {
    const latest = history.at(-1);
    const features = featuresFromHistory(history);
    return {
      userId: latest.user_id, name: latest.name, completedRuns: history.length,
      lastIndependent: Boolean(independent(latest)),
      score: features ? predictPractice(model, features) : null,
    };
  });
}

export function labReport(db, batch, now) {
  const today = asDay(now);
  const since = asDay(Date.parse(today) - 29 * day);
  const equipment = db.prepare(`
    SELECT e.id, e.label, e.created_day AS trackedFrom,
           f.trained_on AS trainedOn, f.evidence,
           COUNT(d.day) AS loggedDays, SUM(d.available_minutes) AS availableMinutes,
           SUM(d.used_minutes) AS usedMinutes
    FROM lab_equipment e
    LEFT JOIN lab_daily_usage d ON d.equipment_id = e.id AND d.day BETWEEN ? AND ?
    LEFT JOIN lab_faculty_training f ON f.equipment_id = e.id AND f.trainer_id = ?
    WHERE e.batch_id = ? GROUP BY e.id ORDER BY e.label
  `).all(since, today, batch.trainer_id, batch.id).map(item => {
    const start = item.trackedFrom > since ? item.trackedFrom : since;
    const trackedDays = Math.max(0, (Date.parse(today) - Date.parse(start)) / day + 1);
    return { ...item, trackedDays };
  });
  const totals = equipment.reduce((sum, item) => ({
    used: sum.used + (item.usedMinutes ?? 0),
    available: sum.available + (item.availableMinutes ?? 0),
    loggedDays: sum.loggedDays + item.loggedDays,
    trackedDays: sum.trackedDays + item.trackedDays,
    facultyCovered: sum.facultyCovered + Number(Boolean(item.trainedOn)),
  }), { used: 0, available: 0, loggedDays: 0, trackedDays: 0, facultyCovered: 0 });
  const entries = db.prepare(`
    SELECT d.equipment_id AS equipmentId, e.label, d.day,
           d.available_minutes AS available, d.used_minutes AS used
    FROM lab_daily_usage d JOIN lab_equipment e ON e.id = d.equipment_id
    WHERE e.batch_id = ? AND d.day BETWEEN ? AND ?
    ORDER BY d.day DESC, e.label
  `).all(batch.id, since, today);
  return {
    batchId: batch.id, since, today, equipment, entries,
    leadTrainerId: batch.trainer_id, leadTrainer: batch.trainer_id ? db.prepare('SELECT name FROM users WHERE id=? AND active=1').get(batch.trainer_id)?.name ?? null : null,
    totals: { ...totals, utilisation: share(totals.used, totals.available) },
    learners: practiceEvidence(db, batch.id),
    benchmark: {
      version: model.version, trainingLearners: model.trainingLearners, testLearners: model.testLearners,
      testExamples: model.testExamples, testPasses: model.testPasses,
      evaluation: model.evaluation, baseline: model.baseline,
    },
  };
}

function recordedDay(value, now) {
  const result = date(value, 'Record date');
  requireValue(result <= asDay(now), 400, 'Choose today or an earlier date.');
  return result;
}

export function labRoute(db, { user, method, url, body, now }) {
  role(user, 'admin', 'trainer');
  const batch = batchAccess(db, user, method === 'GET' ? url.searchParams.get('batchId') : body.batchId);
  const path = url.pathname;
  if (method === 'GET' && path === '/api/lab/overview') {
    return { status: 200, body: labReport(db, batch, now) };
  }
  if (method === 'POST' && path === '/api/lab/equipment') {
    const label = string(body.label, 'Station label', { max: 80 });
    const trackedFrom = recordedDay(body.trackedFrom, now);
    const id = randomUUID();
    transaction(db, () => {
      db.prepare('INSERT INTO lab_equipment(id,batch_id,label,created_day) VALUES(?,?,?,?)')
        .run(id, batch.id, label, trackedFrom);
      audit(db, user, 'lab.equipment_registered', 'equipment', id);
    });
    return { status: 201, body: { id } };
  }
  const isUsage = method === 'PUT' && path === '/api/lab/usage';
  const isFaculty = method === 'PUT' && path === '/api/lab/faculty';
  if (!isUsage && !isFaculty) return null;
  if (isFaculty) role(user, 'admin');
  const stationId = string(body.equipmentId, 'Station', { max: 120 });
  const station = db.prepare('SELECT * FROM lab_equipment WHERE id=? AND batch_id=?').get(stationId, batch.id);
  requireValue(station, 404, 'Station not found in this batch.');
  const when = recordedDay(body.day, now);
  if (isUsage) {
    requireValue(when >= station.created_day, 400, 'Date precedes the station tracking start.');
    const available = integer(body.available, 'Available minutes', 0, 1440);
    const used = integer(body.used, 'Used minutes', 0, available);
    transaction(db, () => {
      db.prepare(`
        INSERT INTO lab_daily_usage(equipment_id,day,available_minutes,used_minutes,updated_by)
        VALUES(?,?,?,?,?) ON CONFLICT(equipment_id,day) DO UPDATE SET
        available_minutes=excluded.available_minutes, used_minutes=excluded.used_minutes, updated_by=excluded.updated_by
      `).run(station.id, when, available, used, user.id);
      audit(db, user, 'lab.usage_recorded', 'equipment', station.id, { day: when, available, used });
    });
  } else {
    requireValue(batch.trainer_id && db.prepare('SELECT 1 FROM users WHERE id=? AND active=1').get(batch.trainer_id), 409, 'Assign an active lead trainer first.');
    requireValue(body.trainerId === batch.trainer_id, 409, 'The lead trainer changed. Refresh the workspace.');
    const evidence = string(body.evidence, 'Evidence reference', { max: 300 });
    transaction(db, () => {
      db.prepare(`
        INSERT INTO lab_faculty_training(equipment_id,trainer_id,evidence,trained_on,recorded_by)
        VALUES(?,?,?,?,?) ON CONFLICT(equipment_id,trainer_id) DO UPDATE SET
        evidence=excluded.evidence, trained_on=excluded.trained_on, recorded_by=excluded.recorded_by
      `).run(station.id, batch.trainer_id, evidence, when, user.id);
      audit(db, user, 'lab.faculty_attested', 'equipment', station.id, { day: when, trainerId: batch.trainer_id });
    });
  }
  return { status: 200, body: { ok: true } };
}
