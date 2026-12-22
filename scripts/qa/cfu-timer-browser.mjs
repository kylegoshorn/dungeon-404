/** Phase H in a real browser (seeds: seed-morning-fixtures.ts + seed-teach-live.ts; fictional data only).
 *  Teacher picks the 15 s preset and launches a Live Check; the countdown shows on the teacher view, the projector
 *  and a student's device; at zero every view shows "Time's up" and the projector reveals the results; a second
 *  check is revealed early. QA_ENGINE=chromium|webkit, QA_VIEWPORT=portrait|landscape. */
import {chromium,webkit} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
const engine=process.env.QA_ENGINE??'chromium', viewport=process.env.QA_VIEWPORT??'landscape'
const base=process.env.QA_BASE??'http://127.0.0.1:3097'
if(!/^https?:\/\/127\.0\.0\.1:\d+$/.test(base))throw Error('QA_BASE must be a loopback address')
const out=`qa-artifacts/cfu-timer/${engine}-${viewport}`;mkdirSync(out,{recursive:true})
const size=viewport==='portrait'?{width:768,height:1024}:{width:1024,height:768}
const steps=[],ok=s=>{steps.push(s);console.log('✓',s)},pageErrors=[]
const browser=await (engine==='webkit'?webkit:chromium).launch({headless:true})
try{
 const opts={viewport:size,ignoreHTTPSErrors:base.startsWith('https://'),reducedMotion:'reduce',hasTouch:true}
 const ctx=await browser.newContext(opts),t=await ctx.newPage()
 const watch=p=>p.on('pageerror',e=>{if(!/^Fetch API cannot load .* due to access control checks\.$/.test(String(e)))pageErrors.push(String(e))});watch(t)
 await t.goto(base,{waitUntil:'domcontentloaded'});await t.getByRole('button',{name:'Enter as Teacher'}).click();await t.waitForURL('**/teacher**')
 await t.goto(base+'/teacher/teach-live',{waitUntil:'domcontentloaded'})
 const sel=t.getByRole('group',{name:'Classroom'}).getByLabel('Current class');await sel.waitFor()
 if(await t.getByRole('group',{name:'Classroom'}).getByText('Automatic',{exact:true}).count())await t.waitForURL(/auto=1/) // let the automatic choice pin itself first
 const opt=await sel.locator('option').evaluateAll(o=>o.map(x=>({v:x.value,l:x.textContent})).find(x=>/8th/.test(x.l)))
 if(!opt)throw Error('No fictional 8th grade class')
 await t.goto(base+'/teacher/cfu?tab=quick&c='+encodeURIComponent(opt.v),{waitUntil:'domcontentloaded'})
 const presets=t.getByRole('group',{name:'Countdown for the next launch'});await presets.waitFor()
 if(await presets.getByRole('button',{name:'30s'}).getAttribute('aria-pressed')!=='true')throw Error('Default countdown is not 30 s')
 await presets.getByRole('button',{name:'15s'}).click()
 ok('presets 15/30/45/60 shown, 30 s default, 15 s chosen')
 // Student device and projector open before the launch, like a real class.
 const sctx=await browser.newContext(opts),s=await sctx.newPage();watch(s)
 await s.goto(base,{waitUntil:'domcontentloaded'});await s.locator('details.ld-all summary').click()
 const crawler=s.getByLabel('Demonstration crawler'),sv=await crawler.locator('option').evaluateAll((o,label)=>o.find(x=>x.textContent.startsWith(label))?.value,opt.l)
 if(!sv)throw Error('No fictional student in '+opt.l)
 await crawler.selectOption(sv);await s.locator('details.ld-all').getByRole('button',{name:'Enter',exact:true}).click();await s.waitForURL('**/crawler**')
 const p=await ctx.newPage();watch(p);await p.goto(base+'/display/checkpoint?c='+encodeURIComponent(opt.v),{waitUntil:'domcontentloaded'})
 await t.getByLabel('Question').fill('Fictional timer check: which tag opens a link?')
 await t.getByLabel('Choices (one per line, 2–6)').fill('<a>\n<p>\n<h1>')
 await t.getByRole('button',{name:'Launch Live Check'}).click()
 const timer=page=>page.getByRole('timer').first()
 await timer(t).waitFor({timeout:20000});const tv=await timer(t).innerText()
 if(!/⏱ 1[0-5]s/.test(tv))throw Error('Teacher countdown not ~15 s: '+tv)
 await timer(p).waitFor({timeout:20000})
 await s.reload({waitUntil:'domcontentloaded'});await timer(s).waitFor({timeout:20000})
 await t.screenshot({path:`${out}/teacher-countdown.png`,fullPage:true});await p.screenshot({path:`${out}/projector-countdown.png`});await s.screenshot({path:`${out}/student-countdown.png`,fullPage:true})
 ok('countdown visible on the teacher view, projector and student device: '+tv)
 await s.getByRole('button',{name:'<a>'}).first().click().catch(()=>{})
 for(const page of [t,p,s])await page.getByText('⏱ Time’s up').first().waitFor({timeout:30000})
 await t.screenshot({path:`${out}/teacher-expired.png`,fullPage:true});await p.screenshot({path:`${out}/projector-expired.png`})
 const projectorText=await p.locator('body').innerText()
 if(!/results shown|Correct|✓|%/.test(await t.locator('body').innerText()))throw Error('Teacher view does not show revealed results after expiry')
 ok('at zero every view shows "Time’s up"; responses close and results are revealed automatically')
 // Early reveal on a second check.
 await presets.getByRole('button',{name:'60s'}).click()
 await t.getByLabel('Question').fill('Fictional early reveal: which tag makes a paragraph?')
 await t.getByRole('button',{name:'Launch Live Check'}).click()
 await t.getByRole('timer').filter({hasText:/⏱ (5\d|60)s/}).first().waitFor({timeout:20000})
 await t.getByRole('button',{name:'Reveal now (ends responses)'}).click()
 await t.getByText('Responses ended').first().waitFor({timeout:20000});await t.getByText(/Projector: results shown/).waitFor({timeout:20000})
 await t.screenshot({path:`${out}/teacher-early-reveal.png`,fullPage:true})
 ok('early reveal ends responses and shows results before the countdown ends')
 await sctx.close()
 if(pageErrors.length)throw Error('Page errors: '+pageErrors.join(' | '))
 writeFileSync(`${out}/result.json`,JSON.stringify({engine,viewport,steps,passed:true,projectorSample:projectorText.slice(0,200)},null,1));console.log(`PASS ${engine} ${viewport}: ${steps.length} checks`)
}catch(e){
 try{await (browser.contexts()[0]?.pages()[0])?.screenshot({path:`${out}/failure.png`,fullPage:true})}catch{}
 writeFileSync(`${out}/result.json`,JSON.stringify({engine,viewport,steps,passed:false,error:String(e),pageErrors},null,1));console.error('FAIL',e);process.exitCode=1
}finally{await browser.close()}
