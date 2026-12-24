/** Additional isolated browser checks. Fixture records are generated locally, never hosted. */
import {readFileSync,writeFileSync} from 'node:fs'
import {chromium,webkit} from 'playwright'
const base='https://localhost:3443',out='qa-artifacts/student-ipad-p2'
const fixtures=JSON.parse(readFileSync(`${out}/interface-fixtures.json`,'utf8'))
const engine=process.env.QA_ENGINE,view=process.env.QA_VIEWPORT
if(!['chromium','webkit'].includes(engine)||!['portrait','landscape'].includes(view))throw Error('Explicit engine and viewport required')
const browser=await (engine==='chromium'?chromium:webkit).launch({headless:true})
const context=await browser.newContext({viewport:view==='portrait'?{width:768,height:1024}:{width:1024,height:768},hasTouch:true,reducedMotion:'reduce',ignoreHTTPSErrors:true})
const page=await context.newPage(),results=[]
async function login(id){await page.goto(base,{waitUntil:'domcontentloaded'});const picker=page.locator('details.ld-all');await picker.locator('summary').click();await picker.getByLabel('Demonstration crawler').selectOption(id);await picker.getByRole('button',{name:'Enter',exact:true}).click();await page.waitForURL(/\/crawler(?:\?|$)/)}
try{
 await login(fixtures.checkpointUser)
 const bell=page.getByRole('region',{name:'Daily Bell Work'});await bell.waitFor({timeout:30000})
 // The Live Checkpoint opens by itself over the page, exactly once, and keeps the keyboard inside until it is answered.
 const overlay=page.locator('dialog.cko[open], dialog[open]');await overlay.waitFor({timeout:30000})
 if(await overlay.count()!==1)throw Error('Live Checkpoint must appear exactly once')
 await overlay.getByRole('heading',{name:/Fictional checkpoint/}).waitFor()
 for(let i=0;i<6;i++){await page.keyboard.press('Tab');if(await page.evaluate(()=>{const a=document.activeElement;return a&&a!==document.body&&!a.closest('dialog[open]')}))throw Error('Keyboard focus left the open checkpoint')}
 await page.screenshot({path:`${out}/${engine}-${view}-live-checkpoint.png`})
 await overlay.getByRole('button',{name:/True/}).click()
 await overlay.getByRole('button',{name:'Return to my page'}).click({timeout:30000}).catch(async e=>{if(await overlay.count())throw e});await overlay.waitFor({state:'hidden'})
 results.push('Live Checkpoint opens by itself once, keeps keyboard focus, accepts an answer and returns to the page')
 const bellInput=bell.getByRole('textbox',{name:'Your response',exact:true})
 await bellInput.fill('Fictional keyboard focus check');await bellInput.focus();await bellInput.press('Tab')
 if(!(await page.evaluate(()=>document.activeElement?.textContent?.includes('Submit Bell Work'))))throw Error('Bell Work response did not tab to submit')
 results.push('keyboard focus moves from Bell Work response to submit')
 await page.goto(`${base}/crawler/identity`,{waitUntil:'domcontentloaded'});await page.locator('.cx-pedestal i').first().waitFor({state:'attached'})
 const motion=await page.evaluate(()=>({requested:matchMedia('(prefers-reduced-motion: reduce)').matches,animation:getComputedStyle(document.querySelector('.cx-pedestal i')).animationName}))
 if(!motion.requested||motion.animation!=='none')throw Error(`Reduced-motion animation did not stop: ${JSON.stringify(motion)}`)
 results.push('reduced-motion pedestal animation stopped on the Crawler page')
 await page.getByRole('button',{name:/^(exit|sign out)$/i}).first().click();await page.waitForURL(/\/$/)
 await login(fixtures.musicUser);await page.goto(`${base}/crawler/broadcast`,{waitUntil:'domcontentloaded'})
 const note=page.getByRole('textbox',{name:/Optional note for your teacher/});await note.waitFor({timeout:30000})
 const toast=page.locator('.toasts:visible');await toast.first().waitFor({timeout:30000})
 await note.focus();await page.waitForTimeout(150);if(await toast.count())throw Error('H.A.L.L. visible while writing music review')
 await note.fill('A fictional music review.')
 await note.press('Tab');if(!(await page.evaluate(()=>document.activeElement?.textContent?.includes('Submit Rating'))))throw Error('Focus did not move from review to submit')
 await page.locator('body').click({position:{x:5,y:5}});await toast.first().waitFor({timeout:30000})
 await note.focus();await page.waitForTimeout(100);await page.screenshot({path:`${out}/${engine}-${view}-music-review.png`})
 results.push('music review has an accessible name; focus holds H.A.L.L., tab reaches submit, blur resumes it')
 // No stars yet: a clear message, no request and no lasting H.A.L.L. hold.
 await page.getByRole('button',{name:'Submit Rating'}).click();await page.getByText('Pick 1 to 5 stars first.').waitFor()
 await page.locator('.sotw-stars label').nth(2).click()
 await page.locator('body').click({position:{x:5,y:5}});await toast.first().waitFor({timeout:30000})
 results.push('a rating without stars is refused with a message and leaving the form releases the H.A.L.L. hold')
 await note.focus()
 let release,started
 const blocked=new Promise(r=>{release=r}),seen=new Promise(r=>{started=r})
 const block=async route=>{if(route.request().method()==='POST'){started();await blocked;await route.continue()}else await route.continue()}
 await page.route('**/crawler/broadcast',block)
 const click=page.getByRole('button',{name:'Submit Rating'}).click({noWaitAfter:true})
 await Promise.race([seen,new Promise((_,reject)=>setTimeout(()=>reject(Error('Review request did not start')),30000))])
 if(await page.locator('form[aria-busy="true"]').count()===0||await toast.count())throw Error('H.A.L.L. was not held during review submission')
 release();await click;await page.unroute('**/crawler/broadcast',block)
 await page.getByText(/Saved: 3 out of 5 stars/).waitFor({timeout:30000})
 await toast.first().waitFor({timeout:30000})
 results.push('H.A.L.L. hidden during actual pending music submission and resumes after completion')
 writeFileSync(`${out}/interface-report.json`,JSON.stringify({engine,view,results,pending:['physical iPad Safari and VoiceOver']},null,2))
 console.log(JSON.stringify(results))
}catch(e){writeFileSync(`${out}/interface-report.json`,JSON.stringify({engine,view,results,error:String(e)},null,2));throw e}finally{await browser.close()}
