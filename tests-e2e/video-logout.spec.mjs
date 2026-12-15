import {test,expect} from '@playwright/test';

async function loginDemoTrainee(page){
 await page.goto('/login');
 await page.getByText(/Using the seeded demonstration database/i).click();
 await page.getByRole('button',{name:'Trainee',exact:true}).click();
 await page.getByRole('button',{name:'Sign in'}).click();
 await page.getByRole('button',{name:/Enter workspace/i}).click({timeout:10000});
}

async function openVideoLesson(page){
 await page.getByRole('button',{name:'Courses',exact:true}).first().click();
 await page.locator('.catalog-course',{hasText:'Data Foundations'}).click();
 await page.waitForSelector('video',{timeout:15000});
 await page.evaluate(async()=>{
  const v=document.querySelector('video');
  v.muted=true;
  await new Promise((res,rej)=>{
   if(v.readyState>=1&&Number.isFinite(v.duration)&&v.duration>0)return res();
   const t=setTimeout(()=>rej(new Error('Timed out waiting for video metadata')),15000);
   v.addEventListener('loadedmetadata',()=>{clearTimeout(t);res()},{once:true});
  });
 });
}

test('logout during active video flushes progress before session revocation, avoids 401s, preserves watch enforcement and resumes on re-login',async({page})=>{
 test.setTimeout(45000);
 await loginDemoTrainee(page);
 await openVideoLesson(page);

 // Watch-credit enforcement check: premature completion must still be blocked (409)
 await page.getByRole('button',{name:'Mark complete'}).click();
 await expect(page.locator('.toast')).toContainText(/Watch the entire video/i);

 // Play video actively for ~1.8s from 0 so frontier never hits 100% across repeated browser runs
 await page.evaluate(async()=>{
  const v=document.querySelector('video');
  v.muted=true;
  v.currentTime=0;
  await Promise.race([v.play().catch(()=>{}),new Promise(r=>setTimeout(r,1500))]);
  await new Promise(r=>setTimeout(r,1800));
 });
 const playedTime=await page.evaluate(()=>document.querySelector('video').currentTime);
 expect(playedTime).toBeGreaterThan(1.0);

 // Track all watch/playback/logout network events cleanly
 const events=[];
 const onReq=req=>{
  const u=req.url();
  if(/\/api\/(lessons\/[^/]+\/(watch|playback)|auth\/logout)/.test(u)){
   events.push({type:'req',method:req.method(),path:new URL(u).pathname,ts:Date.now()});
  }
 };
 const onRes=res=>{
  const u=res.url();
  if(/\/api\/(lessons\/[^/]+\/(watch|playback)|auth\/logout)/.test(u)){
   events.push({type:'res',method:res.request().method(),path:new URL(u).pathname,status:res.status(),ts:Date.now()});
  }
 };
 page.on('request',onReq);
 page.on('response',onRes);

 // Click Sign out while video is actively playing
 await page.getByRole('button',{name:'Sign out'}).first().click();
 await expect(page).toHaveURL(/\/$/);
 await page.waitForTimeout(300);
 page.off('request',onReq);
 page.off('response',onRes);

 const logoutReqIdx=events.findIndex(e=>e.type==='req'&&e.path==='/api/auth/logout');
 expect(logoutReqIdx).toBeGreaterThan(-1);
 const postLogoutReqs=events.slice(logoutReqIdx+1).filter(e=>e.type==='req'&&/\/(watch|playback)$/.test(e.path));
 expect(postLogoutReqs,'No playback/watch requests may fire after logout').toEqual([]);
 const unauthorized=events.filter(e=>e.type==='res'&&e.status===401);
 expect(unauthorized,'No 401s expected on pre-logout flush').toEqual([]);
 const savedOk=events.filter(e=>e.type==='res'&&e.method==='PUT'&&e.status===200);
 expect(savedOk.some(e=>e.path.endsWith('/playback'))).toBe(true);

 // Log back in and verify saved playback position restores cleanly
 await loginDemoTrainee(page);
 await openVideoLesson(page);
 await expect.poll(async()=>page.evaluate(()=>document.querySelector('video')?.currentTime||0),{timeout:6000}).toBeGreaterThan(0.8);
});

