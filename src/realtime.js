import{useEffect,useRef,useState}from 'react';

const EVENT_TYPES=['connected','workspace.updated','messaging.updated','messaging.read','study.updated','practical.updated','discovery.updated','discussion.updated','session.revoked'];
const listeners=new Map();
const statusListeners=new Set();
let source=null;
let status='idle';
let active=false;
let hadConnected=false;
let needsSync=false;

function setStatus(next){
  if(status===next)return;
  status=next;
  for(const fn of statusListeners){try{fn(next)}catch{}}
}

function emit(type,payload={}){
  const set=listeners.get(type);
  if(set){
    for(const fn of [...set]){try{fn(payload,type)}catch{}}
  }
  const all=listeners.get('*');
  if(all){
    for(const fn of [...all]){try{fn(payload,type)}catch{}}
  }
}

export function getRealtimeStatus(){return status}

export function subscribeRealtime(events,handler){
  const list=Array.isArray(events)?events:[events];
  for(const type of list){
    if(!type)continue;
    let set=listeners.get(type);
    if(!set){set=new Set();listeners.set(type,set)}
    set.add(handler);
  }
  return()=>{
    for(const type of list){
      const set=listeners.get(type);
      if(!set)continue;
      set.delete(handler);
      if(!set.size)listeners.delete(type);
    }
  };
}

export function startRealtime(){
  if(typeof EventSource==='undefined'||active)return;
  active=true;
  hadConnected=false;
  needsSync=false;
  setStatus('connecting');
  source=new EventSource('/api/events',{withCredentials:true});
  source.addEventListener('open',()=>{
    setStatus('connected');
    if(hadConnected&&needsSync){
      needsSync=false;
      emit('realtime.reconnected',{});
    }
  });
  for(const type of EVENT_TYPES){
    source.addEventListener(type,event=>{
      let payload={};
      try{payload=event?.data?JSON.parse(event.data):{}}catch{}
      if(type==='connected'){
        setStatus('connected');
        if(hadConnected&&needsSync){
          needsSync=false;
          emit('realtime.reconnected',payload);
        }
        hadConnected=true;
      }
      emit(type,payload);
    });
  }
  source.addEventListener('error',()=>{
    if(!active)return;
    if(hadConnected)needsSync=true;
    setStatus(source?.readyState===EventSource.CLOSED?'offline':'reconnecting');
  });
}

export function stopRealtime(){
  active=false;
  hadConnected=false;
  needsSync=false;
  if(source){
    try{source.close()}catch{}
    source=null;
  }
  setStatus('idle');
}

export function useRealtime(events,handler){
  const ref=useRef(handler);
  ref.current=handler;
  const key=Array.isArray(events)?events.join('|'):String(events||'');
  useEffect(()=>{
    const list=key?key.split('|'):[];
    if(!list.length)return;
    return subscribeRealtime(list,(payload,type)=>ref.current?.(payload,type));
  },[key]);
}

export function useRealtimeStatus(){
  const [value,setValue]=useState(getRealtimeStatus);
  useEffect(()=>{
    setValue(getRealtimeStatus());
    statusListeners.add(setValue);
    return()=>statusListeners.delete(setValue);
  },[]);
  return value;
}
