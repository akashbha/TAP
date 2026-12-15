import {isLoggingOut} from './videoSync';
let csrf='';
const inFlightGets=new Map();
export function setCsrf(value){csrf=value||''}
export async function api(path,options={}){
 const method=options.method||'GET',headers={...options.headers};
 if(method!=='GET'){headers['Content-Type']='application/json';if(csrf)headers['X-CSRF-Token']=csrf}
 if(method==='GET'&&!options.signal&&inFlightGets.has(path))return inFlightGets.get(path);
 const run=(async()=>{
  const signal=options.signal||(typeof AbortSignal!=='undefined'&&AbortSignal.timeout?AbortSignal.timeout(15000):undefined);
  const response=await fetch('/api'+path,{credentials:'same-origin',...options,signal,method,headers,body:options.body===undefined?undefined:JSON.stringify(options.body)});
  const result=await response.json().catch(()=>({error:'The server returned an unreadable response.'}));
  if(!response.ok){if(response.status===401&&!path.includes('/auth/')&&!isLoggingOut())window.dispatchEvent(new Event('session-expired'));throw new Error(result.error||'Request failed.')}
  if(method!=='GET'&&typeof window!=='undefined'&&!/^\/assistant\//.test(path)&&!isLoggingOut())window.dispatchEvent(new Event('tap-discovery-invalidate'));
  return result;
 })();
 if(method==='GET'&&!options.signal){
  inFlightGets.set(path,run);
  run.finally(()=>inFlightGets.delete(path)).catch(()=>{});
 }
 return run;
}
export async function readAttachment(file){
 if(!file)return undefined;if(file.size>10*1024*1024)throw new Error('Choose a file of at most 10 MB.');
 return new Promise((done,fail)=>{const reader=new FileReader();reader.onerror=()=>fail(new Error('The file could not be read.'));reader.onload=()=>done({name:file.name,base64:String(reader.result).split(',')[1]});reader.readAsDataURL(file)});
}
