import {test,expect} from '@playwright/test';

async function dismissBadgeIfPresent(page){
 await page.getByRole('button',{name:/Enter workspace/i}).click({timeout:10000});
}

test('landing page loads fonts, favicon, manifest without CSP/console errors and toggles theme',async({page})=>{
 const consoleErrors=[];
 const pageErrors=[];
 const cspViolations=[];
 const badResponses=[];
 page.on('console',msg=>{
  if(msg.type()==='error'&&!msg.text().includes('401 (Unauthorized)'))consoleErrors.push(msg.text());
 });
 page.on('response',res=>{
  if(res.status()>=400&&!res.url().endsWith('/api/auth/me'))badResponses.push(`${res.status()} ${res.url()}`);
 });
 page.on('pageerror',err=>pageErrors.push(err.message));
 await page.addInitScript(()=>{
  window.__csp=[];
  document.addEventListener('securitypolicyviolation',e=>window.__csp.push(e.blockedURI||e.violatedDirective));
 });

 await page.goto('/');
 await expect(page.getByRole('heading',{level:1})).toBeVisible();
 for(const asset of ['/favicon.ico','/manifest.webmanifest','/assets/icon-192.png','/assets/fonts/cardo-regular-latin.woff2']){
  const res=await page.request.get(asset);
  expect(res.status(),`Expected 200 for ${asset}`).toBe(200);
 }

 // Toggle dark/light appearance control directly (iOS-style 1-click toggle)
 const toggle=page.getByRole('button',{name:/Change appearance/i});
 await expect(page.locator('html')).toHaveAttribute('data-theme','light');
 await toggle.click();
 await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 await toggle.click();
 await expect(page.locator('html')).toHaveAttribute('data-theme','light');

 cspViolations.push(...await page.evaluate(()=>window.__csp||[]));
 expect(badResponses).toEqual([]);
 expect(cspViolations).toEqual([]);
 expect(pageErrors).toEqual([]);
 expect(consoleErrors).toEqual([]);
});

test('forgot password, trainee registration, settings profile/password update, and email verification banner work',async({page})=>{
 await page.goto('/login');
 await page.getByRole('button',{name:'Forgot password?'}).click();
 await expect(page).toHaveURL(/\/forgot-password/);
 await page.locator('#login-email').fill('trainee@learnspace.local');
 await page.getByRole('button',{name:'Send reset link'}).click();
 await expect(page.getByText(/If an account exists for that email address/i)).toBeVisible();

 await page.getByRole('button',{name:'Back to sign in'}).click();
 await page.getByRole('tab',{name:'Register'}).click();
 const email=`e2e-${Date.now()}@example.com`;
 await page.locator('#register-name').fill('Playwright Learner');
 await page.locator('#login-email').fill(email);
 await page.locator('#login-password').fill('PlaywrightPass2026!');
 await page.locator('#register-confirm').fill('PlaywrightPass2026!');
 await page.getByRole('button',{name:'Create trainee account'}).click();

 await expect(page.getByRole('button',{name:/Enter workspace/i})).toBeVisible();
 await page.getByRole('button',{name:/Flip pass/i}).click();
 await page.getByRole('button',{name:/Enter workspace/i}).click();

 await expect(page.getByText(/Confirm your email address/i)).toBeVisible();
 await page.getByRole('button',{name:'Resend verification email'}).click();
 await expect(page.getByText(/Verification email sent/i)).toBeVisible();

 // Open Account & profile settings and update profile details + password
 await page.getByRole('button',{name:'Your profile'}).click();
 await page.getByRole('button',{name:/Account & profile settings/i}).click();
 await page.locator('#settings-full-name').fill('Playwright Updated');
 await page.locator('#settings-headline').fill('Platform Trainee');
 await page.locator('#settings-location').fill('Bengaluru, IN');
 await page.getByRole('button',{name:/Save profile/i}).click();
 await expect(page.getByText(/Profile saved/i)).toBeVisible();

 await page.locator('#settings-current-password').fill('PlaywrightPass2026!');
 await page.locator('#settings-new-password').fill('UpdatedPass2026!!');
 await page.locator('#settings-confirm-password').fill('UpdatedPass2026!!');
 await page.getByRole('button',{name:'Update password'}).click();
 await expect(page.getByText(/Password updated/i)).toBeVisible();
});

