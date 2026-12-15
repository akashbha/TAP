export function downloadCertificate(c){
 const doc=document.implementation.createHTMLDocument('Certificate of completion');
 doc.documentElement.lang='en';
 const style=doc.createElement('style');style.textContent='body{max-width:850px;margin:8vh auto;padding:7%;border:8px double #a74a23;text-align:center;color:#292721;font:20px Georgia;background:#fffdf7}h1{font-size:48px}h2{font-size:38px}footer{margin-top:3em;font:14px system-ui}@media print{body{margin:0}}';doc.head.append(style);
 for(const [tag,value] of [['p','TAP – Training Analytics Portal'],['h1','Certificate of completion'],['p','Awarded to'],['h2',c.name],['p','For completing the lessons and required assessments in'],['h2',c.title],['footer','Issued '+new Date(c.issued).toLocaleDateString()+' · Credential '+c.id]]){
  const el=doc.createElement(tag);el.textContent=value;doc.body.append(el)
 }
 const url=URL.createObjectURL(new Blob(['<!doctype html>'+doc.documentElement.outerHTML],{type:'text/html'}));
 const a=document.createElement('a');a.href=url;a.download='TAP-Certificate-'+c.id+'.html';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
}

