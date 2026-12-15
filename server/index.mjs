import http from 'node:http';
import {importTracks} from './import-cs-tracks.mjs';
import {createHash} from 'node:crypto';
import {readFile,stat} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {connectDatabase,projectRoot} from './db.mjs';
import {createApi} from './api.mjs';
import {importLocalCourses,importR2Catalog} from './import-courses.mjs';
import {streamMedia} from './media.mjs';
import {HttpError} from './security.mjs';
import {createTelemetry} from './telemetry.mjs';

const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8','.svg':'image/svg+xml','.ico':'image/x-icon','.webmanifest':'application/manifest+json'};
const maxBody=14*1024*1024;
export function createDevelopmentFrontend(vite){return async(req,res,next)=>{
 const pathname=new URL(req.url,'http://internal').pathname;
 if(!['GET','HEAD'].includes(req.method)||extname(pathname)&&!pathname.endsWith('.html')){vite.middlewares(req,res,next);return;}
 const template=await readFile(resolve(projectRoot,'index.html'),'utf8');
 const html=await vite.transformIndexHtml(req.url,template);
 const hashes=Array.from(html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g),match=>match[1]).filter(code=>code.trim()).map(code=>"'sha256-"+createHash('sha256').update(code).digest('base64')+"'");
 // Authorize only Vite's generated inline bootstrap; keep arbitrary inline scripts blocked.
 if(hashes.length)res.setHeader('Content-Security-Policy',res.getHeader('Content-Security-Policy').replace("script-src 'self' 'unsafe-eval'","script-src 'self' 'unsafe-eval' "+hashes.join(' ')));
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
 res.end(req.method==='HEAD'?undefined:html);
}}
function readJson(req){return new Promise((done,fail)=>{
 let size=0,overflow=false;const chunks=[];
 req.on('data',chunk=>{size+=chunk.length;if(size>maxBody){if(!overflow)fail(new HttpError(413,'Request exceeds the 14 MB limit.'));overflow=true;chunks.length=0;}else if(!overflow)chunks.push(chunk)});
 req.on('end',()=>{if(overflow)return;try{done(size?JSON.parse(Buffer.concat(chunks).toString('utf8')):{})}catch{fail(new HttpError(400,'Invalid JSON body.'))}});req.on('error',fail);
})}
export function createHttpServer(dispatch,{staticDirectory=resolve(projectRoot,'dist/client'),development=false}={}){
 let frontend;
 const metrics=dispatch?.telemetry||createTelemetry();
 const server=http.createServer(async(req,res)=>{
  const started=performance.now();
  const reqId=typeof req.headers['x-request-id']==='string'&&/^[a-zA-Z0-9._-]{1,80}$/.test(req.headers['x-request-id'])?req.headers['x-request-id']:metrics.requestId();
  res.setHeader('X-Request-Id',reqId);
  res.on('finish',()=>{
   metrics.recordRequest({requestId:reqId,method:req.method,path:req.url,status:res.statusCode,durationMs:performance.now()-started,ip:req.socket?.remoteAddress||''});
  });
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy',`default-src 'self'; script-src 'self'${development?" 'unsafe-eval'":''}; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; media-src 'self' https: http:; connect-src 'self'${development?' ws: wss:':''}; frame-src https://www.youtube-nocookie.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'`);
  try{
   const url=new URL(req.url,'http://internal');
   if(url.pathname.startsWith('/api/')){
    const body=['POST','PUT','PATCH','DELETE'].includes(req.method)?await readJson(req):{};
    const result=await dispatch({method:req.method,path:req.url,headers:{...req.headers,'x-request-id':reqId},body,ip:req.socket.remoteAddress});
    if(result.sse){req.setTimeout(0);res.setTimeout(0);res.writeHead(result.status,result.headers);result.sse({req,res});return;}
    if(result.stream){await streamMedia(req,res,result.stream,result.headers);return;}
    res.writeHead(result.status,result.headers);res.end(Buffer.isBuffer(result.body)||typeof result.body==='string'?result.body:JSON.stringify(result.body));return;
   }
   if(frontend){await frontend(req,res,()=>{res.writeHead(404);res.end('Not found')});return;}
   if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end('Method not allowed');return;}
   const base=resolve(staticDirectory),name=decodeURIComponent(url.pathname),candidate=resolve(base,'.'+name);
   if(candidate!==base&&!candidate.startsWith(base+sep)){res.writeHead(403);res.end('Forbidden');return;}
   let file=candidate,info;try{info=await stat(file)}catch{}
   if(!info?.isFile()){
    if(extname(name)){res.writeHead(404);res.end('Not found');return;}
    file=resolve(base,'index.html');if(!existsSync(file)){res.writeHead(503,{'Content-Type':'text/plain'});res.end('Build the frontend with npm run build before starting the production server.');return;}
   }
   const cache=file.includes(`${sep}assets${sep}`)?(/-[A-Za-z0-9_-]{8,}\.[a-z0-9]+$/i.test(file)?'public, max-age=31536000, immutable':'public, max-age=3600'):'no-cache';
   res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':cache});res.end(req.method==='HEAD'?undefined:await readFile(file));
  }catch(error){if(res.headersSent){res.end();return;}res.writeHead(error instanceof HttpError?error.status:400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:error instanceof HttpError?error.message:'Invalid request.'}));}
 });
 server.requestTimeout=30000;server.headersTimeout=15000;server.setFrontend=handler=>{frontend=handler};server.on('close',()=>dispatch?.realtime?.closeAll?.());return server;
}
export function resolveDemoMode(db,{argv=process.argv,env=process.env}={}){
 const dev=argv.includes('--dev'),demoFlag=dev||argv.includes('--demo');
 const explicit=String(env.DEMO_MODE||'').trim().toLowerCase();
 const seeded=Boolean(db.prepare("SELECT 1 FROM audit_logs WHERE action='demo.seeded' LIMIT 1").get());
 if(!seeded)return false;
 if(explicit==='true')return true;
 if(explicit==='false')return false;
 return demoFlag&&env.NODE_ENV!=='production';
}
export async function startServer(){
 const dev=process.argv.includes('--dev'),db=connectDatabase(),port=Number(process.env.PORT||4173),host=process.env.HOST||'127.0.0.1';
 const demoMode=resolveDemoMode(db);
 if(demoMode)importTracks(db,'trainer','december');
 const r2Base=(process.env.R2_PUBLIC_URL||'').trim();
 const siblingDevops=resolve(projectRoot,'../devops-library');
 const localRoot=process.env.LOCAL_COURSE_ROOT||(demoMode?(existsSync('C:\\Docker Course')?'C:\\Docker Course':existsSync(siblingDevops)?siblingDevops:''):'');
 const courseOwner=process.env.LOCAL_COURSE_OWNER||(demoMode?'trainer':'');
 const courseBatches=process.env.LOCAL_COURSE_BATCHES?process.env.LOCAL_COURSE_BATCHES.split(',').filter(Boolean):demoMode?['december']:[];
 if(r2Base&&courseOwner&&!db.prepare("SELECT 1 FROM courses WHERE id LIKE 'local-%' LIMIT 1").get()){
  try{const report=importR2Catalog(db,{baseUrl:r2Base,ownerId:courseOwner,batchIds:courseBatches});console.log(`Linked ${report.lessons} R2 video lessons across ${report.courses} courses.`)}catch(error){console.warn('R2 catalog linking skipped: '+error.message)}
 }else if(!r2Base&&localRoot&&!db.prepare('SELECT 1 FROM media_assets LIMIT 1').get()){
  try{const report=importLocalCourses(db,{root:localRoot,ownerId:courseOwner,batchIds:courseBatches});console.log(`Linked ${report.lessons} local video lessons across ${report.courses.length} courses.`)}catch(error){console.warn('Local course linking skipped: '+error.message)}
 }
 const dispatch=createApi(db,{secureCookies:process.env.COOKIE_SECURE==='true'||process.env.NODE_ENV==='production',appOrigin:process.env.APP_ORIGIN||'',demoMode});
 const server=createHttpServer(dispatch,{development:dev});let vite;
 if(dev){const {createServer}=await import('vite');vite=await createServer({root:projectRoot,server:{middlewareMode:true,hmr:{server},allowedHosts:['terminal.local','localhost']},appType:'custom'});server.setFrontend(createDevelopmentFrontend(vite))}
 server.listen(port,host,()=>console.log(`Learnspace full stack listening at http://${host}:${port} (${dev?'development':'production build'})`));
 server.on('error',error=>{console.error(error.message);process.exitCode=1;db.close();void vite?.close()});
 const stop=()=>{server.close(()=>{db.close();process.exit(0)});server.closeAllConnections();void vite?.close()};process.once('SIGINT',stop);process.once('SIGTERM',stop);
 return {server,db};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await startServer();
