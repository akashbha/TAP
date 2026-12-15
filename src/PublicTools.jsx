import React,{useEffect,useState} from 'react';
import {Solid} from './PrintStudio';
import {api} from './api';
export function LandingLab(){
 const [angle,setAngle]=useState(-28),[support,setSupport]=useState(false);
 return <div className="ps-view tap-hero"><div className="ps-viewport" role="img" aria-label="Three dimensional overhang with optional support pillars"><div className="ps-world" style={{transform:`rotateX(-20deg) rotateY(${angle}deg)`}}>
 <Solid w={155} h={6} d={112} color="#566c76" grid/><Solid x={-30} y={32} w={22} h={58} d={32} color="#79b9ac"/><Solid y={64} w={82} h={10} d={32} color="#76cdb7"/>
 {support && [0,14,28].map(x=><Solid key={x} x={x} y={31} w={5} d={21} h={55} color="#c1a1e7"/>)}</div></div><div className="ps-tools"><button onClick={()=>setAngle(a=>a+30)}>Rotate part</button><button onClick={()=>setSupport(!support)}>{support?'Remove supports':'Preview supports'}</button></div></div>;
}
export function PublicSections(){
 const [rows,setRows]=useState(null);useEffect(()=>{api('/upcoming-batches').then(setRows).catch(()=>setRows(false))},[]);
 return <><section id="architecture" className="landing-workflow"><h2>Platform architecture</h2><p>The browser records playback and practical decisions. The Node server checks permissions and scores each attempt. SQLite stores the evidence trainers use for feedback and sign-off.</p></section><section id="new-batches" className="landing-workflow"><h2>New batches</h2>{rows===null?'Loading schedule…':rows===false?'Schedule unavailable.':rows.length?rows.map((r,i)=><p key={i}>{r.name} · {r.starts_on} · <a target="_blank" rel="noreferrer" href={'https://wa.me/?text='+encodeURIComponent(r.name+' starts on '+r.starts_on+'.')}>Share on WhatsApp</a></p>):'No upcoming starts scheduled.'}</section></>;
}
export function Certificate({code}){
 const [cert,setCert]=useState(null),[err,setErr]=useState('');
 useEffect(()=>{api('/verify/'+encodeURIComponent(code)).then(setCert).catch(e=>setErr(e.message))},[code]);
 return <main className="surface tap-certificate"><h1>Certificate of completion</h1>{cert?<><p>Issued to</p><h2>{cert.holder}</h2><p>for completing {cert.title}</p><p>Issued {cert.issued} UTC</p><small>Verification ID · {cert.code}</small><div className="button-row"><button type="button" className="button primary" onClick={()=>window.print()}>Print certificate</button><a className="button subtle" href="/">Back to home</a></div></>:<><p role={err?'alert':'status'}>{err||'Verifying certificate…'}</p><p><a className="button subtle" href="/">Back to home</a></p></>}</main>;
}