test('logout immediately after pausing awaits pending sync without duplicates, and no-video logout works cleanly',async({page})=>{
 test.setTimeout(45000);
 await loginDemoTrainee(page);
 await openVideoLesson(page);

 await page.evaluate(async()=>{
  const v=document.querySelector('video');
  v.muted=true;
  if(v.ended||v.currentTime>3)v.currentTime=0.5;
  await Promise.race([v.play().catch(()=>{}),new Promise(r=>setTimeout(r,1500))]);
  await new Promise(r=>setTimeout(r,900));
 });

 // Delay playback PUT by 450ms to simulate pending sync right when user pauses & logs out
 await page.route('**/api/lessons/*/playback',async route=>{
  if(route.request().method()==='PUT')await new Promise(r=>setTimeout(r,450));
  await route.continue();
 });

 const order=[];
 page.on('response',res=>{
  const u=res.url();
  if(/\/api\/(lessons\/[^/]+\/(watch|playback)|auth\/logout)/.test(u)){
   order.push({path:new URL(u).pathname,method:res.request().method(),status:res.status()});
  }
 });

 // Pause video then immediately click Sign out
 await page.evaluate(()=>document.querySelector('video').pause());
 await page.getByRole('button',{name:'Sign out'}).first().click();
 await expect(page).toHaveURL(/\/$/);
 await page.waitForTimeout(200);
 await page.unroute('**/api/lessons/*/playback');

 const logoutIdx=order.findIndex(o=>o.path==='/api/auth/logout');
 expect(logoutIdx).toBeGreaterThan(0);
 expect(order.slice(0,logoutIdx).some(o=>o.path.endsWith('/playback')&&o.status===200)).toBe(true);
 expect(order.slice(logoutIdx+1)).toEqual([]);
 expect(order.filter(o=>o.status===401)).toEqual([]);

 // Logout when no video is active completes cleanly with 0 playback calls
 const noVidCalls=[];
 page.on('request',req=>{if(/\/(watch|playback)$/.test(req.url()))noVidCalls.push(req.url())});
 await loginDemoTrainee(page);
 await page.getByRole('button',{name:'Sign out'}).first().click();
 await expect(page).toHaveURL(/\/$/);
 expect(noVidCalls).toEqual([]);
});

test('logout succeeds despite failed (500) or stalled (>2.5s) progress sync requests',async({page})=>{
 test.setTimeout(45000);
 // 1. Failed progress sync (500)
 await loginDemoTrainee(page);
 await openVideoLesson(page);
 await page.evaluate(async()=>{const v=document.querySelector('video');v.muted=true;if(v.ended||v.currentTime>3)v.currentTime=0.5;await Promise.race([v.play().catch(()=>{}),new Promise(r=>setTimeout(r,1500))]);await new Promise(r=>setTimeout(r,600))});
 await page.route('**/api/lessons/*/playback',async route=>{
  if(route.request().method()==='PUT')return route.fulfill({status:500,contentType:'application/json',body:JSON.stringify({error:'Simulated failure'})});
  await route.continue();
 });
 await page.getByRole('button',{name:'Sign out'}).first().click();
 await expect(page).toHaveURL(/\/$/);
 await page.unroute('**/api/lessons/*/playback');

 // 2. Stalled progress sync (>2.5s bounded timeout) must not block logout indefinitely
 await loginDemoTrainee(page);
 await openVideoLesson(page);
 await page.evaluate(async()=>{const v=document.querySelector('video');v.muted=true;if(v.ended||v.currentTime>3)v.currentTime=0.5;await Promise.race([v.play().catch(()=>{}),new Promise(r=>setTimeout(r,1500))]);await new Promise(r=>setTimeout(r,600))});
 await page.route('**/api/lessons/*/*',async route=>{
  if(route.request().method()==='PUT'&&/\/(playback|watch)$/.test(route.request().url())){
   await new Promise(r=>setTimeout(r,6000));
   await route.abort().catch(()=>{});
   return;
  }
  await route.continue();
 });
 const t0=Date.now();
 await page.getByRole('button',{name:'Sign out'}).first().click();
 await expect(page).toHaveURL(/\/$/,{timeout:6000});
 expect(Date.now()-t0).toBeLessThan(5500);
 await page.unroute('**/api/lessons/*/*');
});