import {createHash} from 'node:crypto';
import {batchAccess} from './service.mjs';
import {requireValue,string,integer} from './security.mjs';
import {audit,transaction} from './db.mjs';
import {batchAudienceIds} from './realtime.mjs';
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0,32);
function conversationRecipients(db,c){
 return c.kind==='direct'?[c.user_a,c.user_b]:batchAudienceIds(db,c.batch_id);
}
export function canContact(db,user,target){
 if(!target?.active||target.id===user.id)return false;
 if(user.role==='admin'||(user.role==='trainer'&&['admin','trainer'].includes(target.role)))return true;
 if(user.role==='trainer')return Boolean(db.prepare('SELECT 1 FROM enrollments e JOIN batches b ON b.id=e.batch_id WHERE b.trainer_id=? AND e.user_id=?').get(user.id,target.id));
 if(target.role==='trainer')return Boolean(db.prepare('SELECT 1 FROM enrollments e JOIN batches b ON b.id=e.batch_id WHERE e.user_id=? AND b.trainer_id=?').get(user.id,target.id));
 return Boolean(db.prepare('SELECT 1 FROM enrollments a JOIN enrollments b ON b.batch_id=a.batch_id WHERE a.user_id=? AND b.user_id=?').get(user.id,target.id));
}
export function conversationAccess(db,user,id){
 const row=db.prepare('SELECT * FROM conversations WHERE id=?').get(id);requireValue(row,404,'Conversation not found.');
 if(row.kind==='batch'){batchAccess(db,user,row.batch_id);return row;}
 requireValue([row.user_a,row.user_b].includes(user.id),403,'This is a private conversation.');
 const other=db.prepare('SELECT id,role,active FROM users WHERE id=?').get(row.user_a===user.id?row.user_b:row.user_a);
 requireValue(canContact(db,user,other)||(user.role==='trainee'&&Boolean(other?.active)&&other?.role==='admin'),403,'This conversation is no longer available under your current access.');return row;
}
function descriptor(db,user,c){
 const direct=c.kind==='direct',other=direct?db.prepare('SELECT id,name,role,avatar_url,headline,department FROM users WHERE id=?').get(c.user_a===user.id?c.user_b:c.user_a):null;
 const last=db.prepare('SELECT m.id,m.body,m.created_at,u.name sender_name FROM messages m JOIN users u ON u.id=m.sender_id WHERE conversation_id=? ORDER BY m.id DESC LIMIT 1').get(c.id);
 const read=db.prepare('SELECT last_message_id FROM conversation_reads WHERE conversation_id=? AND user_id=?').get(c.id,user.id)?.last_message_id||0;
 const unread=db.prepare('SELECT COUNT(*) n FROM messages WHERE conversation_id=? AND id>? AND sender_id<>?').get(c.id,read,user.id).n;
 return {id:c.id,kind:c.kind,batchId:c.batch_id,title:other?.name||db.prepare('SELECT name FROM batches WHERE id=?').get(c.batch_id)?.name,recipient:other?{id:other.id,name:other.name,role:other.role,avatarUrl:other.avatar_url||'',headline:other.headline||'',department:other.department||''}:null,unread,lastMessage:last?{id:last.id,text:last.body.slice(0,120),senderName:last.sender_name,createdAt:last.created_at}:null};
}
export function messagingRoute(db,{user,method,path,body,now,url,realtime}){
 if(method==='GET'&&path==='/api/messaging'){
  const contacts=db.prepare('SELECT id,name,role,active,avatar_url,headline,department FROM users WHERE active=1 ORDER BY name').all().filter(u=>canContact(db,user,u)).map(({id,name,role,avatar_url,headline,department})=>({id,name,role,avatarUrl:avatar_url||'',headline:headline||'',department:department||''}));
  const allowed=db.prepare('SELECT * FROM conversations').all().filter(c=>{try{conversationAccess(db,user,c.id);return true}catch{return false}}).map(c=>descriptor(db,user,c));
  const batches=(user.role==='admin'?db.prepare('SELECT id,name FROM batches ORDER BY name').all():user.role==='trainer'?db.prepare('SELECT id,name FROM batches WHERE trainer_id=? ORDER BY name').all(user.id):db.prepare('SELECT b.id,b.name FROM batches b JOIN enrollments e ON e.batch_id=b.id WHERE e.user_id=? ORDER BY b.name').all(user.id));
  const conversations=[...allowed,...batches.filter(b=>!allowed.some(c=>c.batchId===b.id)).map(b=>({id:`batch-${hash(b.id)}`,kind:'batch',batchId:b.id,title:b.name,unread:0,lastMessage:null}))].sort((a,b)=>(b.lastMessage?.createdAt||0)-(a.lastMessage?.createdAt||0));
  return {status:200,body:{contacts,conversations,unread:conversations.reduce((n,c)=>n+c.unread,0)}};
 }
 if(method==='POST'&&path==='/api/messaging/direct'){
  const target=db.prepare('SELECT id,name,role,active FROM users WHERE id=?').get(string(body.recipientId,'Recipient'));
  requireValue(canContact(db,user,target),403,user.role==='trainee'&&target?.role==='admin'?'Trainees cannot start direct messages with administrators. Contact your trainer or use batch discussions.':'Choose an active contact within your workspace.');const ids=[user.id,target.id].sort(),id=`direct-${hash(ids)}`;
  db.prepare("INSERT OR IGNORE INTO conversations(id,kind,user_a,user_b,created_at) VALUES(?,'direct',?,?,?)").run(id,...ids,now);
  realtime?.emitToUsers([user.id,target.id],'messaging.updated',{conversationId:id,kind:'direct'});
  return {status:200,body:descriptor(db,user,conversationAccess(db,user,id))};
 }
 let match;
 if(method==='PUT' && path==='/api/messaging/pin'){
   requireValue(Number.isInteger(body?.id)&&body.id>0,400,'Choose a valid message.');
   requireValue(typeof body?.pin==='boolean',400,'Specify whether to pin or unpin the message.');
   const message=db.prepare('SELECT conversation_id FROM messages WHERE id=?').get(body.id);requireValue(message,404,'Message unavailable.');const conv=conversationAccess(db,user,message.conversation_id);
   requireValue(conv.kind==='direct'||['admin','trainer'].includes(user.role),403,'Only trainers or admins can pin messages in batch discussions.');
   const existing=db.prepare('SELECT pinned_by FROM message_pins WHERE message_id=?').get(body.id);
   if(body.pin){
    db.prepare('INSERT OR IGNORE INTO message_pins VALUES(?,?,?)').run(body.id,user.id,now);
   }else{
    requireValue(!existing||existing.pinned_by===user.id||['admin','trainer'].includes(user.role),403,'Only staff or the person who pinned this message can unpin it.');
    db.prepare('DELETE FROM message_pins WHERE message_id=?').run(body.id);
   }
   realtime?.emitToUsers(conversationRecipients(db,conv),'messaging.updated',{conversationId:conv.id,messageId:body.id,pinned:Boolean(body.pin)});
   return {status:200,body:{ok:true}};
 }
 if(method==='POST'&&(match=path.match(/^\/api\/messaging\/batches\/([^/]+)$/))){batchAccess(db,user,match[1]);const id=`batch-${hash(match[1])}`;db.prepare("INSERT OR IGNORE INTO conversations(id,kind,batch_id,created_at) VALUES(?,'batch',?,?)").run(id,match[1],now);const conv=conversationAccess(db,user,id);realtime?.emitToUsers([user.id],'messaging.updated',{conversationId:id,kind:'batch',batchId:match[1]});return {status:200,body:descriptor(db,user,conv)};}
 if((match=path.match(/^\/api\/messaging\/conversations\/([^/]+)\/messages$/))){
  const c=conversationAccess(db,user,match[1]);
  if(method==='GET'){
   const before=url.searchParams.get('before'),after=url.searchParams.get('after');requireValue(!(before&&after),400,'Choose one message cursor.');
   for(const value of [before,after].filter(Boolean))requireValue(/^\d+$/.test(value)&&Number.isSafeInteger(Number(value)),400,'Invalid message cursor.');
   const rows=after?db.prepare('SELECT m.*,u.name sender_name,u.role sender_role,u.avatar_url sender_avatar FROM messages m JOIN users u ON u.id=m.sender_id WHERE conversation_id=? AND m.id>? ORDER BY m.id LIMIT 101').all(c.id,Number(after)):db.prepare('SELECT m.*,u.name sender_name,u.role sender_role,u.avatar_url sender_avatar FROM messages m JOIN users u ON u.id=m.sender_id WHERE conversation_id=? AND m.id<? ORDER BY m.id DESC LIMIT 51').all(c.id,before?Number(before):Number.MAX_SAFE_INTEGER);
   const limit=after?100:50,more=rows.length>limit,visible=rows.slice(0,limit);if(!after)visible.reverse();
   const otherRead=c.kind==='direct'?db.prepare('SELECT last_message_id FROM conversation_reads WHERE conversation_id=? AND user_id=?').get(c.id,c.user_a===user.id?c.user_b:c.user_a)?.last_message_id||0:0;
   return {status:200,body:{conversation:descriptor(db,user,c),messages:visible.map(m=>({id:m.id,pinned:Boolean(db.prepare("SELECT 1 FROM message_pins WHERE message_id=?").get(m.id)),senderId:m.sender_id,senderName:m.sender_name,senderRole:m.sender_role,senderAvatarUrl:m.sender_avatar||'',text:m.body,createdAt:m.created_at,own:m.sender_id===user.id,read:c.kind==='direct'&&m.sender_id===user.id&&otherRead>=m.id})),hasMore:more,readThrough:otherRead}};
  }
  if(method==='POST'){
   const text=string(body.text,'Message',{max:4000}),clientId=string(body.clientId,'Message reference',{max:100});
   const previous=db.prepare('SELECT id FROM messages WHERE conversation_id=? AND sender_id=? AND client_id=?').get(c.id,user.id,clientId);if(previous)return {status:200,body:{id:previous.id}};
   requireValue(db.prepare('SELECT COUNT(*) n FROM messages WHERE sender_id=? AND created_at>?').get(user.id,now-60000).n<30,429,'Please wait a moment before sending more messages.');
   const id=transaction(db,()=>{const inserted=db.prepare('INSERT INTO messages(conversation_id,sender_id,body,client_id,created_at) VALUES(?,?,?,?,?)').run(c.id,user.id,text,clientId,now);audit(db,user,'message.sent','conversation',c.id);return Number(inserted.lastInsertRowid)});
   realtime?.emitToUsers(conversationRecipients(db,c),'messaging.updated',{conversationId:c.id,kind:c.kind,batchId:c.batch_id||null,messageId:id,senderId:user.id});
   return {status:201,body:{id}};
  }
 }
 if(method==='PUT'&&(match=path.match(/^\/api\/messaging\/conversations\/([^/]+)\/read$/))){const c=conversationAccess(db,user,match[1]),id=integer(body.lastMessageId,'Message',0,Number.MAX_SAFE_INTEGER);requireValue(id===0||db.prepare('SELECT 1 FROM messages WHERE id=? AND conversation_id=?').get(id,c.id),400,'Message does not belong to this conversation.');db.prepare('INSERT INTO conversation_reads(conversation_id,user_id,last_message_id,updated_at) VALUES(?,?,?,?) ON CONFLICT(conversation_id,user_id) DO UPDATE SET last_message_id=MAX(last_message_id,excluded.last_message_id),updated_at=excluded.updated_at').run(c.id,user.id,id,now);realtime?.emitToUsers(conversationRecipients(db,c),'messaging.read',{conversationId:c.id,readerId:user.id,lastMessageId:id});return {status:200,body:{ok:true}};}
 return null;
}
