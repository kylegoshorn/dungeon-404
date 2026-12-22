/** Phase A acceptance (A4) in real browsers against a local fictional database: teacher creates a class (locked by
 *  default), opens registration, a student self-registers on an iPad-sized screen, the teacher approves and seats them,
 *  the student creates a character (resumable), registration is locked and a new attempt refused, the existing student
 *  still signs in, submits Bell Work, the teacher sees it and awards XP, and the student's XP updates.
 *  QA_ENGINE=chromium|webkit, QA_VIEWPORT=portrait|landscape. WebKit needs QA_BASE=https://127.0.0.1:3443 (local proxy). */
import {chromium,webkit} from 'playwright'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
const engine=process.env.QA_ENGINE??'chromium', viewport=process.env.QA_VIEWPORT??'portrait'
if(!['chromium','webkit'].includes(engine)||!['portrait','landscape'].includes(viewport))throw Error('QA_ENGINE and QA_VIEWPORT required')
const base=process.env.QA_BASE??'http://127.0.0.1:3097'
if(!/^https?:\/\/127\.0\.0\.1:\d+$/.test(base))throw Error('QA_BASE must be a loopback address')
const out=`qa-artifacts/enrollment/${engine}-${viewport}`; mkdirSync(out,{recursive:true})
const cls=JSON.parse(readFileSync('qa-artifacts/enrollment/class.json','utf8'))
const ipad=viewport==='portrait'?{width:768,height:1024}:{width:1024,height:768}
const tag=`${engine==='webkit'?'W':'C'}${viewport==='portrait'?'p':'l'}`
const first=`Quinby${tag==='Cp'?'':tag==='Cl'?'a':tag==='Wp'?'e':'o'}`, initial='Z', pin='482913'
const steps=[]; const ok=s=>{steps.push(s);console.log('✓',s)}
const browser=await (engine==='webkit'?webkit:chromium).launch({headless:true})
const opts=(v)=>({viewport:v,ignoreHTTPSErrors:base.startsWith('https://'),reducedMotion:'reduce'})
const pageErrors=[], navigationAborts=[]
// WebKit reports a same-origin fetch cancelled by a page navigation (Next.js route prefetch, Bell Work/checkpoint polling)
// as "Fetch API cannot load <same origin> due to access control checks". Recorded separately; every other page error fails.
const origin=base.replace(/^https?:\/\//,''), aborted=e=>{const m=/^Fetch API cannot load (https?):\s*\/+([^/\s]+)(\/\S*)? due to access control checks\.$/.exec(e);return Boolean(m&&m[2]===origin)}
const newPage=async(ctx)=>{const p=await ctx.newPage();p.on('pageerror',e=>(aborted(String(e))?navigationAborts:pageErrors).push(String(e)));p.on('dialog',d=>d.type()==='prompt'?d.accept('OPEN ALL'):d.accept());return p}
try{
 // ---- Teacher (desktop)
 const tctx=await browser.newContext(opts({width:1366,height:900})),t=await newPage(tctx)
 await t.goto(base,{waitUntil:'domcontentloaded'});await t.getByRole('button',{name:'Enter as Teacher'}).click();await t.waitForURL('**/teacher**')
 await t.goto(base+'/teacher/enrollment',{waitUntil:'domcontentloaded'});await t.getByRole('heading',{name:'Student Enrollment'}).waitFor();await t.waitForLoadState('networkidle')
 // 1–2. Create a class; it starts locked.
 const period=String(7+['Cp','Cl','Wp','Wl'].indexOf(tag))
 await t.getByText('Create a class').click()
 await t.locator('.enroll-create-form').getByLabel('Grade').selectOption('8th')
 await t.locator('.enroll-create-form').getByLabel('Period').fill(period)
 await t.getByRole('button',{name:'Create class'}).click()
 const newCard=t.locator('.enroll-class').filter({has:t.getByRole('heading',{name:`8.${period}`,exact:true})})
 await newCard.waitFor({timeout:30000})
 if(!/LOCKED/.test(await newCard.locator('.enroll-class-head').innerText()))throw Error('A new class must start locked')
 ok('1. teacher creates a class; 2. registration starts LOCKED')
 const newCode=(await newCard.locator('.enroll-code').innerText()).trim()
 // 3. Unlock registration in the scheduled demo class.
 const card=t.locator('.enroll-class').filter({has:t.getByRole('heading',{name:cls.name,exact:true})})
 if(!/LOCKED/.test(await card.locator('.enroll-class-head').innerText()))throw Error('Existing class must start locked')
 await card.getByRole('button',{name:'Open registration'}).click()
 await card.getByText(/OPEN until/).waitFor({timeout:30000})
 const code=(await card.locator('.enroll-code').innerText()).trim()
 if(!/^[A-Z2-9]{6}$/.test(code))throw Error('Join code missing')
 ok('3. teacher unlocks registration (timed window shown)')
 await card.getByRole('button',{name:'Show on projector'}).click()
 await t.getByRole('dialog').getByText(code).waitFor();await t.screenshot({path:`${out}/teacher-projector-code.png`})
 await t.getByRole('button',{name:'Close'}).click()

 // ---- Student on an iPad-sized screen
 const sctx=await browser.newContext({...opts(ipad),hasTouch:true}),s=await newPage(sctx)
 await s.goto(base,{waitUntil:'domcontentloaded'})
 await s.getByRole('link',{name:'Create Your Crawler'}).click();await s.waitForURL('**/join');await s.waitForLoadState('networkidle')
 ok('4. student opens Dungeon 404 on an iPad-sized browser and taps Create Your Crawler')
 // The new (locked) class refuses.
 const fill=async(p,c,pn=pin,conf=pin)=>{await p.getByLabel('First name').fill(first);await p.getByLabel('Last initial').fill(initial);await p.getByLabel('Class code').fill(c);await p.getByLabel('Choose a six-digit PIN').fill(pn);await p.getByLabel('Type the PIN again').fill(conf)}
 await fill(s,newCode);await s.getByRole('button',{name:'Create My Crawler'}).click()
 await s.getByRole('alert').filter({hasText:'Registration is not open'}).waitFor({timeout:30000})
 ok('locked class refuses a registration attempt')
 await fill(s,code,pin,'482914');await s.getByRole('button',{name:'Create My Crawler'}).click()
 await s.getByRole('alert').filter({hasText:'do not match'}).waitFor({timeout:30000})
 if(await s.getByLabel('First name').inputValue()!==first||await s.getByLabel('Class code').inputValue()!==code)throw Error('A refused attempt erased what the student typed')
 await fill(s,code,'123456','123456');await s.getByRole('button',{name:'Create My Crawler'}).click()
 await s.getByRole('alert').filter({hasText:'simple pattern'}).waitFor({timeout:30000})
 ok('mismatched and simple PINs are refused')
 await s.screenshot({path:`${out}/student-register-form.png`,fullPage:true})
 await fill(s,code);await s.getByRole('button',{name:'Create My Crawler'}).click()
 await s.waitForURL('**/join/status');await s.getByRole('heading',{name:'Waiting for approval'}).waitFor()
 await s.screenshot({path:`${out}/student-waiting.png`,fullPage:true})
 // A pending student cannot sign in.
 const pctx=await browser.newContext({...opts(ipad),hasTouch:true}),p=await newPage(pctx)
 await p.goto(base,{waitUntil:'domcontentloaded'});await p.getByLabel('First name').fill(first);await p.getByLabel('Last initial').fill(initial);await p.getByLabel('PIN').fill(pin)
 await p.getByRole('button',{name:'Enter the Dungeon'}).click();await p.getByRole('alert').filter({hasText:'did not match'}).waitFor({timeout:30000})
 if(p.url().includes('/crawler'))throw Error('A pending student signed in')
 ok('5. student creates a profile; pending student cannot sign in')

 // 6. Teacher approves and seats.
 await t.reload({waitUntil:'domcontentloaded'})
 const row=card.locator('.enroll-list li').filter({hasText:`${first} ${initial}.`})
 await row.waitFor({timeout:30000})
 if(/[0-9]{6}/.test(await row.innerText()))throw Error('Teacher view must not show a PIN')
 await row.getByLabel(`Seat for ${first} ${initial}.`).selectOption({index:1})
 await t.screenshot({path:`${out}/teacher-pending.png`,fullPage:true})
 await row.getByRole('button',{name:'Approve'}).click()
 await t.getByRole('status').filter({hasText:'approved'}).waitFor({timeout:30000})
 ok('6. teacher approves the student and assigns a seat (no PIN shown)')

 // 7–8. Student is approved, signs in, creates a character (resumable), reaches the dashboard.
 await s.getByRole('heading',{name:'You are in, crawler!'}).waitFor({timeout:30000})
 await s.screenshot({path:`${out}/student-approved.png`,fullPage:true})
 await s.getByRole('button',{name:'Go to sign in'}).click();await s.waitForURL(base+'/')
 const signIn=async(pg)=>{await pg.getByLabel('First name').fill(first);await pg.getByLabel('Last initial').fill(initial);await pg.getByLabel('PIN').fill(pin);await pg.getByRole('button',{name:'Enter the Dungeon'}).click()}
 await signIn(s);await s.waitForURL('**/crawler/welcome',{timeout:30000})
 await s.getByRole('heading',{name:'Welcome'}).waitFor();await s.waitForTimeout(1500)
 if(await s.getByText('CRAWLER ORIENTATION').count())throw Error('H.A.L.L. orientation broadcast covers the character creator')
await s.screenshot({path:`${out}/character-1-welcome.png`,fullPage:true})
 await s.getByRole('button',{name:'Next'}).click();await s.getByRole('heading',{name:'Crawler name'}).waitFor()
 await s.locator('.cc-tags .btn').first().click();await s.getByRole('status').filter({hasText:'Your crawler name is now'}).waitFor()
 await s.screenshot({path:`${out}/character-2-name.png`,fullPage:true})
 // Interrupt: reload resumes at the race step, not the beginning.
 await s.reload({waitUntil:'domcontentloaded'});await s.getByRole('heading',{name:'Race'}).waitFor({timeout:30000})
 ok('character creation resumes after interruption')
 await s.screenshot({path:`${out}/character-3-race.png`,fullPage:true})
 await s.getByRole('button',{name:'Next'}).click();await s.getByRole('heading',{name:'Your look'}).waitFor()
 await s.getByRole('radio').first().click();await s.getByRole('radio',{checked:true}).waitFor({timeout:30000})
 await s.screenshot({path:`${out}/character-4-look.png`,fullPage:true})
 await s.getByRole('button',{name:'Next'}).click();await s.getByRole('heading',{name:'Confirm'}).waitFor()
 await s.screenshot({path:`${out}/character-5-confirm.png`,fullPage:true})
 await s.getByRole('button',{name:'Confirm my crawler'}).click();await s.getByRole('heading',{name:'How it works'}).waitFor()
 await s.getByRole('button',{name:'Enter the dungeon'}).click();await s.waitForURL(/\/crawler(\?|$)/,{timeout:30000})
 await s.locator('.cx-xp-meta').filter({hasText:'total XP'}).waitFor({timeout:30000})
 if(await s.getByRole('region',{name:'Daily Bell Work'}).count())throw Error('A late joiner must not get Bell Work before the teacher reviews the roster')
 await s.screenshot({path:`${out}/student-dashboard.png`,fullPage:true})
 ok('7. student creates a character (H.A.L.L. waits, entries kept after errors); 8. student reaches the dashboard')
 // Visiting /crawler again does not send them back to character creation.
 await s.goto(base+'/crawler',{waitUntil:'domcontentloaded'});if(s.url().includes('welcome'))throw Error('Character creation repeated')

 // 9–10. Teacher locks all; another attempt is refused.
 await t.getByRole('button',{name:'Lock all classes now'}).click();await t.getByRole('status').filter({hasText:'locked in every class'}).waitFor({timeout:30000})
 ok('9. teacher locks registration (all classes)')
 const rctx=await browser.newContext({...opts(ipad),hasTouch:true}),r=await newPage(rctx)
 await r.goto(base+'/join?code='+code,{waitUntil:'networkidle'})
 await r.getByLabel('First name').fill('Rowena');await r.getByLabel('Last initial').fill('Y');await r.getByLabel('Choose a six-digit PIN').fill('730518');await r.getByLabel('Type the PIN again').fill('730518')
 await r.getByRole('button',{name:'Create My Crawler'}).click();await r.getByRole('alert').filter({hasText:'Registration is not open'}).waitFor({timeout:30000})
 ok('10. another registration attempt is rejected')

 // 11. The existing student still signs in (fresh device).
 await p.goto(base,{waitUntil:'domcontentloaded'});await signIn(p);await p.waitForURL(/\/crawler(\?|$)/,{timeout:30000})
 ok('11. existing student can still sign in while registration is locked')
 const xpBefore=Number((await p.locator('.cx-xp-meta').filter({hasText:'total XP'}).innerText()).match(/(\d+) total XP/)[1])

 // 12–13. Teacher adds the late joiner to today's Bell Work; student submits; teacher sees the response.
 await t.goto(base+'/teacher/bell-work?c='+encodeURIComponent(cls.id),{waitUntil:'domcontentloaded'})
 await t.getByRole('heading',{name:'Roster changes since preparation'}).waitFor({timeout:30000})
 await t.getByLabel(`Decision for ${first} ${initial}.`).selectOption('required')
 await t.getByRole('button',{name:'Apply reviewed changes'}).click();await t.getByRole('status').filter({hasText:'1 added'}).waitFor({timeout:30000})
 const answer=`Fictional answer from ${first}`
 await p.reload({waitUntil:'domcontentloaded'})
 const bell=p.getByRole('region',{name:'Daily Bell Work'})
 await bell.getByLabel('Your response',{exact:true}).waitFor({timeout:30000})
 await bell.locator('textarea:not([readonly])').fill(answer)
 await bell.getByRole('button',{name:/Submit Bell Work/}).click();await bell.getByRole('status').filter({hasText:/Response saved/}).waitFor({timeout:30000})
 await p.screenshot({path:`${out}/student-bell-work.png`,fullPage:true})
 ok('12. student submits Bell Work')
 await t.reload({waitUntil:'networkidle'})
 const bseat=t.locator('.seatgrid .seat').filter({hasText:`${first} ${initial}.`}).first();await bseat.waitFor({timeout:30000})
 if(!/✓/.test(await bseat.innerText()))throw Error('Teacher seat view does not show the submission')
 await bseat.click();const evidence=t.getByRole('dialog');await evidence.getByText(`Current: ${answer}`).waitFor({timeout:30000})
 await t.screenshot({path:`${out}/teacher-bell-response.png`,fullPage:true});await evidence.getByRole('button',{name:/Close/}).first().click()
 ok('13. teacher receives the response')

 // 14. Teacher awards XP from the seat (Teach Live).
 await t.goto(base+'/teacher/teach-live?c='+encodeURIComponent(cls.id),{waitUntil:'domcontentloaded'});await t.getByRole('heading',{name:'Teach Live'}).waitFor()
 const reason=t.locator('.oasis-control-panel').getByLabel('Reason');if(await reason.count())await reason.selectOption({index:1})
 const seat=t.locator('.oasis-seat.occupied').filter({hasText:first}).first();await seat.waitFor({timeout:30000});await seat.click()
 const tools=t.getByRole('dialog',{name:'Private student tools'});await tools.waitFor({timeout:30000})
 await tools.getByRole('button',{name:/Award 1 XP/}).click();await tools.getByText(/→/).waitFor({timeout:30000})
 await t.screenshot({path:`${out}/teacher-award.png`,fullPage:true})
 ok('14. teacher awards XP')
 // 15. Progression updates for the student.
 await p.reload({waitUntil:'domcontentloaded'})
 const xpAfter=Number((await p.locator('.cx-xp-meta').filter({hasText:'total XP'}).innerText()).match(/(\d+) total XP/)[1])
 if(!(xpAfter>xpBefore))throw Error(`XP did not increase (${xpBefore} → ${xpAfter})`)
 ok(`15. student progression updates (${xpBefore} → ${xpAfter} XP)`)
 // Session isolation: the student session cannot open teacher pages.
 await p.goto(base+'/teacher/enrollment',{waitUntil:'domcontentloaded'});if(p.url().includes('/teacher'))throw Error('Student reached a teacher page')
 ok('student session cannot reach the teacher workspace')
 if(pageErrors.length)throw Error('Page errors: '+pageErrors.join(' | '))
 writeFileSync(`${out}/result.json`,JSON.stringify({engine,viewport,steps,passed:true,navigationAborts},null,1))
 console.log(`PASS ${engine} ${viewport}: ${steps.length} checks`)
}catch(e){
 writeFileSync(`${out}/result.json`,JSON.stringify({engine,viewport,steps,passed:false,error:String(e),pageErrors},null,1))
 console.error('FAIL',e);process.exitCode=1
}finally{await browser.close()}
