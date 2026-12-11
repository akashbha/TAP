import React, {useRef, useState} from 'react';
import './print-studio.css';

const shades = ['front', 'back', 'left', 'right', 'top', 'bottom'];
const materials = {PLA:'#68c9ae', PETG:'#689ee8', TPU:'#d68dbe'};

// Each solid uses a centre position in model units, with Y measured above the bed.
export function Solid({x=0, y=0, z=0, w, h, d, color, grid=false}) {
  const placement = [
    [w,h,`translateZ(${d/2}px)`], [w,h,`rotateY(180deg) translateZ(${d/2}px)`],
    [d,h,`rotateY(-90deg) translateZ(${w/2}px)`], [d,h,`rotateY(90deg) translateZ(${w/2}px)`],
    [w,d,`rotateX(90deg) translateZ(${h/2}px)`], [w,d,`rotateX(-90deg) translateZ(${h/2}px)`]
  ];
  return <div className="ps-solid" style={{transform:`translate3d(${x}px,${-y}px,${z}px)`}}>
    {placement.map(([width,height,transform],i)=><i key={shades[i]} className={'ps-face ps-'+shades[i]+(grid && i===4?' ps-grid':'')}
      style={{width,height,left:-width/2,top:-height/2,transform,backgroundColor:color}}/>)}
  </div>;
}

// [x, y, z, width, height, depth]. The last block is the overhanging feature.
const parts = {
  stand:[[0,4,0,94,8,52],[-30,27,-10,12,46,28],[0,29,0,56,8,18],[-28,52,-19,50,6,46]],
  tray:[[0,4,0,90,8,66],[-42,16,0,6,24,66],[42,16,0,6,24,66],[0,16,-30,78,24,6],[0,16,30,78,24,6],[0,26,41,36,5,18]],
  guide:[[0,4,0,78,8,42],[-23,24,0,12,40,24],[-3,45,0,52,8,24]]
};
const defaultFace = {stand:0,tray:1,guide:2};
const poses = {stand:[0,90,-90],tray:[90,0,180],guide:[180,90,0]};

function Printer({variant, settings, inspectingSupport}) {
  const shape=parts[variant];
  const angle=poses[variant][Number(settings.orientation ?? defaultFace[variant])];
  const a=angle*Math.PI/180;
  const floor=Math.min(...shape.map(([x,y,,w,h])=>y*Math.cos(a)-x*Math.sin(a)-Math.abs(w*Math.sin(a)/2)-Math.abs(h*Math.cos(a)/2)));
  const ledge=shape.at(-1);
  const target=variant==='tray'?[0,45]:variant==='guide'?[15,0]:[-44,-35];
  const correctRegion={stand:'Rear ledge',tray:'Pull tab',guide:'Guide lip'}[variant];
  const supported=settings.support===correctRegion;
  const material=materials[settings.material] || '#c0c9ca';
  // Rotate the marker and selected support site with the workpiece.
  const supportPoint=supported?target:[25,14];
  const px=supportPoint[0]*Math.cos(a)+ledge[1]*Math.sin(a);
  const supportHeight=Math.max(2,ledge[1]*Math.cos(a)-supportPoint[0]*Math.sin(a)-floor-ledge[4]/2);
  return <>
    <Solid w={174} h={14} d={150} y={-13} color="#485565"/>
    <Solid w={160} h={5} d={138} y={-2.5} color="#74858b" grid/>
    {[-1,1].map(side=><Solid key={side} x={side*81} y={59} z={-62} w={8} h={146} d={9} color="#506075"/>)}
    <Solid x={0} y={130} z={-62} w={170} h={9} d={10} color="#566980"/>
    <Solid y={86} z={-59} w={162} h={6} d={8} color="#8192a2"/>
    <Solid x={35} y={82} z={-50} w={21} h={23} d={20} color="#323f52"/>
    <Solid x={35} y={67} z={-47} w={6} h={8} d={6} color="#d19b55"/>
    <div className="ps-solid" style={{transform:`translateY(${floor}px) rotateZ(${angle}deg)`}}>
      {shape.map(([x,y,z,w,h,d],i)=><Solid key={i} {...{x,y,z,w,h,d}} color={inspectingSupport && i===shape.length-1 && !supported?'#f4ae58':material}/>)}
    </div>
    {settings.support && settings.support!=='None' && [-4,0,4].map(dx=><Solid key={dx} x={px+dx} y={supportHeight/2} z={supportPoint[1]} w={2} h={supportHeight} d={7} color="#b28bf0"/>)}
  </>;
}

