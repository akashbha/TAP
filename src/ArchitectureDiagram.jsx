import React,{useMemo,useRef,useState} from 'react';
import {Download,Layers} from 'lucide-react';

function wrapLabel(text,maxChars=20){
 const words=String(text||'').trim().split(/\s+/);
 const lines=[];
 let current='';
 for(const w of words){
  if(!current){current=w;continue}
  if((current+' '+w).length<=maxChars){current+=' '+w}
  else{lines.push(current);current=w}
  if(lines.length===2)break;
 }
 if(current&&lines.length<2)lines.push(current);
 return lines.length?lines:[String(text||'').slice(0,maxChars)];
}

const LAYER_STYLES={
 cool:{fill:'#eef5fb',stroke:'#8ab8dc',badge:'#1e5d8c'},
 accent:{fill:'#fff4e6',stroke:'#e5984b',badge:'#994500'},
 neutral:{fill:'#f6f4ef',stroke:'#cfc8bc',badge:'#45413d'}
};

export default function ArchitectureDiagram({diagram,imageDataUrl=''}){
 const svgRef=useRef(null);
 const [selectedId,setSelectedId]=useState('');

 const layout=useMemo(()=>{
  if(!diagram?.layers?.length)return null;
  const W=800,PAD_X=24,LAYER_GAP=28,LAYER_PAD_TOP=34,LAYER_PAD_BOTTOM=16,LAYER_PAD_X=16,BOX_H=64,BOX_GAP=14;
  const innerW=W-2*PAD_X-2*LAYER_PAD_X;
  let y=16;
  const layerBoxes=[],posMap={};

  for(const layer of diagram.layers){
   const cols=Math.max(1,layer.nodes.length);
   const nodeW=Math.min(230,(innerW-(cols-1)*BOX_GAP)/cols);
   const rowW=cols*nodeW+(cols-1)*BOX_GAP;
   const startX=PAD_X+LAYER_PAD_X+(innerW-rowW)/2;
   const layerH=LAYER_PAD_TOP+BOX_H+LAYER_PAD_BOTTOM;
   const nodes=layer.nodes.map((node,i)=>{
    const x=startX+i*(nodeW+BOX_GAP),ny=y+LAYER_PAD_TOP;
    const item={...node,x,y:ny,w:nodeW,h:BOX_H,cx:x+nodeW/2,cy:ny+BOX_H/2,topY:ny,bottomY:ny+BOX_H,lines:wrapLabel(node.label,nodeW<170?16:22)};
    posMap[node.id]=item;
    return item;
   });
   layerBoxes.push({name:layer.name,tone:layer.tone||'neutral',x:PAD_X,y,w:W-2*PAD_X,h:layerH,nodes});
   y+=layerH+LAYER_GAP;
  }

  const edges=(diagram.connections||[]).map((c,i)=>{
   const a=posMap[c.from],b=posMap[c.to];
   if(!a||!b)return null;
   let path='',lx=0,ly=0;
   if(Math.abs(a.cy-b.cy)<10){
    const goRight=a.cx<b.cx;
    const x1=goRight?a.x+a.w:a.x,x2=goRight?b.x:b.x+b.w;
    const arch=a.y-14;
    path=`M ${x1} ${a.cy} Q ${(x1+x2)/2} ${arch} ${x2} ${b.cy}`;
    lx=(x1+x2)/2;ly=arch-4;
   }else{
    const down=a.cy<b.cy;
    const y1=down?a.bottomY:a.topY,y2=down?b.topY:b.bottomY;
    const midY=(y1+y2)/2;
    path=`M ${a.cx} ${y1} C ${a.cx} ${midY}, ${b.cx} ${midY}, ${b.cx} ${y2}`;
    lx=(a.cx+b.cx)/2;ly=midY;
   }
   return {id:`${c.from}-${c.to}-${i}`,path,lx,ly,label:c.label};
  }).filter(Boolean);

  return {width:W,height:Math.max(180,y-LAYER_GAP+16),layerBoxes,edges,posMap};
 },[diagram]);

 if(!layout)return null;

 const activeNode=selectedId&&layout.posMap[selectedId]?layout.posMap[selectedId]:Object.values(layout.posMap)[0];
 const slug=String(diagram.title||'architecture-diagram').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'diagram';

 function downloadSvg(){
  if(!svgRef.current)return;
  const xml=new XMLSerializer().serializeToString(svgRef.current);
  const blob=new Blob([xml],{type:'image/svg+xml;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;a.download=`${slug}.svg`;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 }

 function downloadPng(){
  if(!svgRef.current)return;
  const xml=new XMLSerializer().serializeToString(svgRef.current);
  const svgUrl='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(xml);
  const img=new Image();
  img.onload=()=>{
   const canvas=document.createElement('canvas');
   canvas.width=layout.width*2;canvas.height=layout.height*2;
   const ctx=canvas.getContext('2d');
   ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.drawImage(img,0,0,canvas.width,canvas.height);
   const a=document.createElement('a');
   a.href=canvas.toDataURL('image/png');a.download=`${slug}.png`;a.click();
  };
  img.src=svgUrl;
 }

 return <div className="diagram-board">
  <div className="diagram-head">
   <div>
    <h4><Layers size={16}/>{diagram.title}</h4>
    {diagram.subtitle&&<p>{diagram.subtitle}</p>}
   </div>
   <div className="diagram-actions">
    <button type="button" className="button subtle" onClick={downloadSvg}><Download size={14}/>SVG</button>
    <button type="button" className="button subtle" onClick={downloadPng}><Download size={14}/>PNG</button>
   </div>
  </div>
  {imageDataUrl&&<figure className="diagram-raster"><img src={imageDataUrl} alt={diagram.title}/><figcaption>AI-generated visual illustration</figcaption></figure>}
  <div className="diagram-canvas-wrap">
   <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${layout.width} ${layout.height}`} role="img" aria-label={diagram.title} className="diagram-svg">
    <defs>
     <marker id="tap-diag-arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#68635e"/>
     </marker>
    </defs>
    <rect x="0" y="0" width={layout.width} height={layout.height} rx="14" fill="#fdfbf8"/>
    {layout.layerBoxes.map((layer,li)=>{
     const palette=LAYER_STYLES[layer.tone]||LAYER_STYLES.neutral;
     return <g key={li}>
      <rect x={layer.x} y={layer.y} width={layer.w} height={layer.h} rx="14" fill={palette.fill} stroke={palette.stroke} strokeWidth="1.4"/>
      <text x={layer.x+16} y={layer.y+21} fill={palette.badge} fontSize="11.5" fontWeight="700" fontFamily="Inter, system-ui, sans-serif">{layer.name.toUpperCase()}</text>
     </g>;
    })}
    {layout.edges.map(edge=><g key={edge.id}>
     <path d={edge.path} fill="none" stroke="#68635e" strokeWidth="1.7" markerEnd="url(#tap-diag-arrow)"/>
     {edge.label&&<g>
      <rect x={edge.lx-Math.min(72,edge.label.length*3.6+8)} y={edge.ly-10} width={Math.min(144,edge.label.length*7.2+16)} height="18" rx="9" fill="#ffffff" stroke="#d8d1c5" strokeWidth="1"/>
      <text x={edge.lx} y={edge.ly+2.5} textAnchor="middle" fill="#45413d" fontSize="10" fontWeight="600" fontFamily="Inter, system-ui, sans-serif">{edge.label}</text>
     </g>}
    </g>)}
    {layout.layerBoxes.flatMap(layer=>layer.nodes).map(node=>{
     const isSelected=activeNode?.id===node.id;
     return <g key={node.id} onClick={()=>setSelectedId(node.id)} style={{cursor:'pointer'}}>
      <rect x={node.x} y={node.y} width={node.w} height={node.h} rx="11" fill="#ffffff" stroke={isSelected?'#ff9933':'#bdb4a6'} strokeWidth={isSelected?'2.4':'1.3'}/>
      <text x={node.cx} y={node.lines.length===1?node.cy+4:node.cy-4} textAnchor="middle" fill="#1a1a1a" fontSize="12.5" fontWeight="700" fontFamily="Inter, system-ui, sans-serif">
       {node.lines.map((line,idx)=><tspan key={idx} x={node.cx} dy={idx===0?0:15}>{line}</tspan>)}
      </text>
     </g>;
    })}
   </svg>
  </div>
  {activeNode&&<div className="diagram-detail">
   <strong>{activeNode.label}</strong>
   <span>{activeNode.detail}</span>
  </div>}
 </div>;
}
