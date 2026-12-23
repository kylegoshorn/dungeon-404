/**
 * Gemini review L-1 regression (fictional local data only, no hosted database):
 * landscape iPad Bell Work submission while H.A.L.L. is on screen.
 *   1. H.A.L.L. is visible after sign-in (crawler orientation).
 *   2. The student quick navigation is never half-hidden under the sticky header, at the top or after scrolling.
 *   3. Focusing the response hides H.A.L.L.; after the textarea loses focus with an unsent answer, nothing covers
 *      Submit Bell Work (the button is the topmost element at its centre and no visible toast intersects it).
 *   4. Submitting saves the answer and H.A.L.L. resumes afterwards (announcements wait; none are lost).
 * Run through the local HTTPS proxy (scripts/qa/local-https-proxy.mjs) so WebKit keeps the Secure session cookie.
 */
import {mkdirSync,writeFileSync} from 'node:fs'
import {chromium,webkit} from 'playwright'
const base='https://localhost:3443', out='qa-artifacts/bell-hall-landscape'
const engine=process.env.QA_ENGINE, viewport=process.env.QA_VIEWPORT??'landscape'
if(!['chromium','webkit'].includes(engine))throw Error('QA_ENGINE must be chromium or webkit')
if(!['landscape','portrait'].includes(viewport))throw Error('QA_VIEWPORT must be landscape or portrait')
const [width,height]=viewport==='landscape'?[1024,768]:[768,1024]
mkdirSync(out,{recursive:true})
const run={engine,width,height,assertions:[],errors:[],pageErrors:[]}
const browser=await (engine==='webkit'?webkit:chromium).launch({headless:true})
let failed=false
try{
 const context=await browser.newContext({viewport:{width,height},hasTouch:true,reducedMotion:'reduce',ignoreHTTPSErrors:true})
 const page=await context.newPage()
 page.on('pageerror',e=>run.pageErrors.push(String(e)))
 await page.goto(base,{waitUntil:'domcontentloaded'})
 const picker=page.locator('details.ld-all')
 await picker.locator('summary').click()
 await picker.getByLabel('Demonstration crawler').selectOption({index:2})
 await picker.getByRole('button',{name:'Enter',exact:true}).click()
 await page.waitForURL(/\/crawler(?:\?|$)/,{timeout:30000})
 const panel=page.getByRole('region',{name:'Daily Bell Work'});await panel.waitFor({timeout:30000})
 if(!/Not submitted yet|late answers still accepted/.test(await panel.innerText()))throw Error('Fictional Bell Work is not open')
 const toast=page.locator('.toasts .toast:visible')
 await toast.first().waitFor({timeout:30000})
 run.assertions.push('H.A.L.L. visible after sign-in')

 // Navigation fully visible: every quick link is the topmost element at its own centre, at the top and after scrolling.
 const navVisible=async label=>{
  const hidden=await page.evaluate(()=>[...document.querySelectorAll('.student-primary a')].filter(a=>{const r=a.getBoundingClientRect();if(r.height<44||r.top<0||r.bottom>innerHeight)return true;const hit=document.elementFromPoint(r.left+r.width/2,r.top+Math.min(6,r.height/2));return !(hit&&(hit===a||a.contains(hit)))}).map(a=>a.textContent.trim()))
  if(hidden.length)throw Error(`Student navigation clipped (${label}): ${hidden.join(', ')}`)
 }
 await navVisible('top of page')
 await page.evaluate(()=>scrollBy(0,140));await page.waitForTimeout(150)
 await navVisible('after scrolling')
 run.assertions.push('student quick navigation fully visible at the top and after scrolling (not under the header)')

 const answer=panel.locator('textarea:not([readonly])')
 await answer.scrollIntoViewIfNeeded()
 await answer.focus();await page.waitForTimeout(200)
 if(await toast.count())throw Error('H.A.L.L. stayed visible while the response was focused')
 run.assertions.push('H.A.L.L. hidden while the response is focused')
 const text=`Fictional landscape answer ${engine}`
 await answer.fill(text)
 // The student taps outside the box to close the keyboard: the textarea loses focus with an unsent answer.
 await panel.locator('.student-bell-question').tap()
 let blurMethod='tap outside the response'
 if(await answer.evaluate(el=>document.activeElement===el)){await answer.evaluate(el=>el.blur());blurMethod='programmatic blur (tap did not move focus in this engine)'}
 await page.waitForTimeout(1500)
 const submit=panel.getByRole('button',{name:'Submit Bell Work'})
 await submit.scrollIntoViewIfNeeded()
 await page.waitForTimeout(300)
 const cover=await submit.evaluate(btn=>{
  const r=btn.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
  const overlapping=[...document.querySelectorAll('.toasts .toast')].filter(t=>{const s=getComputedStyle(t),q=t.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&q.width>0&&q.height>0&&q.left<r.right&&q.right>r.left&&q.top<r.bottom&&q.bottom>r.top}).length
  return {topmost:!!hit&&(hit===btn||btn.contains(hit)),overlapping}
 })
 if(!cover.topmost||cover.overlapping)throw Error(`Submit Bell Work is covered after the response lost focus: ${JSON.stringify(cover)}`)
 await page.screenshot({path:`${out}/${engine}-${width}x${height}-unsent-blurred.png`})
 run.assertions.push(`after ${blurMethod}, nothing covers Submit Bell Work`)
 await navVisible('with Submit Bell Work in view')

 await submit.tap()
 await panel.getByRole('status').filter({hasText:/Response saved/}).waitFor({timeout:30000})
 const saved=await (await context.request.get(`${base}/api/bell-work`)).json()
 if(saved.session.response!==text)throw Error('The fictional response was not saved')
 run.assertions.push('Bell Work submitted and saved')
 await toast.first().waitFor({timeout:30000})
 run.assertions.push('H.A.L.L. resumes after submission (waiting announcements are not lost)')
 await page.screenshot({path:`${out}/${engine}-${width}x${height}-submitted.png`})
 if(run.pageErrors.length)throw Error(`Uncaught browser errors: ${run.pageErrors.join('; ')}`)
 await context.close()
}catch(e){failed=true;run.errors.push(String(e))}
finally{await browser.close()}
writeFileSync(`${out}/${engine}-${viewport}-results.json`,JSON.stringify(run,null,1))
console.log(JSON.stringify(run,null,1))
if(failed)process.exit(1)
