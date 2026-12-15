import {useEffect} from 'react';
import {api} from './api';
import {isLoggingOut,registerVideoFlush} from './videoSync';

// Credit only intervals the native player reports as played and contiguous with the saved prefix.
export function useLessonWatch(video,lesson,saved,report){
 useEffect(()=>{
  const el=video.current;
  if(!el||!lesson.video_url)return;
  let frontier=0,ready=false,disposed=false,pendingPromise=null,dirty=false,lastSent=0,lastFlushedFrontier=0,restored=false,flushedForLogout=false;
  const endpoint='/lessons/'+lesson.id+'/watch';
  function restore(){
   if(ready&&!restored&&el.readyState>=1){restored=true;el.currentTime=Math.min(saved?.position||0,frontier,el.duration)}
  }
  function sample(){
   if(!ready)return;
   for(let i=0;i<el.played.length;i++){
    if(el.played.start(i)<=frontier+.05)frontier=Math.max(frontier,el.played.end(i));
   }
  }
  async function flush({waitForPending=false,signal}={}){
   sample();
   if(!ready||!Number.isFinite(el.duration)||!frontier){
    if(waitForPending&&pendingPromise)await pendingPromise.catch(()=>{});
    return;
   }
   if(pendingPromise){
    dirty=true;
    if(waitForPending)await pendingPromise.catch(()=>{});
    else return;
   }
   if(frontier<=lastFlushedFrontier)return;
   dirty=false;
   const targetFrontier=frontier;
   lastSent=Date.now();
   const run=(async()=>{
    try{
     await api(endpoint,{method:'PUT',body:{frontier:targetFrontier,duration:el.duration},keepalive:true,signal});
     lastFlushedFrontier=Math.max(lastFlushedFrontier,targetFrontier);
    }catch(e){
     if(!disposed&&!isLoggingOut())report(e.message);
    }finally{
     pendingPromise=null;
     if(dirty&&!disposed&&!isLoggingOut()){dirty=false;await flush()}
    }
   })();
   pendingPromise=run;
   await run;
  }
  function tick(){sample();if(Date.now()-lastSent>=5000)void flush()}
  function seek(){if(!ready)return;sample();if(el.currentTime>frontier+.05)el.currentTime=frontier}
  function visibility(){if(document.hidden){el.pause();void flush()}}
  function play(){if(document.hidden||!ready||isLoggingOut())el.pause()}
  const onPause=()=>{void flush()};
  const events={loadedmetadata:restore,play,seeking:seek,timeupdate:tick,pause:onPause,ended:onPause};
  for(const [key,fn] of Object.entries(events))el.addEventListener(key,fn);
  document.addEventListener('visibilitychange',visibility);
  const unregisterFlush=registerVideoFlush(async signal=>{
   flushedForLogout=true;
   if(!el.paused)el.pause();
   await flush({waitForPending:true,signal});
  });
  api(endpoint).then(data=>{if(disposed)return;frontier=data.frontier;lastFlushedFrontier=data.frontier;ready=true;restore()}).catch(e=>{if(!disposed&&!isLoggingOut())report(e.message)});
  return ()=>{
   disposed=true;
   unregisterFlush();
   document.removeEventListener('visibilitychange',visibility);
   for(const [key,fn] of Object.entries(events))el.removeEventListener(key,fn);
   el.pause();
   if(!flushedForLogout&&!isLoggingOut())void flush();
  };
 },[lesson.id,lesson.video_url,video]);
}
