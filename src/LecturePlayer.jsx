import React,{useEffect,useRef} from 'react';

const clips=new Map([
 ['https://cs50.harvard.edu/sql/weeks/0/','vHYeChEf2lA'],
 ['https://cs50.harvard.edu/sql/weeks/1/','_2t18Hy9Z0Y'],
 ['https://cs50.harvard.edu/sql/weeks/5/','qa5-mKVSQHQ'],
 ...[
  ['lecture-2-data-structures-and-dynamic-arrays','CHhwJjR0mZA'],
  ['lecture-4-hashing','Nu8YGneFCWE'],
  ['lecture-9-breadth-first-search','oFVYVzlvk9c']
 ].map(([slug,id])=>['https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/resources/'+slug+'/',id])
]);
function videoId(url){
 if(clips.has(url))return clips.get(url);
 return /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/.exec(url)?.[1];
}
export default function LecturePlayer({lesson}){
 const frame=useRef(null);
 const id=videoId(lesson.lecture_url);
 const host='https://www.youtube-nocookie.com';
 useEffect(()=>{
  const pause=()=>frame.current?.contentWindow?.postMessage(JSON.stringify({event:'command',func:'pauseVideo',args:[]}),host);
  const visibility=()=>{if(document.hidden)pause()};
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('pagehide',pause);
  return ()=>{document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',pause)};
 },[id]);
 if(!id)return null;
 const params=new URLSearchParams({enablejsapi:'1',playsinline:'1'});
 if(typeof window!=='undefined')params.set('origin',window.location.origin);
 return <iframe key={id} className="embedded-lecture" ref={frame} title={lesson.lecture_title+' video player'} src={host+'/embed/'+id+'?'+params} referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; fullscreen" allowFullScreen/>;
}
