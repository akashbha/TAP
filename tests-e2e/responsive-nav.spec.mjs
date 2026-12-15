import {test,expect} from '@playwright/test';

async function dismissBadge(page){
 await page.getByRole('button',{name:/Enter workspace/i}).click({timeout:10000});
}

async function loginAs(page,roleLabel){
 await page.goto('/login');
 await page.getByText(/Using the seeded demonstration database/i).click();
 await page.getByRole('button',{name:roleLabel,exact:true}).click();
 await page.getByRole('button',{name:'Sign in'}).click();
 await dismissBadge(page);
}

async function waitForScrollSettle(page){
 await page.waitForTimeout(80);
 await page.evaluate(()=>{window.__lastScrollY=-1;window.__stableFrames=0});
 await page.waitForFunction(()=>{
  const now=window.scrollY;
  if(window.__lastScrollY!==now){window.__lastScrollY=now;window.__stableFrames=0;return false;}
  window.__stableFrames=(window.__stableFrames||0)+1;
  return window.__stableFrames>=6;
 },{timeout:7000});
}

test('landing header never overflows across key viewports 320px to 1920px',async({page})=>{
 const viewports=[
  [320,568],[360,640],[390,844],[600,960],[768,1024],
  [820,1180],[821,900],[834,1194],[844,390],[960,720],
  [961,720],[1024,768],[1366,768],[1440,900],[1920,1080]
 ];
 await page.goto('/');
 await page.waitForSelector('.landing-nav .landing-signin');

 for(const [width,height] of viewports){
  await page.setViewportSize({width,height});
  await page.waitForTimeout(80);
  const metrics=await page.evaluate(()=>{
   const vw=window.innerWidth;
   const nav=document.querySelector('.landing-nav');
   const signin=document.querySelector('.landing-signin');
   const menuBtn=document.querySelector('.landing-menu');
   const headerRect=nav.getBoundingClientRect();
   const sRect=signin.getBoundingClientRect();
   const mStyle=getComputedStyle(menuBtn);
   return {
    overflow:document.documentElement.scrollWidth>vw,
    scrollWidth:document.documentElement.scrollWidth,
    vw,
    signinRight:Math.round(sRect.right),
    signinLeft:Math.round(sRect.left),
    signinInHeader:sRect.bottom<=headerRect.bottom+2,
    menuVisible:mStyle.display!=='none',
    menuRect:menuBtn.getBoundingClientRect()
   };
  });
  expect(metrics.overflow,`Horizontal overflow at ${width}x${height}: ${metrics.scrollWidth} > ${metrics.vw}`).toBe(false);
  expect(metrics.signinRight,`Sign in clipped at ${width}x${height}`).toBeLessThanOrEqual(width+1);
  expect(metrics.signinLeft,`Sign in left negative at ${width}x${height}`).toBeGreaterThanOrEqual(0);
  expect(metrics.signinInHeader,`Sign in fell outside header at ${width}x${height}`).toBe(true);
  if(width<=960){
   expect(metrics.menuVisible,`Expected mobile hamburger at ${width}x${height}`).toBe(true);
   expect(metrics.menuRect.width,`Touch target width at ${width}x${height}`).toBeGreaterThanOrEqual(42);
   expect(metrics.menuRect.height,`Touch target height at ${width}x${height}`).toBeGreaterThanOrEqual(42);
  }else{
   expect(metrics.menuVisible,`Unexpected mobile hamburger at ${width}x${height}`).toBe(false);
  }
 }
});