test('real-time lesson Q&A syncs between trainee and trainer via SSE',async({browser})=>{
 const traineeCtx=await browser.newContext();
 const trainerCtx=await browser.newContext();
 const traineePage=await traineeCtx.newPage();
 const trainerPage=await trainerCtx.newPage();

 try{
  await traineePage.goto('/login');
  await traineePage.getByText(/Using the seeded demonstration database/i).click();
  await traineePage.getByRole('button',{name:'Trainee',exact:true}).click();
  await traineePage.getByRole('button',{name:'Sign in'}).click();
  await dismissBadgeIfPresent(traineePage);

  await traineePage.getByRole('button',{name:/Continue training|Review course/i}).click();
  await traineePage.getByRole('tab',{name:'Discussion'}).click();
  await traineePage.getByRole('button',{name:'Ask a question'}).click();
  const title=`SSE E2E Question ${Date.now()}`;
  await traineePage.locator('#qa-thread-title').fill(title);
  await traineePage.locator('#qa-thread-body').fill('Does SSE push this live to the trainer?');
  await traineePage.getByRole('button',{name:'Post question'}).click();
  await expect(traineePage.getByRole('heading',{name:title})).toBeVisible();

  await trainerPage.goto('/login');
  await trainerPage.getByText(/Using the seeded demonstration database/i).click();
  await trainerPage.getByRole('button',{name:'Trainer',exact:true}).click();
  await trainerPage.getByRole('button',{name:'Sign in'}).click();
  await dismissBadgeIfPresent(trainerPage);

  await trainerPage.getByRole('button',{name:'Courses',exact:true}).click();
  await trainerPage.getByRole('button',{name:/Course Q&A/i}).first().click();
  await expect(trainerPage.getByRole('heading',{name:title})).toBeVisible();

  const card=trainerPage.locator('article.qa-thread',{hasText:title});
  await card.getByRole('button',{name:/^Reply\s*\(/}).click();
  await card.locator('textarea[name="replyBody"]').fill('Yes, delivered instantaneously over SSE!');
  await card.getByRole('button',{name:'Post reply'}).click();
  await card.getByRole('button',{name:'Accept answer'}).click();

  // Trainee tab sees reply + Accepted answer without reloading
  const traineeCard=traineePage.locator('article.qa-thread',{hasText:title});
  await expect(traineeCard.getByText('Yes, delivered instantaneously over SSE!')).toBeVisible({timeout:5000});
  await expect(traineeCard.getByText('Accepted answer')).toBeVisible({timeout:5000});
 }finally{
  await traineeCtx.close();
  await trainerCtx.close();
 }
});

test('admin sends cohort invite link and invited trainee accepts into December cohort',async({browser})=>{
 const adminCtx=await browser.newContext();
 const inviteCtx=await browser.newContext();
 const adminPage=await adminCtx.newPage();
 const invitePage=await inviteCtx.newPage();

 try{
  await adminPage.goto('/login');
  await adminPage.getByText(/Using the seeded demonstration database/i).click();
  await adminPage.getByRole('button',{name:'Admin',exact:true}).click();
  await adminPage.getByRole('button',{name:'Sign in'}).click();
  await dismissBadgeIfPresent(adminPage);

  await adminPage.getByRole('button',{name:'People',exact:true}).click();
  await adminPage.getByRole('button',{name:'Invite by email'}).click();
  await adminPage.locator('#invite-create-email').fill(`invited-${Date.now()}@example.com`);
  await adminPage.locator('#invite-create-name').fill('Invited E2E');
  await adminPage.locator('#invite-create-batch').selectOption('december');
  await adminPage.getByRole('button',{name:/Create & send invite/i}).click();

  const inviteInput=adminPage.locator('#invite-generated-url');
  await expect(inviteInput).toBeVisible();
  const inviteUrl=await inviteInput.inputValue();
  expect(inviteUrl).toContain('/invite?token=');

  await invitePage.goto(inviteUrl);
  await expect(invitePage.getByRole('heading',{name:'Accept your invitation.'})).toBeVisible();
  await expect(invitePage.getByText('December cohort').first()).toBeVisible();
  await invitePage.locator('#invite-password').fill('InvitedStrong2026!');
  await invitePage.locator('#invite-confirm').fill('InvitedStrong2026!');
  await invitePage.getByRole('button',{name:'Activate account'}).click();

  await dismissBadgeIfPresent(invitePage);
  await expect(invitePage.getByText('December cohort').first()).toBeVisible();
 }finally{
  await adminCtx.close();
  await inviteCtx.close();
 }
});

test('trainee uses in-lesson Explain Simply AI tutor quick modes and custom prompt',async({page})=>{
 await page.goto('/login');
 await page.getByText(/Using the seeded demonstration database/i).click();
 await page.getByRole('button',{name:'Trainee',exact:true}).click();
 await page.getByRole('button',{name:'Sign in'}).click();
 await dismissBadgeIfPresent(page);

 await page.getByRole('button',{name:/Continue training|Review course/i}).click();
 const tutor=page.getByRole('region',{name:/Explain simply AI tutor/i});
 await expect(tutor).toBeVisible();
 await tutor.getByRole('button',{name:'Explain simply'}).click();
 await expect(tutor.locator('.lesson-tutor-answer')).toBeVisible();
 await expect(tutor.getByText('Lesson guide')).toBeVisible();

 await tutor.locator('#lesson-tutor-prompt').fill('Why does cleaning come first?');
 await tutor.getByRole('button',{name:'Explain',exact:true}).click();
 await expect(tutor.getByText('Custom question')).toBeVisible();
 await expect(tutor.getByText('Referenced from this lesson')).toBeVisible();

 await tutor.locator('#lesson-tutor-prompt').fill('Data quality');
 await tutor.getByRole('button',{name:'Practice quiz'}).click();
 await expect(tutor.getByText(/Practice quiz · Data quality/i)).toBeVisible();
 await tutor.locator('#tutor-q-0-0').check();
 await tutor.locator('#tutor-q-1-0').check();
 await tutor.locator('#tutor-q-2-0').check();
 await tutor.getByRole('button',{name:'Check answers'}).click();
 await expect(tutor.getByText(/Score: \d+ \/ 3/)).toBeVisible();

 await tutor.locator('#lesson-tutor-prompt').fill('Architecture of Kubernetes');
 await tutor.getByRole('button',{name:'Visual diagram'}).click();
 await expect(tutor.getByRole('img',{name:/Kubernetes/i})).toBeVisible();
 await expect(tutor.getByRole('button',{name:'SVG'})).toBeVisible();
});
