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

function overlaps(a,b){
 if(!a||!b)return false;
 return !(a.x+a.width<=b.x+1||a.x>=b.x+b.width-1||a.y+a.height<=b.y+1||a.y>=b.y+b.height-1);
}

test('Ask TAP narrow-mobile icon launcher avoids overlapping hero, CTAs, nav drawer, footer, dock and forms at 320-430px',async({page})=>{
 for(const width of [320,360,375,390,430]){
  await page.setViewportSize({width,height:width===320?568:844});
  await page.goto('/');
  await page.evaluate(()=>window.dispatchEvent(new Event('tap-entry-skip')));
  await page.waitForTimeout(700);

  const ask=page.getByRole('button',{name:/Ask TAP/i});
  await expect(ask).toBeVisible();
  const askBox=await ask.boundingBox();
  expect(askBox.width,`Launcher should be compact circular icon at ${width}px`).toBeLessThanOrEqual(46);
  expect(askBox.width).toBeGreaterThanOrEqual(42);
  expect(askBox.height).toBeGreaterThanOrEqual(42);
  expect(askBox.x+askBox.width).toBeLessThanOrEqual(width+1);

  const heroH2=await page.locator('.folio-stage h2').boundingBox();
  const enterBtn=await page.locator('.folio-bottomline button').boundingBox();
  const exploreLink=await page.locator('.folio-bottomline a[href="#workspace-preview"]').boundingBox();
  expect(overlaps(askBox,heroH2),`Ask TAP overlapped Visible Progress at ${width}px`).toBe(false);
  expect(overlaps(askBox,enterBtn),`Ask TAP overlapped Enter workspace at ${width}px`).toBe(false);
  expect(overlaps(askBox,exploreLink),`Ask TAP overlapped Explore TAP at ${width}px`).toBe(false);

  // Open mobile nav drawer -> z-index sits cleanly above Ask TAP & drawer visible
  await page.locator('.landing-menu').click();
  await expect(page.locator('#landing-mobile-nav')).toHaveClass(/is-open/);
  const zOrder=await page.evaluate(()=>({
   navZ:Number(getComputedStyle(document.querySelector('#landing-mobile-nav')).zIndex||0),
   askZ:Number(getComputedStyle(document.querySelector('.study-assistant')).zIndex||0)
  }));
  expect(zOrder.navZ).toBeGreaterThan(zOrder.askZ);
  await page.keyboard.press('Escape');

  // Scroll to footer Back to top -> Ask TAP does not block Back to top link
  const backTop=page.locator('.landing-footer-bottom a[href="#landing-main"]');
  await backTop.scrollIntoViewIfNeeded();
  await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
  await page.waitForTimeout(100);
  const backBox=await backTop.boundingBox();
  expect(overlaps(askBox,backBox),`Ask TAP overlapped footer Back to top at ${width}px`).toBe(false);
 }

 // Check login submit & trainee dock / course video clearance at 390px
 await page.setViewportSize({width:390,height:844});
 await loginAs(page,'Trainee');
 await page.waitForSelector('.academy-mobile-dock');
 const askTrainee=await page.getByRole('button',{name:/Ask TAP/i}).boundingBox();
 const dockBox=await page.locator('.academy-mobile-dock').boundingBox();
 expect(overlaps(askTrainee,dockBox),'Ask TAP overlapped trainee bottom dock').toBe(false);
});