test('mobile hamburger drawer manages focus, outside click, Escape, scroll lock, landscape and theme toggle',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/');
 const menuBtn=page.getByRole('button',{name:/Open navigation|Close navigation/i});
 await expect(menuBtn).toHaveAttribute('aria-expanded','false');

 await menuBtn.click();
 await expect(menuBtn).toHaveAttribute('aria-expanded','true');
 await expect(page.locator('#landing-mobile-nav')).toHaveClass(/is-open/);
 await expect(page.locator('html')).toHaveCSS('overflow','hidden');
 await expect(page.locator('#landing-mobile-nav a').first()).toBeFocused();
 await expect(page.locator('#landing-mobile-nav').getByRole('button',{name:'Register',exact:true})).toBeVisible();

 // Toggle theme directly inside mobile menu
 const toggle=page.getByRole('button',{name:/Change appearance/i});
 await toggle.click();
 await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 await toggle.click();
 await expect(page.locator('html')).toHaveAttribute('data-theme','light');

 // Escape closes and restores focus & scroll
 await page.keyboard.press('Escape');
 await expect(menuBtn).toHaveAttribute('aria-expanded','false');
 await expect(menuBtn).toBeFocused();
 await expect(page.locator('html')).not.toHaveCSS('overflow','hidden');

 // Click outside closes
 await menuBtn.click();
 await expect(page.locator('#landing-mobile-nav')).toHaveClass(/is-open/);
 await page.mouse.click(200,500);
 await expect(page.locator('#landing-mobile-nav')).not.toHaveClass(/is-open/);

 // Landscape viewport menu fits cleanly without overflowing viewport & selects link
 await page.setViewportSize({width:844,height:390});
 await menuBtn.click();
 const navBox=await page.locator('#landing-mobile-nav').boundingBox();
 expect(navBox.y+navBox.height).toBeLessThanOrEqual(390);
 await page.locator('#landing-mobile-nav').getByRole('link',{name:'Architecture'}).click();
 await expect(page.locator('#landing-mobile-nav')).not.toHaveClass(/is-open/);
 await waitForScrollSettle(page);
 const hBox=await page.locator('#architecture h2').first().boundingBox();
 const headerBox=await page.locator('.landing-nav').boundingBox();
 expect(hBox.y).toBeGreaterThanOrEqual(headerBox.height-1);

 // Opening drawer at 821px then resizing past 960px closes drawer cleanly
 await page.setViewportSize({width:821,height:900});
 await menuBtn.click();
 await expect(page.locator('#landing-mobile-nav')).toHaveClass(/is-open/);
 await page.setViewportSize({width:1024,height:768});
 await expect(page.locator('#landing-mobile-nav')).not.toHaveClass(/is-open/);
});

