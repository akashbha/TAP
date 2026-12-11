const {chromium}=require(process.env.USERPROFILE+'/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {spawn}=require('node:child_process');
const path=require('node:path');
(async()=>{
 const cwd=path.resolve(__dirname,'..');
 const env={...process.env,DATABASE_PATH:path.join(require('node:os').tmpdir(),'studio-qa-'+Date.now()+'.db'),PORT:'4202'};
 require('node:child_process').execFileSync(process.execPath,['server/seed.mjs','--demo'],{cwd,env});
 const server=spawn(process.execPath,['server/index.mjs','--demo'],{cwd,env,windowsHide:true});
 let browser;
 try{
 await new Promise((res,rej)=>{server.stdout.on('data',d=>{if(String(d).includes('listening'))res()});server.on('exit',()=>rej(Error('Server stopped')))});
 browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:false});
 const errors=[];
 async function enter(role){
 const context=await browser.newContext({viewport:{width:1360,height:900}}); const page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 const login=await page.request.post('http://127.0.0.1:4202/api/auth/login',{data:{email:role+'@learnspace.local',password:'Learnspace@2026'}});
 if(!login.ok()) throw Error('Login '+login.status());
 await page.goto('http://127.0.0.1:4202/app');
 if(role==='trainee'){
   await page.getByRole('button',{name:'Study studio',exact:true}).first().click();
   await page.getByRole('heading',{name:'Course calendar'}).waitFor();
   await page.goto('http://127.0.0.1:4202/');
   await page.getByRole('button',{name:'Enter your workspace'}).click(); await page.getByText('Practical lab',{exact:true}).first().click();
   await page.getByRole('heading',{name:'Spatial assessment'}).waitFor();
   return page;
 }
 await page.getByText('Practical lab',{exact:true}).first().click();
 return page;
 }
 const learner=await enter('trainee');
 await learner.getByText('Start spatial assessment').click();
 await learner.getByRole('button',{name:'Self-supported',exact:true}).click();
 await learner.getByText('First inspection saved.').waitFor();
 await learner.getByText('Watch the support placement lesson').click();
 await learner.locator('video[aria-label="Support placement worked example"]').evaluate(el=>{el.muted=true;return el.play()});
 
 await learner.locator('video[aria-label="Support placement worked example"]').evaluate(el=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));if(!el.paused)throw Error('Video did not pause');delete document.hidden});
 await learner.getByRole('button',{name:'Plate 4,4',exact:true}).click();
 await learner.getByText('Submit support placement').click();
 await learner.getByText(/9 unsupported cells missed/).waitFor();
 await learner.getByLabel('Your question').fill('Why did I lose marks?');
 await learner.getByRole('button',{name:'Explain attempt'}).click();
 await learner.getByText(/AI debrief is unavailable until a Gemini API key is configured/).waitFor();
 /* Without a provider key both questions correctly return the unavailable state. */
 await learner.getByRole('button',{name:'Explain attempt'}).click();
 await learner.getByText(/AI debrief is unavailable until a Gemini API key is configured/).waitFor();
 await learner.setViewportSize({width:390,height:844});
 const overflow=await learner.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
 if(overflow)throw Error(JSON.stringify(await learner.evaluate(()=>[...document.querySelectorAll('*')].map(e=>({tag:e.tagName,cls:e.className,parent:e.parentElement?.className,width:e.getBoundingClientRect().width,right:e.getBoundingClientRect().right})).filter(e=>e.right>innerWidth+2).slice(0,12))));
 await learner.setViewportSize({width:1360,height:900});
 const trainer=await enter('trainer');
 await trainer.getByLabel('Coaching feedback').fill('Check the first layer of the lip.');
 await trainer.getByText('Save feedback').click();
 await trainer.locator('blockquote').waitFor();
 await learner.getByText('Practise on Tray handle').click();
 await learner.getByText(/Trainer feedback from/).waitFor();
 for(const x of [3,4,5])for(const z of [1,2,3])await learner.getByRole('button',{name:'Plate '+x+','+z,exact:true}).click();
 await learner.getByText('Submit support placement').click();
 await learner.getByText('Performance across parts').waitFor();
 await learner.getByText('Placement met · Unassisted').first().waitFor();
 await trainer.reload();
 await trainer.getByText('Practical lab',{exact:true}).first().click();
 await trainer.getByText(/Passed a different part independently/).first().waitFor();
 await trainer.getByText(/Browser simulation.*Review needed/).first().waitFor();
 await trainer.getByText(/Lesson playback started during this attempt: Yes/).first().waitFor();
 await trainer.getByRole('button',{name:'Explore another decision'}).first().click();
 await trainer.getByRole('button',{name:'Plate 0,0',exact:true}).first().click();
 await trainer.getByText(/What-if result.*extra/).first().waitFor();
 await trainer.getByRole('button',{name:'Close replay'}).first().click();
 await trainer.getByText(/Recorded result.*0 missed.*0 extra/).first().waitFor();
 await learner.getByRole('button',{name:/Practise on Cable clip/}).click();
 const {geometry,inspect}=await import('../shared/spatial.mjs');
 const clip=geometry(2);
 for(const c of inspect(clip,[],clip.height))await learner.getByRole('button',{name:'Plate '+c.x+','+c.z,exact:true}).click();
 await learner.getByRole('button',{name:'Submit support placement'}).click();
 await trainer.reload();
 await trainer.getByText('Practical lab',{exact:true}).first().click();
 await trainer.getByRole('button',{name:'Sign practical readiness'}).click();
 await trainer.getByRole('link',{name:'Open verified record'}).waitFor();
 await trainer.getByAltText('QR code for the verified practical certificate').waitFor();
 const verify=await browser.newPage();
 await verify.goto(await trainer.getByRole('link',{name:'Open verified record'}).getAttribute('href'));
 await verify.getByRole('heading',{name:'Certificate of completion'}).waitFor();
 await verify.getByText(/Spatial support placement/).waitFor();
 await verify.close();
 const assert=require('node:assert/strict');
 const delayed=learner.getByRole('button',{name:'Start delayed check'});
 assert.equal(await delayed.isDisabled(),true);
 const fixture=new (require('node:sqlite').DatabaseSync)(env.DATABASE_PATH);
 fixture.prepare('UPDATE spatial_runs SET started=started-90000000,finished=finished-90000000 WHERE finished IS NOT NULL').run();
 fixture.close();
 await learner.reload();
 await learner.getByText('Practical lab',{exact:true}).first().click();
 await delayed.click();
 await learner.getByRole('button',{name:'Submit support placement'}).click();
 await learner.getByText(/Delayed skill check .* baseline attempt/).first().waitFor();
 const printable=learner.waitForEvent('download');
 await learner.getByRole('button',{name:'Download printable report'}).click();
 const printableFile=await printable;
 const html=require('node:fs').readFileSync(await printableFile.path(),'utf8');
 assert.ok(html.includes('TAP learning evidence')&&html.includes('Trainer feedback'));
 const downloading=learner.waitForEvent('download');
 await learner.getByRole('button',{name:'Download learner evidence'}).click();
 const file=await downloading;
 const report=JSON.parse(require('node:fs').readFileSync(await file.path(),'utf8'));
 assert.equal(report.attempts.length,4);
 assert.ok(report.attempts.some(a=>a.delayedCheck?.baseline_id));
 assert.ok(report.certificate.code);
 console.log('Delayed challenge and downloaded evidence passed');


 if(process.env.TAP_REHEARSAL_COPY){
   const {DatabaseSync}=require('node:sqlite');
   const snapshot=new DatabaseSync(env.DATABASE_PATH);
   try{snapshot.prepare('VACUUM INTO ?').run(process.env.TAP_REHEARSAL_COPY)}finally{snapshot.close()}
 }
 for(const role of ['trainee','trainer','admin']){
   const mobile=await browser.newPage({viewport:{width:390,height:844}});
   await mobile.request.post('http://127.0.0.1:4202/api/auth/login',{data:{email:role+'@learnspace.local',password:'Learnspace@2026'}});
   await mobile.goto('http://127.0.0.1:4202/app');
   await mobile.locator('h1:visible,h2:visible,h3:visible').first().waitFor();
   assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),role+' dashboard overflows');
   await mobile.close();
 }
 if(errors.length)throw Error(errors.join('; '));
 console.log('Verified missed placement, feedback, unassisted transfer and comparison in Chrome.');
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});









