const escape=value=>String(value||'').replaceAll('\\','\\\\').replace(/\r\n|\r|\n/g,'\\n').replaceAll(';','\\;').replaceAll(',','\\,');
const timestamp=value=>new Date(value).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
function fold(line){
 let output='',part='',bytes=0;
 for(const char of line){const size=Buffer.byteLength(char);if(bytes+size>75){output+=part+'\r\n';part=' ';bytes=1;}part+=char;bytes+=size;}
 return output+part;
}
export function sessionCalendar(session,now=Date.now()){
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Learnspace//Training Sessions//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH','BEGIN:VEVENT',`UID:${escape(session.id)}@learnspace.local`,`DTSTAMP:${timestamp(now)}`,`DTSTART:${timestamp(session.starts_at)}`,`DTEND:${timestamp(session.starts_at+session.duration_minutes*60000)}`,`SUMMARY:${escape(session.title)}`,`DESCRIPTION:${escape(session.description)}`];
 if(session.location_url)lines.push(`URL:${new URL(session.location_url).href}`,`LOCATION:${escape(session.location_url)}`);
 lines.push('END:VEVENT','END:VCALENDAR');return lines.map(fold).join('\r\n')+'\r\n';
}