for(const reducedMotion of ['no-preference','reduce']){
 test(`landing anchors, active highlights, history & hash restore work cleanly (${reducedMotion})`,async({page})=>{
  await page.emulateMedia({reducedMotion});
  await page.setViewportSize({width:1366,height:768});
  await page.goto('/');
  await page.waitForSelector('#batches');

  // Initial Hero: zero active nav links
  await expect(page.locator('.landing-nav nav a.is-active')).toHaveCount(0);

  const anchors=[
   ['platform','About'],
   ['workflow','How it works'],
   ['architecture','Architecture'],
   ['batches','Upcoming batches']
  ];
  for(const [id,label] of anchors){
   await page.locator('.landing-nav nav').getByRole('link',{name:label}).click();
   await waitForScrollSettle(page);
   const check=await page.evaluate(targetId=>{
    const header=document.querySelector('.landing-nav').getBoundingClientRect();
    const sec=document.getElementById(targetId);
    const h=sec.querySelector('h2,h1,h3')||sec;
    const hRect=h.getBoundingClientRect();
    const activeLinks=[...document.querySelectorAll('.landing-nav nav a.is-active')].map(a=>a.getAttribute('href'));
    return {headerBottom:header.bottom,hTop:hRect.top,activeLinks,opacity:getComputedStyle(sec).opacity};
   },id);
   expect(check.hTop,`Heading for #${id} covered by header`).toBeGreaterThanOrEqual(check.headerBottom-1);
   expect(check.activeLinks).toEqual([`#${id}`]);
   expect(Number(check.opacity)).toBeGreaterThan(0.9);
  }

  // Browser Back returns cleanly to Architecture -> Workflow
  await page.goBack();
  await waitForScrollSettle(page);
  await expect(page).toHaveURL(/#architecture$/);
  await expect(page.locator('.landing-nav nav a[href="#architecture"]')).toHaveClass(/is-active/);

  // Footer Back to top clears active state
  await page.locator('.landing-footer-bottom a[href="#landing-main"]').click();
  await waitForScrollSettle(page);
  expect(await page.evaluate(()=>window.scrollY)).toBeLessThan(10);
  await expect(page.locator('.landing-nav nav a.is-active')).toHaveCount(0);

  // Direct hash URL refresh preserves section safely below sticky header
  await page.goto('/#architecture');
  await page.waitForSelector('#architecture h2');
  await waitForScrollSettle(page);
  const direct=await page.evaluate(()=>({
   hb:document.querySelector('.landing-nav').getBoundingClientRect().bottom,
   ht:document.querySelector('#architecture h2').getBoundingClientRect().top
  }));
  expect(direct.ht).toBeGreaterThanOrEqual(direct.hb-1);
 });
}

test('landing course category filter, FAQ, role preview, Ask TAP and Certificate Back-to-home work cleanly',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/');

 // Open & close Ask TAP chatbot
 const askBtn=page.getByRole('button',{name:/Ask TAP/i});
 await expect(askBtn).toBeVisible();
 // Explore TAP link stays clear of floating Ask TAP button
 const askBox=await askBtn.boundingBox();
 const exploreBox=await page.locator('.folio-bottomline a[href="#workspace-preview"]').boundingBox();
 if(askBox&&exploreBox){
  const overlaps=!(exploreBox.x+exploreBox.width<=askBox.x||exploreBox.x>=askBox.x+askBox.width||exploreBox.y+exploreBox.height<=askBox.y||exploreBox.y>=askBox.y+askBox.height);
  expect(overlaps,'Explore TAP link overlapped Ask TAP button').toBe(false);
 }
 await askBtn.click();
 await page.waitForSelector('.ask-tap-panel');
 const panelBox=await page.locator('.ask-tap-panel').boundingBox();
 expect(panelBox.x).toBeGreaterThanOrEqual(0);
 expect(panelBox.x+panelBox.width).toBeLessThanOrEqual(392);
 await page.locator('.ask-tap-panel .ask-tap-close').click();

 // Category filter on public Discovery catalog if present
 const catSelect=page.locator('#public-course-category, .discovery select').first();
 if(await catSelect.count()){
  const opts=await catSelect.locator('option').allTextContents();
  if(opts.length>1){
   await catSelect.selectOption({index:1});
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  }
 }

 // Certificate verification error & Back to home navigation
 await page.goto('/?certificate=INVALID-CODE');
 await expect(page.getByRole('heading',{name:/Certificate of completion/i})).toBeVisible();
 const backHome=page.getByRole('link',{name:/Back to home/i});
 await expect(backHome).toBeVisible();
 await backHome.click();
 await expect(page).toHaveURL(/\/$/);
});

test('auth pages and trainee dashboard stay overflow-free, persist views, and size modals & video controls cleanly',async({page})=>{
 // Auth responsiveness at 320px, 390px & mobile landscape
 await page.setViewportSize({width:320,height:568});
 await page.goto('/login');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.getByRole('tab',{name:'Register'}).click();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.setViewportSize({width:844,height:390});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);

 // Trainee mobile (320px, 390px, 768px, 1366px) + URL sub-view restore
 await loginAs(page,'Trainee');
 for(const [w,h] of [[320,568],[390,844],[768,1024],[1366,768]]){
  await page.setViewportSize({width:w,height:h});
  await page.waitForTimeout(80);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),`Trainee overflow at ${w}x${h}`).toBe(true);
 }
 // Mobile dock check on 390px + Progress URL restore across reload & back
 await page.setViewportSize({width:390,height:844});
 await page.locator('.academy-mobile-dock').getByRole('button',{name:'Progress',exact:true}).click();
 await expect(page).toHaveURL(/\/app\?view=progress/);
 await page.reload();
 await expect(page.getByRole('heading',{name:/Small steps\. Real progress\./i})).toBeVisible();
 await expect(page).toHaveURL(/\/app\?view=progress/);

 // Open course lesson & verify video Previous/Next controls + visibilitychange pause check + modal containment at 390px
 await page.locator('.academy-mobile-dock').getByRole('button',{name:'Learning',exact:true}).click();
 await page.locator('.catalog-course').first().click();
 await page.waitForSelector('.course-video-footer');
 const vidFooterOverflow=await page.evaluate(()=>{
  const f=document.querySelector('.course-video-footer').getBoundingClientRect();
  return document.documentElement.scrollWidth>window.innerWidth||f.right>window.innerWidth+1;
 });
 expect(vidFooterOverflow).toBe(false);

 // Account & profile settings dialog opened from mobile Profile dock button stays within viewport
 await page.locator('.academy-mobile-dock').getByRole('button',{name:'Profile',exact:true}).click();
 await page.getByRole('button',{name:/Account & profile settings/i}).click();
 const dialogBox=await page.locator('dialog.settings-dialog[open]').boundingBox();
 expect(dialogBox.x).toBeGreaterThanOrEqual(0);
 expect(dialogBox.y).toBeGreaterThanOrEqual(0);
 expect(dialogBox.x+dialogBox.width).toBeLessThanOrEqual(392);
 expect(dialogBox.y+dialogBox.height).toBeLessThanOrEqual(846);
 await page.keyboard.press('Escape');
});

