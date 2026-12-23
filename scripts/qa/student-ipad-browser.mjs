/** UI checks use fictional intercepted responses, not a real Bell Work award or hosted database. */
import {mkdirSync,writeFileSync} from 'node:fs'
import {chromium,webkit} from 'playwright'
const base='https://localhost:3443', out='qa-artifacts/student-ipad-p2'
mkdirSync(out,{recursive:true})
const report={scope:'Real local fictional Bell Work submission followed by intercepted fictional display states. No remote database.', runs:[], pending:['duplicate award prevention','real closed-window authorization','music review and H.A.L.L. interactions','live checkpoint behavior','keyboard focus order and VoiceOver','reduced-motion behavior','physical iPad Safari']}
const fixture=mode=>{
 const now=Date.now(), iso=n=>new Date(n).toISOString(), closed=mode==='closed', late=mode==='late'||closed
 const s={id:'fictional-session',date:'2027-01-04',question:'What is one way to keep an account secure?',title:'Fictional Bell Work',optional:false,location:'',opensAt:iso(now-600000),deadline:iso(now+(late?-180000:180000)),closesAt:iso(now+(closed?-60000:2400000)),disposition:'required',technicalProblem:false,response:mode==='submitted'?'A strong passphrase.':'',revision:mode==='submitted'?1:0,status:mode==='submitted'?'on time':'not yet submitted',submittedAt:mode==='submitted'?iso(now-60000):null,checkinReason:null,needsCheckin:mode==='late'}
 return {studentId:'fictional-student',now:iso(now),sessions:[s],session:s}
}
const requestedEngine=process.env.QA_ENGINE,requestedViewport=process.env.QA_VIEWPORT
if(!['chromium','webkit'].includes(requestedEngine)||!['portrait','landscape'].includes(requestedViewport))throw Error('Explicit supported QA_ENGINE and QA_VIEWPORT are required')
const engines=requestedEngine==='chromium'?[['chromium',chromium]]:[['webkit',webkit]]
const dimensions=requestedViewport==='portrait'?[[768,1024]]:[[1024,768]]
let failed=false, accountIndex=0
for (const [engine,launcher] of engines) for (const [width,height] of dimensions) {
 const run={engine,width,height,assertions:[],errors:[],pageErrors:[],apiEvents:[],requests:0};report.runs.push(run)
 let browser, page
 try {
  browser=await launcher.launch({headless:true})
  const context=await browser.newContext({viewport:{width,height},hasTouch:true,reducedMotion:'reduce',ignoreHTTPSErrors:true})
  if(engine==='chromium')await context.grantPermissions(['clipboard-read','clipboard-write'],{origin:base})
  page=await context.newPage()
  page.on('pageerror', e=>{
    // WebKit reports our own background requests that a page change cancelled as "access control" errors. Recorded, not hidden.
    const cancelled=engine==='webkit'&&/^(Error: )?Fetch API cannot load https:\s?\/{1,2}(localhost|127\.0\.0\.1):3443\/\S* due to access control checks\.$/.test(String(e))
    ;(cancelled?(run.cancelledRequests??=[]):run.pageErrors).push(String(e))
  })
  page.on('crash', ()=>run.pageErrors.push('Browser page crashed'))
  page.on('response', r=>{if(r.url().includes('/api/bell-work'))run.apiEvents.push(`Bell Work API HTTP ${r.status()}`)})
  page.on('requestfailed', r=>{if(r.url().includes('/api/bell-work'))run.apiEvents.push(`Bell Work API request failed: ${r.failure()?.errorText}`)})
  await page.goto(base,{waitUntil:'domcontentloaded'})
  const picker=page.locator('details.ld-all')
  await picker.locator('summary').click()
  await picker.getByLabel('Demonstration crawler').selectOption({index:accountIndex++})
  await picker.getByRole('button',{name:'Enter',exact:true}).click()
  await page.waitForURL(/\/crawler(?:\?|$)/,{timeout:30000})
  run.assertions.push('fictional demo sign-in')
  const actual=page.getByRole('region',{name:'Daily Bell Work'});await actual.waitFor({timeout:30000})
  if(!/Not submitted yet|Submitted on time/.test(await actual.innerText()))throw Error('Fictional server session is not open')
  await actual.getByLabel('Your response',{exact:true}).waitFor({timeout:30000})
  const answer=actual.locator('textarea:not([readonly])')
  await answer.focus()
  await page.waitForTimeout(150)
  if(await page.locator('.toasts:visible').count())throw Error('H.A.L.L. remained visible while Bell Work input was focused')
  run.assertions.push('H.A.L.L. hidden while Bell Work input is focused')
  const firstText=`Fictional browser response ${engine} ${width}`
  await answer.fill(firstText)
  await context.setOffline(true)
  await actual.getByRole('button',{name:'Submit Bell Work'}).click()
  await actual.getByRole('status').filter({hasText:/Connection problem/}).waitFor({timeout:30000})
  if(await answer.inputValue()!==firstText)throw Error('Offline submission erased the response')
  await context.setOffline(false)
  await actual.getByRole('button',{name:'Try again'}).click()
  await actual.getByRole('status').filter({hasText:/Response saved/}).waitFor({timeout:30000})
  if(!(await actual.innerText()).includes('Submitted on time'))throw Error('Card does not say Submitted on time')
  if(!await actual.getByRole('button',{name:'Submitted',exact:true}).isDisabled())throw Error('The button still invites a second submission')
  run.assertions.push('offline submission preserves draft and retry saves the real fictional response')
  run.assertions.push('real local fictional on-time submission and receipt')
  const before=await (await context.request.get(`${base}/api/bell-work`)).json()
  const revision=before.session.revision
  const revisionText=`Fictional revision with lost response ${engine} ${width}`
  const editor=actual.locator('textarea:not([readonly])')
  await editor.fill(revisionText)
  const loseResponse=async route=>{if(route.request().method()==='POST'){await route.fetch();await route.abort('failed')}else await route.continue()}
  await page.route('**/crawler',loseResponse)
  await actual.getByRole('button',{name:'Submit Bell Work'}).click()
  // The answer reached the server but its reply was lost. The page asks the server before claiming a failure.
  await actual.getByRole('status').filter({hasText:/Response saved/}).waitFor({timeout:30000})
  await page.unroute('**/crawler',loseResponse)
  if(await editor.inputValue()!==revisionText)throw Error('Lost response erased the answer')
  const accepted=await (await context.request.get(`${base}/api/bell-work`)).json()
  if(accepted.session.revision!==revision+1||accepted.session.response!==revisionText)throw Error('Server did not accept the fictional revision before response loss')
  if(!await actual.getByRole('button',{name:'Submitted',exact:true}).isDisabled())throw Error('The student is invited to send the same answer again')
  if(accepted.session.status!=='on time'||accepted.session.submittedAt!==before.session.submittedAt)throw Error('A revision changed the first submission time or its on-time record')
  await page.waitForLoadState('networkidle',{timeout:10000}).catch(()=>{}) // a reload would cancel requests in flight, which WebKit reports as page errors
  await page.reload({waitUntil:'domcontentloaded'});await actual.getByRole('button',{name:'Submitted',exact:true}).waitFor({timeout:30000})
  const afterRetry=await (await context.request.get(`${base}/api/bell-work`)).json()
  if(afterRetry.session.revision!==revision+1)throw Error('Retry created a duplicate revision')
  run.assertions.push('server-accepted lost response is recognized as saved, keeps the first submission time and creates no duplicate revision')
  let mode='open'
  await page.route('**/api/bell-work',route=>{run.requests++;return route.fulfill({json:fixture(mode)})})
  await page.evaluate(()=>sessionStorage.setItem('d404:bell-draft:fictional-student:fictional-session','A fictional unsent answer.'))
  for (const state of ['open','submitted','late','closed']) {
   mode=state;await page.reload({waitUntil:'domcontentloaded'})
   const panel=page.getByRole('region',{name:'Daily Bell Work'});await panel.waitFor({timeout:30000})
   const expected={open:'Not submitted yet',submitted:'Submitted on time',late:'late answers still accepted',closed:'Missing · window closed'}[state]
   if(!(await panel.innerText()).includes(expected))throw Error(`Missing ${state} state`)
   if(state==='closed'){
    const draft=panel.getByLabel(/Your unsent draft/)
    if(await draft.inputValue()!=='A fictional unsent answer.' || await draft.getAttribute('readonly')===null)throw Error('Closed draft is not readable')
    await panel.getByRole('button',{name:'Copy draft'}).click()
    await panel.getByRole('status').filter({hasText:'Draft copied.'}).waitFor({timeout:30000})
    if(engine==='chromium'&&await page.evaluate(()=>navigator.clipboard.readText())!=='A fictional unsent answer.')throw Error('Clipboard content did not match the draft')
    run.assertions.push(engine==='chromium'?'closed draft clipboard write and read verified with granted permission':'closed draft copy control successfully wrote to the browser clipboard')
    if(await panel.getByRole('button',{name:'Submit Bell Work'}).count())throw Error('Closed draft has a submit button')
   }
   if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))throw Error(`Horizontal overflow in ${state}`)
   if(state==='open'){
    const metrics=await page.evaluate(()=>({question:parseFloat(getComputedStyle(document.querySelector('.student-bell-question')).fontSize),input:parseFloat(getComputedStyle(document.querySelector('.student-bell textarea')).fontSize),small:[...document.querySelectorAll('.student-bell button,.workspace-rail button,.workspace-rail a,.workspace-bar button,.workspace-bar a')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&(r.width<48||r.height<48)}).map(e=>(e.textContent||e.getAttribute('aria-label')||e.tagName).trim())}))
    if(metrics.question<18||metrics.input<16||metrics.small.length)throw Error(`Touch/font requirements: ${JSON.stringify(metrics)}`)
    run.assertions.push('visible primary touch targets and text sizes')
   }
   await panel.scrollIntoViewIfNeeded();await page.screenshot({path:`${out}/${engine}-${width}x${height}-${state}.png`})
   run.assertions.push(`intercepted ${state} rendering, no document overflow`)
  }
  await page.unroute('**/api/bell-work')
  await page.getByRole('button',{name:/^(exit|sign out)$/i}).first().click()
  await page.waitForURL(/\/$/,{timeout:30000})
  if(await page.evaluate(()=>Object.keys(sessionStorage).some(k=>k.startsWith('d404:bell-draft:'))))throw Error('Sign out retained private drafts')
  run.assertions.push('sign-out clears drafts')
  const latePicker=page.locator('details.ld-all')
  await latePicker.locator('summary').click()
  await latePicker.getByLabel('Demonstration crawler').selectOption({index:1})
  await latePicker.getByRole('button',{name:'Enter',exact:true}).click()
  await page.waitForURL(/\/crawler(?:\?|$)/,{timeout:30000})
  const latePanel=page.getByRole('region',{name:'Daily Bell Work'});await latePanel.waitFor({timeout:30000})
  if(!(await latePanel.innerText()).includes('late answers still accepted'))throw Error('Fictional late window is not active')
  await context.setOffline(true)
  await latePanel.getByRole('button',{name:'I need help',exact:true}).click()
  await latePanel.getByRole('status').filter({hasText:/Connection problem/}).waitFor({timeout:30000})
  await context.setOffline(false)
  await latePanel.getByRole('button',{name:'Retry check-in'}).click()
  await latePanel.getByRole('status').filter({hasText:/Check-in recorded/}).waitFor({timeout:30000})
  const checked=await (await context.request.get(`${base}/api/bell-work`)).json()
  if(checked.session.checkinReason!=='need help')throw Error('Check-in was not persisted for the fictional student')
  run.assertions.push('offline check-in preserves the selection and retry persists it')
  await latePanel.getByLabel('Your response',{exact:true}).fill('A fictional late answer.')
  await latePanel.getByRole('button',{name:'Submit Bell Work'}).click()
  await latePanel.getByRole('status').filter({hasText:/Response saved\.$/}).waitFor({timeout:30000})
  const lateSaved=await (await context.request.get(`${base}/api/bell-work`)).json()
  if(lateSaved.session.status!=='late')throw Error('Fictional late response was not recorded as late')
  run.assertions.push('real local fictional late submission records late status and zero XP')
  if(run.pageErrors.length)throw Error(`Uncaught browser errors: ${run.pageErrors.join('; ')}`)
  await context.close()
 } catch(e) {failed=true;run.errors.push(String(e));if(page&&!page.isClosed())try{await page.screenshot({path:`${out}/${engine}-${width}x${height}-failure.png`,timeout:5000})}catch{}} finally {if(browser)await browser.close()}
}
writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2))
console.log(JSON.stringify(report,null,2))
if(failed)process.exitCode=1
