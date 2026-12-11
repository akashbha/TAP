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
 const userCols=new Set(db.prepare('PRAGMA table_info(users)').all().map(c=>c.name));
 if(!userCols.has('email_verified'))db.exec('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 1 CHECK(email_verified IN (0,1));');
 if(!userCols.has('email_verified_at'))db.exec('ALTER TABLE users ADD COLUMN email_verified_at INTEGER;');
 if(!userCols.has('avatar_url'))db.exec("ALTER TABLE users ADD COLUMN avatar_url TEXT NOT NULL DEFAULT '';");
 return db;
}
export function transaction(db,operation){db.exec('BEGIN IMMEDIATE');try{const value=operation();db.exec('COMMIT');return value}catch(error){db.exec('ROLLBACK');throw error}}
export function audit(db,user,action,type,id,details={}){db.prepare('INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES(?,?,?,?,?)').run(user?.id??null,action,type,String(id),JSON.stringify(details))}