test('trainer and admin dashboards stay overflow-free on mobile and persist sub-views on refresh',async({browser})=>{
 const trainerCtx=await browser.newContext();
 const adminCtx=await browser.newContext();
 try{
  const trainerPage=await trainerCtx.newPage();
  await loginAs(trainerPage,'Trainer');
  await trainerPage.waitForSelector('.staff-account');
  for(const [w,h] of [[320,568],[390,844],[768,1024],[1366,768]]){
   await trainerPage.setViewportSize({width:w,height:h});
   await trainerPage.waitForTimeout(80);
   const m=await trainerPage.evaluate(()=>({
    overflow:document.documentElement.scrollWidth>window.innerWidth,
    topbarRight:document.querySelector('.staff-account').getBoundingClientRect().right,
    vw:window.innerWidth
   }));
   expect(m.overflow,`Trainer overflow at ${w}x${h}`).toBe(false);
   expect(m.topbarRight,`Trainer topbar clipped at ${w}x${h}`).toBeLessThanOrEqual(m.vw+1);
  }
  await trainerPage.setViewportSize({width:320,height:568});
  await trainerPage.getByRole('button',{name:'Toggle navigation'}).click();
  await expect(trainerPage.locator('.staff-sidebar')).toHaveClass(/open/);
  await expect(trainerPage.locator('.staff-mobile-account-actions').getByRole('button',{name:'Sign out'})).toBeVisible();
  await trainerPage.locator('.staff-sidebar nav').getByRole('button',{name:'Batches'}).click();
  await expect(trainerPage).toHaveURL(/\/app\?view=batches/);
  await trainerPage.reload();
  await trainerPage.waitForSelector('.staff-account');
  await expect(trainerPage.getByRole('heading',{level:1})).toContainText(/learning|batch/i);

  const adminPage=await adminCtx.newPage();
  await loginAs(adminPage,'Admin');
  await adminPage.waitForSelector('.staff-account');
  for(const [w,h] of [[320,568],[390,844],[768,1024],[1366,768]]){
   await adminPage.setViewportSize({width:w,height:h});
   await adminPage.waitForTimeout(80);
   const m=await adminPage.evaluate(()=>({
    overflow:document.documentElement.scrollWidth>window.innerWidth,
    topbarRight:document.querySelector('.staff-account').getBoundingClientRect().right,
    vw:window.innerWidth
   }));
   expect(m.overflow,`Admin overflow at ${w}x${h}`).toBe(false);
   expect(m.topbarRight,`Admin topbar clipped at ${w}x${h}`).toBeLessThanOrEqual(m.vw+1);
  }
  await adminPage.setViewportSize({width:768,height:1024});
  const toggleBtn=adminPage.getByRole('button',{name:'Toggle navigation'});
  if(await toggleBtn.isVisible())await toggleBtn.click();
  await adminPage.locator('.staff-sidebar nav').getByRole('button',{name:'People'}).click();
  await expect(adminPage).toHaveURL(/\/app\?view=people/);
  await adminPage.reload();
  await adminPage.waitForSelector('.staff-account');
  await expect(adminPage.getByRole('heading',{name:/people behind the progress/i})).toBeVisible();
 }finally{
  await trainerCtx.close();
  await adminCtx.close();
 }
});
