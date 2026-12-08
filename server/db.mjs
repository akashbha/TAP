import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
export const projectRoot=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export function connectDatabase(path=process.env.DATABASE_PATH||resolve(projectRoot,'data/learnspace.db')){
 if(path!==':memory:')mkdirSync(dirname(resolve(path)),{recursive:true});
 const db=new DatabaseSync(path);db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
 if(path!==':memory:')db.exec('PRAGMA journal_mode=WAL;');
 db.exec(readFileSync(resolve(projectRoot,'server/schema.sql'),'utf8'));
 db.exec(readFileSync(resolve(projectRoot,'server/practical.sql'),'utf8'));
 db.exec(readFileSync(resolve(projectRoot,'server/lab-schema.sql'),'utf8'));
 return db;
}
export function transaction(db,operation){db.exec('BEGIN IMMEDIATE');try{const value=operation();db.exec('COMMIT');return value}catch(error){db.exec('ROLLBACK');throw error}}
export function audit(db,user,action,type,id,details={}){db.prepare('INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES(?,?,?,?,?)').run(user?.id??null,action,type,String(id),JSON.stringify(details))}
