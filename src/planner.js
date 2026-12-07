export function buildPlanner(data,now=Date.now()){
 const submissions=new Set((data.submissions||[]).map(s=>s.assignmentId));
 const atEndOfDay=day=>Date.parse(`${day}T23:59:59.999Z`);
 const assignments=(data.assignments||[]).filter(a=>!submissions.has(a.id)).map(a=>({id:`assignment-${a.id}`,kind:'assignment',title:a.title,context:a.course_title,when:atEndOfDay(a.due_on),date:a.due_on,dateOnly:true,waiting:false,page:'assignment',contextId:a.id}));
 const plans=(data.training?.plans||[]).filter(p=>p.status!=='resolved').map(p=>({id:`plan-${p.id}`,kind:'plan',title:p.title,context:p.course_title,when:atEndOfDay(p.due_on),date:p.due_on,dateOnly:true,waiting:p.status==='submitted',page:'training',contextId:'plans'}));
 const sessions=(data.training?.sessions||[]).filter(s=>s.starts_at+s.duration_minutes*60000>=now).map(s=>({id:`session-${s.id}`,kind:'session',title:s.title,context:s.batch_name,when:s.starts_at,dateOnly:false,waiting:false,page:'training',contextId:'sessions'}));
 return [...assignments,...plans,...sessions].map(item=>({...item,overdue:item.dateOnly&&item.when<now&&!item.waiting})).sort((a,b)=>a.when-b.when||a.id.localeCompare(b.id));
}
