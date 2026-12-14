import {randomBytes,scrypt,timingSafeEqual,createHash} from 'node:crypto';
import {promisify} from 'node:util';
const derive=promisify(scrypt);
export const token=()=>randomBytes(32).toString('base64url');
export const digest=value=>createHash('sha256').update(value).digest('hex');
export async function hashPassword(password){
 const salt=randomBytes(16).toString('hex');
 const key=await derive(password,salt,64,{N:16384,r:8,p:1});
 return `scrypt$${salt}$${key.toString('hex')}`;
}
export async function verifyPassword(password,encoded){
 const [scheme,salt,stored]=encoded.split('$');
 if(scheme!=='scrypt'||!salt||!stored)return false;
 const key=await derive(password,salt,64,{N:16384,r:8,p:1});
 const expected=Buffer.from(stored,'hex');
 return key.length===expected.length&&timingSafeEqual(key,expected);
}
export class HttpError extends Error{constructor(status,message){super(message);this.status=status}}
export const requireValue=(condition,status,message)=>{if(!condition)throw new HttpError(status,message)};
export function string(value,label,{min=1,max=200}={}){
 requireValue(typeof value==='string'&&value.trim().length>=min&&value.trim().length<=max,400,`${label} must contain ${min}–${max} characters.`);
 return value.trim();
}
export function email(value){const result=string(value,'Email',{max:200}).toLowerCase();requireValue(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result),400,'Enter a valid email address.');return result}
export function integer(value,label,min,max){requireValue(Number.isInteger(value)&&value>=min&&value<=max,400,`${label} must be an integer from ${min} to ${max}.`);return value}
export function date(value,label='Date'){
 requireValue(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value,400,`${label} must be a valid date.`);return value;
}
export function videoUrl(value=''){
 if(!value)return '';
 const text=string(value,'Video URL',{max:2000});if(/^\/api\/media\/[a-zA-Z0-9-]+$/.test(text))return text;let url;try{url=new URL(text)}catch{throw new HttpError(400,'Enter an HTTP or HTTPS video URL.')}
 requireValue(['http:','https:'].includes(url.protocol),400,'Video URL must use HTTP or HTTPS.');return text;
}
export function subtitleUrl(value=''){
 if(!value)return '';
 const text=string(value,'Subtitle URL',{max:2000});if(/^\/api\/media\/[a-zA-Z0-9-]+\/captions\.vtt$/.test(text))return text;let url;try{url=new URL(text)}catch{throw new HttpError(400,'Enter an HTTP or HTTPS subtitle URL.')}
 requireValue(['http:','https:'].includes(url.protocol),400,'Subtitle URL must use HTTP or HTTPS.');return text;
}
export function optionalString(value='',label='Field',{max=200}={}){
 if(value===''||value===null||value===undefined)return '';
 requireValue(typeof value==='string',400,`${label} must be text.`);
 const text=value.trim();
 requireValue(text.length<=max,400,`${label} must be ${max} characters or fewer.`);
 return text;
}
export function optionalPhone(value=''){
 const text=optionalString(value,'Phone number',{max:32});
 if(!text)return '';
 const digits=text.replace(/\D/g,'');
 requireValue(/^[+\d()\s.-]+$/.test(text)&&digits.length>=5&&digits.length<=16,400,'Enter a valid phone or WhatsApp number.');
 return text;
}
export function optionalHttpUrl(value='',label='URL'){
 const text=optionalString(value,label,{max:300});
 if(!text)return '';
 let url;try{url=new URL(text)}catch{throw new HttpError(400,`${label} must be a valid HTTP or HTTPS link.`)}
 requireValue(['http:','https:'].includes(url.protocol),400,`${label} must use HTTP or HTTPS.`);
 return text;
}
export function skillsList(value=[]){
 requireValue(Array.isArray(value),400,'Skills must be a list of tags.');
 const seen=new Set(),out=[];
 for(const item of value){
  requireValue(typeof item==='string',400,'Each skill must be text.');
  const tag=item.trim();
  if(!tag)continue;
  requireValue(tag.length<=36,400,'Each skill tag must be 36 characters or fewer.');
  const key=tag.toLowerCase();
  if(!seen.has(key)){seen.add(key);out.push(tag);}
 }
 requireValue(out.length<=12,400,'Choose up to 12 skill tags.');
 return JSON.stringify(out);
}
export function avatarDataUrl(value=''){
 if(value==='')return '';
 requireValue(typeof value==='string'&&value.length<=360000,400,'Profile photo exceeds the 256 KB limit.');
 const match=value.match(/^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/]+={0,2})$/);
 requireValue(match,400,'Profile photo must be a PNG, JPEG, WebP, or GIF image.');
 const buf=Buffer.from(match[2],'base64');
 requireValue(buf.length>0&&buf.length<=256*1024,400,'Profile photo must be 256 KB or smaller.');
 const kind=match[1];
 const isPng=kind==='png'&&buf[0]===0x89&&buf[1]===0x50&&buf[2]===0x4e&&buf[3]===0x47;
 const isJpeg=kind==='jpeg'&&buf[0]===0xff&&buf[1]===0xd8&&buf[2]===0xff;
 const isGif=kind==='gif'&&buf.slice(0,4).toString('ascii')==='GIF8';
 const isWebp=kind==='webp'&&buf.slice(0,4).toString('ascii')==='RIFF'&&buf.slice(8,12).toString('ascii')==='WEBP';
 requireValue(isPng||isJpeg||isGif||isWebp,400,'Profile photo file signature does not match an allowed image.');
 return value;
}
export function csv(rows){return rows.map(row=>row.map(value=>{let s=String(value??'');if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}).join(',')).join('\r\n')}
