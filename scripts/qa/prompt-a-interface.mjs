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
 const checkpoint=page.getByRole('heading',{name:'Live Checkpoint',exact:true});await checkpoint.waitFor({timeout:30000})
 if(await checkpoint.count()!==1)throw Error('Live Checkpoint must appear exactly once')
 const order=await page.evaluate(()=>{const b=document.querySelector('[aria-label="Daily Bell Work"]'),c=document.querySelector('#lc-h'),stage=document.querySelector('.cx-stage');return !!(b&&c&&stage&&(b.compareDocumentPosition(c)&Node.DOCUMENT_POSITION_FOLLOWING)&&(c.compareDocumentPosition(stage)&Node.DOCUMENT_POSITION_FOLLOWING))})
 if(!order)throw Error('Bell Work, Live Checkpoint and character are out of order')
 const bellInput=bell.getByRole('textbox',{name:'Your response',exact:true})
 await bellInput.fill('Fictional keyboard focus check');await bellInput.focus();await bellInput.press('Tab')
 if(!(await page.evaluate(()=>document.activeElement?.textContent?.includes('Submit Bell Work'))))throw Error('Bell Work response did not tab to submit')
 await page.keyboard.press('Tab')
 if(!(await page.evaluate(()=>!!document.activeElement?.closest('section[aria-labelledby="lc-h"]'))))throw Error('Keyboard focus did not move from Bell Work to Live Checkpoint')
 results.push('keyboard focus moves from Bell Work response to submit, then to Live Checkpoint')
 const motion=await page.evaluate(()=>({requested:matchMedia('(prefers-reduced-motion: reduce)').matches,animation:getComputedStyle(document.querySelector('.cx-pedestal i')).animationName}))
 if(!motion.requested||motion.animation!=='none')throw Error(`Reduced-motion animation did not stop: ${JSON.stringify(motion)}`)
 await checkpoint.scrollIntoViewIfNeeded();await page.screenshot({path:`${out}/${engine}-${view}-live-checkpoint.png`})
 results.push('actual Live Checkpoint appears once between Bell Work and character; reduced-motion pedestal animation stopped')
 await page.getByRole('button',{name:/^(exit|sign out)$/i}).first().click();await page.waitForURL(/\/$/)
 await login(fixtures.musicUser);await page.goto(`${base}/crawler/broadcast`,{waitUntil:'domcontentloaded'})
 const note=page.getByRole('textbox',{name:/Optional note for your teacher/});await note.waitFor({timeout:30000})
 const toast=page.locator('.toasts:visible');await toast.first().waitFor({timeout:30000})
 await note.focus();await page.waitForTimeout(150);if(await toast.count())throw Error('H.A.L.L. visible while writing music review')
 await note.fill('A fictional music review.')
 await note.press('Tab');if(!(await page.evaluate(()=>document.activeElement?.textContent?.includes('Submit verdict'))))throw Error('Focus did not move from review to submit')
 await page.locator('body').click({position:{x:5,y:5}});await toast.first().waitFor({timeout:30000})
 await note.focus();await page.waitForTimeout(100);await page.screenshot({path:`${out}/${engine}-${view}-music-review.png`})
 results.push('music review has an accessible name; focus holds H.A.L.L., tab reaches submit, blur resumes it')
 await page.locator('label').filter({hasText:'3 ★'}).click()
 page.once('dialog',d=>d.dismiss())
 await page.getByRole('button',{name:'Submit verdict'}).click()
 await toast.first().waitFor({timeout:30000})
 results.push('cancelling review releases the H.A.L.L. hold')
 await note.focus()
 let release,started
 const blocked=new Promise(r=>{release=r}),seen=new Promise(r=>{started=r})
 const block=async route=>{if(route.request().method()==='POST'){started();await blocked;await route.continue()}else await route.continue()}
 await page.route('**/crawler/broadcast',block)
 page.once('dialog',d=>d.accept())
 const click=page.getByRole('button',{name:'Submit verdict'}).click({noWaitAfter:true})
 await Promise.race([seen,new Promise((_,reject)=>setTimeout(()=>reject(Error('Review request did not start')),30000))])
 if(await page.locator('form[aria-busy="true"]').count()===0||await toast.count())throw Error('H.A.L.L. was not held during review submission')
 release();await click;await page.unroute('**/crawler/broadcast',block)
 await page.getByText('Your verdict:',{exact:false}).waitFor({timeout:30000})
 await toast.first().waitFor({timeout:30000})
 results.push('H.A.L.L. hidden during actual pending music submission and resumes after completion')
 writeFileSync(`${out}/interface-report.json`,JSON.stringify({engine,view,results,pending:['physical iPad Safari and VoiceOver']},null,2))
 console.log(JSON.stringify(results))
}catch(e){writeFileSync(`${out}/interface-report.json`,JSON.stringify({engine,view,results,error:String(e)},null,2));throw e}finally{await browser.close()}
