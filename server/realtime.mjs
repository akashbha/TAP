/**
 * Lightweight in-process pub/sub and Server-Sent Events (SSE) hub.
 * All deliveries are scoped to authorized user IDs by the server before emission.
 */
export function createRealtimeHub() {
 const clients = new Set();
 const listeners = new Map();

 function sendFrame(res, event, data) {
  if (res.writableEnded || res.destroyed) return false;
  try {
   res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
   return true;
  } catch {
   return false;
  }
 }

 function attach(req, res, user, sessionHash) {
  const client = { res, userId: user.id, role: user.role, sessionHash, heartbeat: null, close };
  function close() {
   if (!clients.delete(client)) return;
   if (client.heartbeat) clearInterval(client.heartbeat);
   if (!res.writableEnded && !res.destroyed) {
    try { res.end(); } catch {}
   }
  }
  clients.add(client);
  sendFrame(res, 'connected', { userId: user.id, role: user.role, ts: Date.now() });
  client.heartbeat = setInterval(() => {
   if (res.writableEnded || res.destroyed) { close(); return; }
   try { res.write(': ping\n\n'); } catch { close(); }
  }, 20000);
  client.heartbeat.unref?.();
  req.on('close', close);
  res.on('close', close);
  res.on('error', close);
  return close;
 }

 function emitToUsers(userIds, event, data = {}) {
  const targets = new Set([...userIds].filter(Boolean));
  if (!targets.size) return;
  for (const client of clients) {
   if (targets.has(client.userId)) sendFrame(client.res, event, data);
  }
  for (const id of targets) {
   const set = listeners.get(id);
   if (set) for (const fn of set) try { fn(event, data); } catch {}
  }
 }

 function emitToAllAuthenticated(event, data = {}) {
  for (const client of clients) sendFrame(client.res, event, data);
  for (const set of listeners.values()) for (const fn of set) try { fn(event, data); } catch {}
 }

 function revokeSession(sessionHash) {
  for (const client of [...clients]) {
   if (client.sessionHash === sessionHash) {
    sendFrame(client.res, 'session.revoked', { reason: 'signed_out' });
    client.close();
   }
  }
 }

 function revokeUser(userId) {
  for (const client of [...clients]) {
   if (client.userId === userId) {
    sendFrame(client.res, 'session.revoked', { reason: 'revoked' });
    client.close();
   }
  }
  const set = listeners.get(userId);
  if (set) for (const fn of set) try { fn('session.revoked', { reason: 'revoked' }); } catch {}
 }

 function revokeUserExcept(userId, keepSessionHash) {
  for (const client of [...clients]) {
   if (client.userId === userId && client.sessionHash !== keepSessionHash) {
    sendFrame(client.res, 'session.revoked', { reason: 'password_changed' });
    client.close();
   }
  }
 }

 function subscribe(userId, fn) {
  if (!listeners.has(userId)) listeners.set(userId, new Set());
  listeners.get(userId).add(fn);
  return () => { listeners.get(userId)?.delete(fn); };
 }

 function closeAll() {
  for (const client of [...clients]) client.close();
 }

 return {
  attach,
  emitToUsers,
  emitToAllAuthenticated,
  revokeSession,
  revokeUser,
  revokeUserExcept,
  subscribe,
  closeAll,
  get connectionCount() { return clients.size; }
 };
}

export function adminIds(db) {
 return db.prepare("SELECT id FROM users WHERE role='admin' AND active=1").all().map(r => r.id);
}

export function batchAudienceIds(db, batchId) {
 const trainees = db.prepare("SELECT u.id FROM enrollments e JOIN users u ON u.id=e.user_id WHERE e.batch_id=? AND u.active=1").all(batchId).map(r => r.id);
 const trainer = db.prepare('SELECT trainer_id FROM batches WHERE id=?').get(batchId)?.trainer_id;
 return [...new Set([...trainees, trainer, ...adminIds(db)].filter(Boolean))];
}

export function courseAudienceIds(db, courseId) {
 const owner = db.prepare('SELECT owner_id FROM courses WHERE id=?').get(courseId)?.owner_id;
 const trainees = db.prepare('SELECT DISTINCT u.id FROM batch_courses bc JOIN enrollments e ON e.batch_id=bc.batch_id JOIN users u ON u.id=e.user_id WHERE bc.course_id=? AND u.active=1').all(courseId).map(r => r.id);
 const trainers = db.prepare('SELECT DISTINCT b.trainer_id FROM batch_courses bc JOIN batches b ON b.id=bc.batch_id WHERE bc.course_id=? AND b.trainer_id IS NOT NULL').all(courseId).map(r => r.trainer_id);
 return [...new Set([owner, ...trainees, ...trainers, ...adminIds(db)].filter(Boolean))];
}

export function learnerStaffIds(db, learnerId) {
 const trainers = db.prepare('SELECT DISTINCT b.trainer_id FROM enrollments e JOIN batches b ON b.id=e.batch_id WHERE e.user_id=? AND b.trainer_id IS NOT NULL').all(learnerId).map(r => r.trainer_id);
 return [...new Set([learnerId, ...trainers, ...adminIds(db)].filter(Boolean))];
}

export function emitToBatch(db, realtime, batchId, event, data = {}) {
 if (realtime && batchId) realtime.emitToUsers(batchAudienceIds(db, batchId), event, data);
}

export function emitToCourse(db, realtime, courseId, event, data = {}) {
 if (realtime && courseId) realtime.emitToUsers(courseAudienceIds(db, courseId), event, data);
}

export function emitToLearnerStaff(db, realtime, learnerId, event, data = {}) {
 if (realtime && learnerId) realtime.emitToUsers(learnerStaffIds(db, learnerId), event, data);
}

export function emitToAdmins(db, realtime, event, data = {}) {
 if (realtime) realtime.emitToUsers(adminIds(db), event, data);
}