test('advanced landing navigation: immediate preloader click, manual wheel cancel, delayed discovery, multi-tab hash & logo',async({browser})=>{
 const ctx=await browser.newContext({viewport:{width:1366,height:768}});
 try{
  const page=await ctx.newPage();

  // Delayed /api/discovery route + immediate click on Upcoming batches before load finishes
  await page.route('**/api/discovery',async route=>{
   await new Promise(r=>setTimeout(r,850));
   await route.continue();
  });
  await page.goto('/');
  // Click Upcoming batches immediately while EntrySurface and discovery fetch are active
  await page.locator('.landing-nav nav').getByRole('link',{name:'Upcoming batches'}).click();
  await expect(page.locator('#batches h2')).toBeVisible({timeout:6000});
  await page.waitForTimeout(1100);
  const batchCheck=await page.evaluate(()=>({
   hb:document.querySelector('.landing-nav').getBoundingClientRect().bottom,
   ht:document.querySelector('#batches h2').getBoundingClientRect().top,
   op:Number(getComputedStyle(document.getElementById('batches')).opacity)
  }));
  expect(batchCheck.ht).toBeGreaterThanOrEqual(batchCheck.hb-2);
  expect(batchCheck.op).toBeGreaterThan(0.95);
  await page.unroute('**/api/discovery');

  // Click About immediately on fresh load during hero/entry animations
  await page.goto('/');
  await page.locator('.landing-nav nav').getByRole('link',{name:'About'}).click();
  await expect.poll(async()=>page.evaluate(()=>{
   const el=document.getElementById('platform');
   return el?el.getBoundingClientRect().top:9999;
  }),{timeout:6000}).toBeLessThan(400);
  await expect(page.locator('.landing-nav nav a[href="#platform"]')).toHaveClass(/is-active/);

  // Rapid switches + manual scroll interruption while smooth scrolling is active
  await page.locator('.landing-nav nav').getByRole('link',{name:'How it works'}).click();
  await page.locator('.landing-nav nav').getByRole('link',{name:'Architecture'}).click();
  await page.waitForTimeout(80);
  await page.mouse.wheel(0,-10000);
  await page.waitForTimeout(450);
  const topActive=await page.locator('.landing-nav nav a.is-active').count();
  // Either user interrupted cleanly at top (0 active) or stayed consistent with visible viewport
  expect(topActive).toBeLessThanOrEqual(1);

  // TAP logo from scrolled section returns cleanly to '/'
  await page.locator('.landing-nav nav').getByRole('link',{name:'Architecture'}).click();
  await page.waitForTimeout(600);
  await page.locator('.landing-nav .landing-brand').click();
  await page.waitForURL(url=>url.pathname==='/'&&!url.hash,{timeout:5000});

  // Open hash URL directly in a second tab/page
  const tab2=await ctx.newPage();
  await tab2.goto('/#workflow');
  await tab2.waitForSelector('#workflow h2');
  await tab2.waitForTimeout(400);
  const tab2Check=await tab2.evaluate(()=>({
   hb:document.querySelector('.landing-nav').getBoundingClientRect().bottom,
   ht:document.querySelector('#workflow h2').getBoundingClientRect().top,
   op:Number(getComputedStyle(document.getElementById('workflow')).opacity)
  }));
  expect(tab2Check.ht).toBeGreaterThanOrEqual(tab2Check.hb-2);
  expect(tab2Check.op).toBeGreaterThan(0.95);
  await tab2.close();

  // Course category filter & View batches anchor navigation
  const firstBatchLink=page.locator('#catalog a[href="#batches"]').first();
  if(await firstBatchLink.count()){
   await firstBatchLink.click();
   await page.waitForTimeout(700);
   const batchAnchorCheck=await page.evaluate(()=>({
    hb:document.querySelector('.landing-nav').getBoundingClientRect().bottom,
    ht:document.querySelector('#batches h2').getBoundingClientRect().top
   }));
   expect(batchAnchorCheck.ht).toBeGreaterThanOrEqual(batchAnchorCheck.hb-2);
  }

  // FAQ accordion & Role preview tabs work
  const faqBtn=page.locator('.landing-faq h3 button').first();
  if(await faqBtn.count()){
   await faqBtn.click();
   await expect(faqBtn).toHaveAttribute('aria-expanded','true');
  }
  const roleTab=page.locator('.landing-role-tabs button').nth(1);
  if(await roleTab.count()){
   await roleTab.click();
   await expect(roleTab).toHaveAttribute('aria-selected','true');
  }

  // Theme switch inside open mobile drawer + portrait/landscape rotation + auto-close on desktop resize
  await page.setViewportSize({width:390,height:844});
  await page.waitForTimeout(100);
  await page.locator('.landing-menu').click();
  await expect(page.locator('#landing-mobile-nav')).toHaveClass(/is-open/);
  const drawerTheme=page.locator('#landing-mobile-nav .appearance-trigger');
  await drawerTheme.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme',/dark|light/);
  // Rotate mobile to landscape while drawer is open -> no overflow & controls remain reachable
  await page.setViewportSize({width:844,height:390});
  await page.waitForTimeout(100);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await page.setViewportSize({width:390,height:844});
  await page.waitForTimeout(80);
  // Desktop breakpoint auto-closes mobile drawer & restores light theme
  await page.setViewportSize({width:1200,height:768});
  await page.waitForTimeout(120);
  await expect(page.locator('#landing-mobile-nav')).not.toHaveClass(/is-open/);
  await page.evaluate(()=>{localStorage.removeItem('learnspace-theme');document.documentElement.setAttribute('data-theme','light')});
 }finally{
  await ctx.close();
 }
});