export default function PrintStudio({run, step, onEvent, staff}) {
  const [draft,setDraft]=useState(null);
  const [cursor,setCursor]=useState(null);
  const [yaw,setYaw]=useState(-28);
  const [pitch,setPitch]=useState(-19);
  const drag=useRef(null);
  const editing=Boolean(step && !staff);
  const length=editing?run.events.length:Math.min(cursor ?? run.events.length,run.events.length);
  const events=run.events.slice(0,length);
  const settings=Object.fromEntries(events.filter(e=>e.kind==='decision').map(e=>[e.stepKey,e.chosenKey]));
  const pending=editing && draft?.step===step.key?draft.key:null;
  if(pending!==null) settings[step.key]=pending;
  const last=events.at(-1);
  const actionStep=editing?step.key:last?.stepKey;
  function orbit(e) {
    if(!drag.current) return;
    setYaw(drag.current.yaw+(e.clientX-drag.current.x)*.6);
    setPitch(Math.max(-65,Math.min(0,drag.current.pitch-(e.clientY-drag.current.y)*.4)));
  }
  return <div className="ps-layout">
    <div className="ps-view">
      <div className="ps-viewport" role="img" aria-label={run.name+' on a rotatable 3D printer bed'}
        onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,yaw,pitch};}}
        onPointerMove={orbit} onLostPointerCapture={()=>{drag.current=null;}}>
        <div className="ps-world" style={{transform:`rotateX(${pitch}deg) rotateY(${yaw}deg)`}}>
          <Printer variant={run.variantId} settings={settings} inspectingSupport={['support','profile'].includes(actionStep)}/>
        </div>
      </div>
      <div className="ps-tools"><span>Drag to orbit</span><button type="button" aria-label="Rotate left" onClick={()=>setYaw(y=>y-30)}>↶</button><button type="button" aria-label="Rotate right" onClick={()=>setYaw(y=>y+30)}>↷</button><button type="button" onClick={()=>{setPitch(-58);setYaw(0);}}>Top view</button></div>
    </div>
    <div className="ps-controls">
      {editing?<><small>PRINT SETUP · {run.steps.indexOf(step)+1} / {run.steps.length}</small><h3>{step.prompt}</h3>
        {step.key==='support' && <p>Amber marks the overhang. Preview where the support pillars touch the part.</p>}
        {step.options.map(o=><button key={o.key} aria-pressed={pending===o.key} onClick={()=>setDraft({step:step.key,key:o.key})}>{o.label}</button>)}
        <div><button disabled={pending===null} onClick={()=>onEvent('decision',pending)}>Apply setting</button><button onClick={()=>onEvent('hint')}>Show hint</button></div>
        {step.hint && <p>{step.hint}</p>}</>:<><h3>Attempt replay</h3>
        <label htmlFor="print-replay-cursor">Recorded event {length} of {run.events.length}<input id="print-replay-cursor" name="replayCursor" type="range" min="0" max={run.events.length} value={length} onChange={e=>setCursor(Number(e.target.value))}/></label>
        <p aria-live="polite">{last?`${Math.max(0,Math.round((last.time-run.startedAt)/1000))}s · ${last.label} · ${last.kind==='hint'?'Hint used':last.choice}`:'Initial setup'}</p></>}
      <p className="ps-readout">{settings.material || 'Unloaded'} · {settings.profile ? settings.profile.replace('/',' mm nozzle / ')+' mm layer' : 'No profile selected'}</p>
    </div>
  </div>;
}

