import {useEffect} from 'react';
import {api} from './api';

// Credit only intervals the native player reports as played and contiguous with the saved prefix.
export function useLessonWatch(video,lesson,saved,report){
 useEffect(()=>{
  const el=video.current;
  if(!el||!lesson.video_url)return;
  let frontier=0,ready=false,disposed=false,pending=false,dirty=false,lastSent=0,restored=false;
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
  async function flush(){
   sample();
   if(!ready||!Number.isFinite(el.duration)||!frontier)return;
   if(pending){dirty=true;return}
   pending=true;lastSent=Date.now();
   try{await api(endpoint,{method:'PUT',body:{frontier,duration:el.duration},keepalive:true})}
   catch(e){if(!disposed)report(e.message)}
   finally{pending=false;if(dirty){dirty=false;void flush()}}
  }
  function tick(){sample();if(Date.now()-lastSent>=5000)void flush()}
  function seek(){if(!ready)return;sample();if(el.currentTime>frontier+.05)el.currentTime=frontier}
  function visibility(){if(document.hidden){el.pause();void flush()}}
  function play(){if(document.hidden||!ready)el.pause()}
  const events={loadedmetadata:restore,play,seeking:seek,timeupdate:tick,pause:flush,ended:flush};
  for(const [key,fn] of Object.entries(events))el.addEventListener(key,fn);
  document.addEventListener('visibilitychange',visibility);
  api(endpoint).then(data=>{if(disposed)return;frontier=data.frontier;ready=true;restore()}).catch(e=>{if(!disposed)report(e.message)});
  return ()=>{disposed=true;document.removeEventListener('visibilitychange',visibility);for(const [key,fn] of Object.entries(events))el.removeEventListener(key,fn);el.pause();void flush()};
 },[lesson.id,lesson.video_url,video]);
}