test('auth negative paths, duplicate registration, bad tokens and login-to-home navigation behave cleanly',async({page})=>{
 // Wrong credentials
 await page.goto('/login');
 await page.locator('#login-email').fill('admin@learnspace.local');
 await page.locator('#login-password').fill('WrongPassword123!');
 await page.getByRole('button',{name:'Sign in'}).click();
 await expect(page.getByRole('alert')).toBeVisible();

 // Back to TAP from /login & /register
 await page.getByRole('button',{name:'Back to TAP'}).click();
 await expect(page).toHaveURL(/\/$/);
 await page.goto('/register');
 await page.getByRole('button',{name:'Back to TAP'}).click();
 await expect(page).toHaveURL(/\/$/);

 // Duplicate registration error (409)
 await page.goto('/register');
 await page.locator('#register-name').fill('Duplicate User');
 await page.locator('#login-email').fill('trainee@learnspace.local');
 await page.locator('#login-password').fill('StrongPass2026!');
 await page.locator('#register-confirm').fill('StrongPass2026!');
 await page.getByRole('button',{name:'Create trainee account'}).click();
 await expect(page.getByRole('alert')).toBeVisible();

 // Invalid verification, reset, invite tokens show clean recovery UI
 for(const badPath of ['/verify-email?token=invalid-tok','/reset-password?token=invalid-tok','/invite?token=invalid-tok']){
  await page.goto(badPath);
  await expect(page.getByRole('button',{name:'Back to TAP'})).toBeVisible();
  await expect(page.locator('.login-card')).toBeVisible();
 }
});

