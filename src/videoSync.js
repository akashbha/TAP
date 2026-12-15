const flushers=new Set();
let loggingOut=false;

export function isLoggingOut(){
 return loggingOut;
}

export function setLoggingOut(value){
 loggingOut=Boolean(value);
}

/** Register an active video sync callback that pauses and flushes progress before logout. */
export function registerVideoFlush(fn){
 flushers.add(fn);
 return ()=>flushers.delete(fn);
}

/** Pause active video elements and flush pending watch/playback updates within a bounded timeout. */
export async function flushVideoBeforeLogout(timeoutMs=2500){
 if(!flushers.size)return;
 const controller=typeof AbortController==='undefined'?null:new AbortController();
 let timer=null;
 try{
  const tasks=Array.from(flushers).map(fn=>Promise.resolve().then(()=>fn(controller?.signal)).catch(()=>{}));
  await Promise.race([
   Promise.allSettled(tasks),
   new Promise(resolve=>{
    timer=setTimeout(()=>{controller?.abort();resolve()},timeoutMs);
   })
  ]);
 }finally{
  if(timer)clearTimeout(timer);
 }
}
