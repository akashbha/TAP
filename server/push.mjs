import * as webpush from 'web-push';
import {requireValue} from './security.mjs';
function keys(db){
  let row=db.prepare('SELECT * FROM push_keys WHERE id=1').get();
  if(!row){const k=webpush.generateVAPIDKeys();db.prepare('INSERT OR IGNORE INTO push_keys VALUES(1,?,?)').run(k.publicKey,k.privateKey);row=db.prepare('SELECT * FROM push_keys WHERE id=1').get()}
  return row;
}
export function pushRoute(db,user,method,body){
  if(method==='GET')return {key:keys(db).public};
  const endpoint=body.endpoint;
  let u;try{u=new URL(endpoint)}catch{}
  requireValue(u?.protocol==='https:' && !u.port && !u.username && !u.password && /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]*\.notify\.windows\.com|web\.push\.apple\.com)$/.test(u.hostname),400,'Unsupported push service.');
  if(method==='DELETE')db.prepare('DELETE FROM push_devices WHERE endpoint=? AND user_id=?').run(endpoint,user.id);
  else {requireValue(method==='POST' && typeof body.keys?.auth==='string' && typeof body.keys?.p256dh==='string',400,'Invalid subscription.');db.prepare('INSERT OR REPLACE INTO push_devices VALUES(?,?,?)').run(endpoint,user.id,JSON.stringify({endpoint,keys:body.keys}));}
  return {ok:true};
}
export async function notifyUsers(db, userIds, payload) {
 const ids = [...new Set((userIds || []).filter(Boolean))];
 if (!ids.length) return;
 const placeholders = ids.map(() => '?').join(',');
 const devices = db.prepare(`SELECT * FROM push_devices WHERE user_id IN (${placeholders})`).all(...ids);
 if (!devices.length) return;
 const k = keys(db);
 const body = JSON.stringify(payload);
 await Promise.all(devices.map(async d => {
  try {
   await webpush.sendNotification(JSON.parse(d.subscription), body, {
    TTL: 86400,
    timeout: 5000,
    vapidDetails: { subject: 'mailto:notifications@example.org', publicKey: k.public, privateKey: k.private }
   });
  } catch (e) {
   if ([404, 410].includes(e.statusCode)) db.prepare('DELETE FROM push_devices WHERE endpoint=?').run(d.endpoint);
  }
 }));
}

export async function notifyAward(db, id) {
 await notifyUsers(db, [id], { title: 'Course certificate ready', body: 'Open your TAP competency record to view it.' });
}