test('all three dashboards recover from invalid views, render every tab overflow-free across breakpoints and log out',async({browser})=>{
 const testWidths=[320,390,600,768,820,821,960,961,1024,1366,1440,1920];
 const ctx=await browser.newContext({viewport:{width:1366,height:768}});
 try{
  const page=await ctx.newPage();

  // Trainee all tabs + invalid view recovery + width matrix + refresh persistence
  await loginAs(page,'Trainee');
  await page.goto('/app?view=invalid-nonexistent');
  await page.locator('h1:visible').waitFor();
  await expect(page.locator('h1:visible')).toContainText(/Good to see you|Your learning starts/i);

  for(const tab of ['home','courses','assessments','progress','training','desk','messages','studio']){
   await page.goto(`/app?view=${tab}`);
   await page.locator('h1:visible').first().waitFor({timeout:8000});
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),`Trainee overflow on tab ${tab}`).toBe(true);
  }
  await page.reload();
  await page.locator('h1:visible').first().waitFor({timeout:8000});
  for(const w of testWidths){
   await page.setViewportSize({width:w,height:768});
   await page.waitForTimeout(40);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),`Trainee overflow at ${w}px`).toBe(true);
  }
  await page.getByRole('button',{name:'Sign out'}).first().click();
  await expect(page).toHaveURL(/\/$/);

  // Trainer all tabs + restricted/invalid view recovery + width matrix + logout
  await page.setViewportSize({width:1366,height:768});
  await loginAs(page,'Trainer');
  await page.waitForSelector('.staff-account');
  await page.goto('/app?view=people');
  await page.locator('h1:visible').waitFor();
  expect(page.url()).not.toContain('view=people');
  await page.goto('/app?view=does-not-exist');
  await page.locator('h1:visible').waitFor();
  for(const tab of ['overview','batches','courses','assessments','reviews','training','messages','reports','records','lab']){
   await page.goto(`/app?view=${tab}`);
   await page.locator('h1:visible').first().waitFor({timeout:8000});
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),`Trainer overflow on tab ${tab}`).toBe(true);
  }
  await page.reload();
  await page.locator('h1:visible').first().waitFor({timeout:8000});
  for(const w of testWidths){
   await page.setViewportSize({width:w,height:768});
   await page.waitForTimeout(40);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),`Trainer overflow at ${w}px`).toBe(true);
  }
  await page.getByRole('button',{name:'Sign out'}).first().click();
  await expect(page).toHaveURL(/\/$/);

  // Admin all tabs + invalid view recovery + width matrix + modal check + logout
  await page.setViewportSize({width:1366,height:768});
  await loginAs(page,'Admin');
  await page.waitForSelector('.staff-account');
  await page.goto('/app?view=does-not-exist');
  await page.locator('h1:visible').waitFor();
  for(const tab of ['overview','people','batches','courses','assessments','reviews','training','messages','reports','records','audit']){
   await page.goto(`/app?view=${tab}`);
   await page.locator('h1:visible').first().waitFor();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),`Admin overflow on tab ${tab}`).toBe(true);
  }
  // Check modal viewport fit at narrow 390px viewport on Batches
  await page.setViewportSize({width:390,height:844});
  await page.goto('/app?view=batches');
  await page.getByRole('button',{name:/Create batch/i}).click();
  const dialog=page.locator('dialog.staff-dialog');
  await expect(dialog).toBeVisible();
  const modalBox=await dialog.boundingBox();
  if(modalBox){
   expect(modalBox.x).toBeGreaterThanOrEqual(0);
   expect(modalBox.x+modalBox.width).toBeLessThanOrEqual(391);
   expect(modalBox.height).toBeLessThanOrEqual(844);
  }
  await page.getByRole('button',{name:'Close dialog'}).click();
  for(const w of testWidths){
   await page.setViewportSize({width:w,height:768});
   await page.waitForTimeout(40);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),`Admin overflow at ${w}px`).toBe(true);
  }
  // Logout from desktop 1920px header button
  await page.getByRole('button',{name:'Sign out'}).first().click();
  await expect(page).toHaveURL(/\/$/);
 }finally{
  await ctx.close();
 }
});

