import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Play,CheckCircle2,Clock,AlertCircle,ArrowLeft,ArrowRight} from 'lucide-react';
import LecturePlayer from './LecturePlayer';
import {api} from './api';
import {useLessonWatch} from './useLessonWatch';
import {duration} from './data';
import {isLoggingOut,registerVideoFlush} from './videoSync';
export default function CourseVideo({lesson,image,saved,onSaved,onError,onPrevious,onNext,canPrevious,canNext}){
 const video=useRef(null),lastSave=useRef(0),alive=useRef(true),savedCallback=useRef(onSaved),pendingSave=useRef(null),lastSavedKey=useRef(''),flushedForLogout=useRef(false),[status,setStatus]=useState(''),[saveError,setSaveError]=useState('');
 savedCallback.current=onSaved;
 useLessonWatch(video,lesson,saved,setSaveError);
 const save=useCallback(async(force=false,el=video.current,{waitForPending=false,signal}={})=>{
  if(!el||!Number.isFinite(el.duration)||el.duration<=0)return;
  if(!force&&Date.now()-lastSave.current<10000)return;
  if(pendingSave.current){
   if(!waitForPending)return;
   await pendingSave.current.catch(()=>{});
  }
  const position=Math.min(el.currentTime,el.duration);
  const ranges=Array.from({length:el.played.length},(_,i)=>[el.played.start(i),el.played.end(i)]);
  const key=`${lesson.id}:${position.toFixed(2)}:${el.duration.toFixed(2)}:${ranges.map(r=>r.map(x=>x.toFixed(2)).join('-')).join(',')}`;
  if(force&&key===lastSavedKey.current)return;
  lastSave.current=Date.now();
  const value={position,duration:el.duration,ranges};
  const run=(async()=>{
   try{
    await api(`/lessons/${lesson.id}/playback`,{method:'PUT',body:value,keepalive:true,signal});
    lastSavedKey.current=key;
    savedCallback.current?.(value);
    if(alive.current){setStatus(`Playback saved at ${duration(Math.round(value.position))}`);setSaveError('')}
   }catch(e){
    if(alive.current&&!isLoggingOut())setSaveError(e.message);
   }finally{
    pendingSave.current=null;
   }
  })();
  pendingSave.current=run;
  await run;
 },[lesson.id]);
 useEffect(()=>{
  alive.current=true;
  flushedForLogout.current=false;
  const el=video.current;
  const hidden=()=>{if(document.visibilityState==='hidden')void save(true)};
  document.addEventListener('visibilitychange',hidden);
  const unregisterFlush=registerVideoFlush(async signal=>{
   flushedForLogout.current=true;
   if(el&&!el.paused)el.pause();
   await save(true,el,{waitForPending:true,signal});
  });
  return()=>{
   alive.current=false;
   unregisterFlush();
   document.removeEventListener('visibilitychange',hidden);
   if(!flushedForLogout.current&&!isLoggingOut())void save(true,el);
  };
 },[save]);
 if(lesson.lecture_url)return <section className="surface lecture-reference"><small>Optional lecture</small><h2>{lesson.lecture_title}</h2><p>{lesson.provider}</p><LecturePlayer lesson={lesson}/><div className="button-row"><a className="button subtle" href={lesson.lecture_url} target="_blank" rel="noopener noreferrer">Open on provider site ↗</a><a className="button subtle" href={lesson.source_url} target="_blank" rel="noopener noreferrer">Provider course page ↗</a></div><p>Complete the TAP exercise below and pass the course checkpoint to earn your TAP certificate.</p><div className="button-row"><button className="button subtle" disabled={!canPrevious} onClick={onPrevious}>Previous</button><button className="button subtle" disabled={!canNext} onClick={onNext}>Next lesson</button></div></section>;
 const isRemoteSubtitle=/^https?:/i.test(lesson.subtitle_url||'');
 return <div className="course-video"><div className="video-stage">{lesson.video_url?<video ref={video} controls disablePictureInPicture controlsList="noremoteplayback" playsInline preload="metadata" crossOrigin={isRemoteSubtitle?'anonymous':undefined} src={lesson.video_url} poster={image}  onTimeUpdate={()=>void save()} onPause={()=>void save(true)} onEnded={()=>void save(true)} onError={()=>onError?.('The video could not load right now. Please try again shortly—you can still read the lesson and save notes.')}>
 {lesson.subtitle_url&&<track kind="subtitles" src={lesson.subtitle_url} srcLang="en" label="English"/>}
 </video>:<div className="video-empty"><Play size={34}/><p>Your trainer has not added a video yet.</p></div>}<span>{lesson.localMedia?'Course video':lesson.video_url?.includes('cc0-videos')?'Sample lesson video':'Training lesson'}</span></div><div className="course-video-footer"><div><span><Clock size={14}/>{status||'Watch in this tab to unlock completion. You can replay any watched section.'}</span>{lesson.subtitle_url&&<small><CheckCircle2 size={13}/>English subtitles available in player settings</small>}{saveError&&<small role="alert"><AlertCircle size={14}/>{saveError}<button className="text-link" onClick={()=>void save(true)}>Retry save</button></small>}</div><div className="button-row"><button className="button subtle" disabled={!canPrevious} onClick={onPrevious}><ArrowLeft size={15}/>Previous</button><button className="button subtle" disabled={!canNext} onClick={onNext}>Next lesson<ArrowRight size={15}/></button></div></div></div>;
}

