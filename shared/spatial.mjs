const jobs = [
  {name:'Inspection shelf', axis:'x', direction:1, height:6},
  {name:'Tray handle', axis:'z', direction:-1, height:4},
  {name:'Cable clip', axis:'x', direction:-1, height:5},
  {name:'Practice bracket', axis:'z', direction:1, height:5},
  {name:'Practice ledge', axis:'x', direction:1, height:4}
];
export function geometry(index) {
  if(index>=100){
    const seed=index-100;
    const axis=seed%2?'z':'x', direction=(Math.floor(seed/2)%2)?-1:1;
    const height=3+Math.floor(seed/4)%4, width=Math.floor(seed/16)%2, reach=2+Math.floor(seed/32)%2;
    const cells=[];
    for(let x=0;x<9;x++)for(let z=0;z<9;z++){
      const along=((axis==='x'?x:z)-4)*direction;
      const across=Math.abs((axis==='x'?z:x)-4);
      if(across>width || along < -2 || along>reach)continue;
      for(let y=0;y<=height;y++)if(along===0 || (y===0 && along<0) || (y===height && along>0))cells.push({x,y,z});
    }
    return {name:`Generated challenge ${seed+1}`,axis,direction,height,cells};
  }
  const job=jobs[index % jobs.length];
  const cells=[];
  for(let x=0;x<9;x++) for(let z=0;z<9;z++) {
    const along=(job.axis==='x'?x:z)-4;
    const across=Math.abs((job.axis==='x'?z:x)-4);
    const u=along*job.direction;
    const width=job.name==='Tray handle' && u<1 ? 2 : 1;
    if(across>width || u< -3 || u>3) continue;
    if(job.name==='Cable clip' && u>1 && across===0) continue;
    for(let y=0;y<=job.height;y++) {
      const upright=u===0 || u===-1;
      if(upright || (y===0 && u<0) || (y===job.height && u>0)) cells.push({x,y,z});
    }
  }
  return {...job,cells};
}
export function footprint(cells,x,z) {
  return cells.filter(c=>c.x===x && c.z===z);
}
export function inspect(job,marks,layer) {
  const current=job.cells.filter(c=>c.y===layer);
  const below=new Set(job.cells.filter(c=>c.y===layer-1).map(c=>c.x+','+c.z));
  return current.filter(c=>layer>0 && !below.has(c.x+','+c.z) && !marks.includes(c.x+','+c.z));
}
export function evaluate(job,marks) {
  const target=new Set(inspect(job,[],job.height).map(c=>c.x+','+c.z));
  const missed=[...target].filter(k=>!marks.includes(k)).length;
  const extra=marks.filter(k=>!target.has(k)).length;
  return {missed,extra,met:missed===0 && extra===0};
}


export function supportCoach(row) {
  if (!row.result) return null;
  const { missed, extra } = row.result;
  let nextVariant = (row.variant + 1) % 3;
  let advice;
  if (missed > 0 && missed >= extra) {
    advice = 'Compare the projecting layer with the layer directly below it. Mark each occupied square that has no material underneath.';
    nextVariant = row.variant === 1 ? 0 : 1;
  } else if (extra > 0) {
    advice = 'Check each selected pillar against the underside. Remove pillars under empty space or material already supported by the part.';
    nextVariant = row.variant === 2 ? 0 : 2;
  } else if (row.hinted) {
    advice = 'Placement was correct with the reveal active. Try a different part before revealing unsupported cells.';
  } else {
    advice = 'You identified every required pillar independently. Check whether you can repeat that on another geometry.';
  }
  return { advice, nextVariant, nextPart: jobs[nextVariant].name };
}