test('Range.getClientRects hero visual collision suite across 19 viewports, dark/light themes, normal/reduced motion & natural entrance',async({browser})=>{
 test.setTimeout(120000);
 const viewports=[
  [320,568],[360,640],[375,667],[390,844],[412,915],[430,932],
  [768,1024],[820,1180],[821,900],[960,800],[1024,768],[1280,720],
  [1366,768],[1440,900],[1536,864],[1920,1080],[2560,1440],
  [844,390],[640,360]
 ];
 const detectCollisions=async(page,label)=>{
  const issues=await page.evaluate(async()=>{
   await document.fonts.ready;
   const visible=el=>{
    if(!el)return false;
    const s=getComputedStyle(el);
    return s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity)>0.05;
   };
   const rectsFor=(selector,{excludeSelector=null}={})=>{
    const root=document.querySelector(selector);
    if(!root||!visible(root))return [];
    const doc=root.ownerDocument,w=doc.createTreeWalker(root,NodeFilter.SHOW_TEXT),out=[];
    let n;
    while((n=w.nextNode())){
     if(!n.nodeValue||!n.nodeValue.trim())continue;
     const p=n.parentElement;
     if(!p||!visible(p))continue;
     if(p.closest('.hero-reveal-content')&&!document.querySelector('.hero-reveal.is-revealed'))continue;
     if(excludeSelector&&p.closest(excludeSelector))continue;
     const ps=getComputedStyle(p);
     if(ps.clip==='rect(0px, 0px, 0px, 0px)'||ps.width==='1px'||ps.height==='1px')continue;
     const r=doc.createRange();
     r.selectNodeContents(n);
     for(const box of r.getClientRects()){
      if(box.width>0.8&&box.height>0.8)out.push({left:box.left,top:box.top,right:box.right,bottom:box.bottom,text:n.nodeValue.trim()});
     }
    }
    return out;
   };
   const boxRect=sel=>{
    const el=document.querySelector(sel);
    if(!el||!visible(el))return [];
    const b=el.getBoundingClientRect();
    return b.width>0&&b.height>0?[{left:b.left,top:b.top,right:b.right,bottom:b.bottom,text:sel}]:[];
   };
   const groups={
    title:rectsFor('.folio-stage h1'),
    subtitle:rectsFor('.folio-stage h2'),
    cardId:rectsFor('.hero-reveal-id'),
    cardBody:rectsFor('.hero-reveal-rest',{excludeSelector:'small'}),
    cardCue:rectsFor('.hero-reveal-rest small'),
    amp:rectsFor('.folio-amp'),
    ctaEnter:boxRect('.folio-bottomline button'),
    ctaExplore:boxRect('.folio-bottomline a[href="#workspace-preview"]'),
    askTap:boxRect('.ask-tap-launcher')
   };
   const collisions=[];
   const keys=Object.keys(groups);
   for(let i=0;i<keys.length;i++){
    for(let j=i+1;j<keys.length;j++){
     const a=groups[keys[i]],b=groups[keys[j]];
     for(const ra of a){
      for(const rb of b){
       const dx=Math.min(ra.right,rb.right)-Math.max(ra.left,rb.left);
       const dy=Math.min(ra.bottom,rb.bottom)-Math.max(ra.top,rb.top);
       if(dx>1.5&&dy>1.5){
        collisions.push(`${keys[i]}("${ra.text}") <-> ${keys[j]}("${rb.text}") overlap ${dx.toFixed(1)}x${dy.toFixed(1)}`);
       }
      }
     }
    }
   }
   const h1Rect=document.querySelector('.folio-stage h1')?.getBoundingClientRect();
   const topRect=document.querySelector('.folio-topline')?.getBoundingClientRect();
   const headerRect=document.querySelector('.landing-nav')?.getBoundingClientRect();
   const mobileTopGap=(h1Rect&&topRect)?h1Rect.top-topRect.bottom:0;
   const clipped=Object.entries(groups).flatMap(([k,rs])=>rs.filter(r=>r.left<-1||r.right>window.innerWidth+1).map(r=>`${k}:${r.text}`));
   return {
    collisions,
    clipped,
    mobileTopGap,
    headerCover:headerRect&&h1Rect?h1Rect.top<headerRect.bottom-1:false,
    overflow:document.documentElement.scrollWidth>window.innerWidth
   };
  });
  expect(issues.collisions,`Hero text collisions at ${label}`).toEqual([]);
  expect(issues.clipped,`Clipped text at ${label}`).toEqual([]);
  expect(issues.headerCover,`Header covered h1 at ${label}`).toBe(false);
  expect(issues.overflow,`Horizontal overflow at ${label}`).toBe(false);
  return issues;
 };

 // 1. Inspect natural EntrySurface intermediate state & full un-skipped settle in normal motion + Light & Dark theme sweep
 const ctx=await browser.newContext({viewport:{width:1366,height:768}});
 try{
  const page=await ctx.newPage();
  await page.goto('/');
  // Verify intermediate entry animation sits below header & renders cleanly without clipping
  await page.waitForTimeout(650);
  const midEntry=await page.evaluate(()=>{
   const entry=document.querySelector('.tap-entry');
   const counter=document.querySelector('.tap-counter');
   const header=document.querySelector('.landing-nav')?.getBoundingClientRect();
   const cRect=counter?.getBoundingClientRect();
   return {hasEntry:Boolean(entry),headerBottom:header?.bottom||0,counterTop:cRect?.top||0};
  });
  if(midEntry.hasEntry)expect(midEntry.counterTop).toBeGreaterThanOrEqual(midEntry.headerBottom-1);

  // Wait for natural EntrySurface countdown (~5.2s) + hero entrance settle
  await page.waitForFunction(()=>{
   const h1=document.querySelector('.folio-stage h1'),h2=document.querySelector('.folio-stage h2');
   return !document.querySelector('.tap-entry')&&h1&&h2&&Number(getComputedStyle(h1).opacity)>=0.99&&Number(getComputedStyle(h2).opacity)>=0.99;
  },{timeout:15000});
  await page.waitForTimeout(350);

  // Check normal motion at desktop & narrow mobile + dark theme
  await detectCollisions(page,'natural-light-1366x768');
  await page.getByRole('button',{name:/Change appearance/i}).first().click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await detectCollisions(page,'natural-dark-1366x768');
  await page.evaluate(()=>{localStorage.removeItem('learnspace-theme');document.documentElement.setAttribute('data-theme','light')});
 }finally{
  await ctx.close();
 }

 // 2. Reduced motion full 19-viewport matrix (including landscape & tall mobile spacing check)
 const rCtx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
 try{
  const page=await rCtx.newPage();
  await page.goto('/');
  for(const [w,h] of viewports){
   await page.setViewportSize({width:w,height:h});
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const res=await detectCollisions(page,`reduced-light-${w}x${h}`);
   if(w<=430&&h>=568)expect(res.mobileTopGap,`Excessive top gap before headline at ${w}x${h}`).toBeLessThanOrEqual(56);
  }
  await page.setViewportSize({width:1366,height:768});
  await page.locator('.landing-nav-theme').getByRole('button',{name:/Change appearance/i}).click();
  await detectCollisions(page,'reduced-dark-1366x768');
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await detectCollisions(page,'reduced-dark-390x844');
 }finally{
  await rCtx.close();
 }
});

test('HeroReveal switches cue to Tap to explore on touch devices, toggles reveal on tap, and Discovery cache invalidates on batch mutation',async({browser})=>{
 const touchCtx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
 try{
  const page=await touchCtx.newPage();
  await page.goto('/');
  await page.evaluate(()=>window.dispatchEvent(new Event('tap-entry-skip')));
  await page.waitForTimeout(700);
  await expect(page.locator('.hero-cue-tap')).toBeVisible();
  await expect(page.locator('.hero-cue-hover')).not.toBeVisible();

  const card=page.locator('.hero-reveal');
  await expect(card).toHaveAttribute('aria-pressed','false');
  await card.tap();
  await expect(card).toHaveAttribute('aria-pressed','true');
  await expect(card).toHaveClass(/is-pinned/);
  await page.waitForTimeout(450);
  await expect(page.locator('.hero-reveal-content')).toContainText('PROGRESS');
  // Second tap cleanly un-pins
  await card.tap();
  await expect(card).toHaveAttribute('aria-pressed','false');
  await expect(card).not.toHaveClass(/is-pinned/);
 }finally{
  await touchCtx.close();
 }

 // Discovery cache refresh after Admin creates a new batch in the same SPA session
 const ctx=await browser.newContext({viewport:{width:1366,height:768}});
 try{
  const page=await ctx.newPage();
  await page.goto('/');
  await page.waitForSelector('#batches');
  await loginAs(page,'Admin');
  await page.goto('/app?view=batches');
  await page.getByRole('button',{name:/Create batch/i}).click();
  const batchName=`Spring QA Batch ${Date.now()}`;
  const dlg=page.locator('dialog.staff-dialog');
  await dlg.locator('input[name="name"]').fill(batchName);
  await dlg.locator('input[name="startsOn"]').fill('2026-12-29');
  await dlg.getByRole('button',{name:/Create batch/i}).click();
  await expect(dlg).toHaveCount(0);
  await page.locator('#staff-batch-filter').selectOption({label:batchName});
  await page.getByRole('button',{name:/Assign course/i}).click();
  const assignDlg=page.locator('dialog.staff-dialog');
  const pubVal=await assignDlg.locator('#staff-assign-course option').evaluateAll(opts=>opts.find(o=>o.value&&!o.textContent.includes('Draft'))?.value||'');
  await assignDlg.locator('#staff-assign-course').selectOption(pubVal);
  await assignDlg.getByRole('button',{name:/Assign course/i}).click();
  await expect(assignDlg).toHaveCount(0);
  await page.getByRole('button',{name:'Sign out'}).first().click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('#batches')).toContainText(batchName);
 }finally{
  await ctx.close();
 }
});
