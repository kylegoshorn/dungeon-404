/** Phase G in a real browser (seed: seed-morning-fixtures.ts; fictional data only). The local server is started
 *  with scripts/qa/clock-shift.mjs at FAKE_NOW=2027-01-05T14:20:00Z (Tuesday 09:20 ET, 8th Grade · Period 1 in
 *  session). Checks Teach Live and CFU: automatic selection, manual override, return to automatic, and that a
 *  pending seating action asks before switching. QA_ENGINE=chromium|webkit, QA_VIEWPORT=portrait|landscape. */
import {chromium,webkit} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
const engine=process.env.QA_ENGINE??'chromium', viewport=process.env.QA_VIEWPORT??'landscape'
const base=process.env.QA_BASE??'http://127.0.0.1:3097'
if(!/^https?:\/\/127\.0\.0\.1:\d+$/.test(base))throw Error('QA_BASE must be a loopback address')
const out=`qa-artifacts/class-selection/${engine}-${viewport}`;mkdirSync(out,{recursive:true})
const size=viewport==='portrait'?{width:768,height:1024}:{width:1024,height:768}
const steps=[],ok=s=>{steps.push(s);console.log('✓',s)},pageErrors=[]
const browser=await (engine==='webkit'?webkit:chromium).launch({headless:true})
try{
 const ctx=await browser.newContext({viewport:size,ignoreHTTPSErrors:base.startsWith('https://'),reducedMotion:'reduce',hasTouch:true})
 const t=await ctx.newPage();t.on('pageerror',e=>{if(!/^Fetch API cannot load .* due to access control checks\.$/.test(String(e)))pageErrors.push(String(e))})
 await t.goto(base,{waitUntil:'domcontentloaded'});await t.getByRole('button',{name:'Enter as Teacher'}).click();await t.waitForURL('**/teacher**')
 // Toolbar Teach Live link opens automatic selection (no class in the link).
 const link=await t.getByRole('navigation',{name:'Daily tools'}).getByRole('link',{name:/Teach Live/}).getAttribute('href')
 if(link!=='/teacher/teach-live')throw Error('Teach Live link carries a class: '+link)
 await t.goto(base+'/teacher/teach-live',{waitUntil:'domcontentloaded'})
 const sw=t.getByRole('group',{name:'Classroom'});await sw.waitFor()
 await sw.getByText('Automatic',{exact:true}).waitFor()
 await t.waitForURL(/auto=1/)
 const current=sw.getByLabel('Current class'),autoId=await current.inputValue(),autoLabel=await current.locator('option:checked').innerText()
 if(!/8th Grade · Period 1/.test(autoLabel))throw Error('Automatic class at 09:20 ET should be 8th P1, got '+autoLabel)
 await sw.getByText(/is in session \(9:15\s?AM–10:00\s?AM\)/).waitFor()
 if(await t.getByLabel('Active class period').count())throw Error('Top-right class indicator still on Teach Live')
 const box=await sw.boundingBox(),chart=await t.locator('.oasis-seating').boundingBox()
 if(!box||!chart||box.y>chart.y)throw Error('Class selector is not above the seating chart')
 await t.screenshot({path:`${out}/teach-live-automatic.png`,fullPage:true})
 ok('Teach Live: automatic selection picked the class in session (8th P1), selector above the chart, no top-right indicator')
 const other=await current.locator('option').evaluateAll((o,id)=>o.map(x=>x.value).find(v=>v!==id),autoId)
 await current.selectOption(other);await sw.getByText('Manual override',{exact:true}).waitFor()
 if(new URL(t.url()).searchParams.get('auto'))throw Error('Manual choice still marked automatic')
 await t.screenshot({path:`${out}/teach-live-manual.png`,fullPage:true})
 await sw.getByRole('button',{name:'Return to automatic'}).click();await sw.getByText('Automatic',{exact:true}).waitFor()
 if(await current.inputValue()!==autoId)throw Error('Return to automatic did not return to the class in session')
 ok('Teach Live: manual override is labelled; Return to automatic goes back to the scheduled class')
 // Pending seating action: an unsaved seat swap must ask before switching.
 await t.getByRole('button',{name:'Arrange seats'}).click();await t.getByRole('button',{name:'Done arranging'}).waitFor()
 const occupied=t.locator('.oasis-seat'),n=await occupied.count();await occupied.nth(0).click();await occupied.nth(n-1).click()
 await t.getByRole('button',{name:'Save chart'}).waitFor()
 let asked='';t.once('dialog',d=>{asked=d.message();d.dismiss()})
 const before=t.url();await current.selectOption(other);await t.waitForTimeout(800)
 if(!/unsaved action/.test(asked)||t.url()!==before)throw Error('Pending seating action did not block a silent switch')
 await t.getByRole('button',{name:'Cancel changes'}).click()
 ok('pending seating action asks before switching classes and stays when declined')
 await t.goto(base+'/teacher/cfu',{waitUntil:'domcontentloaded'})
 const scope=t.getByRole('region',{name:'Grade and class period'}).or(t.getByLabel('Grade and class period')).first()
 await scope.getByText('Automatic',{exact:true}).waitFor();await t.waitForURL(/auto=1/)
 if(new URL(t.url()).searchParams.get('c')!==autoId)throw Error('CFU automatic class differs from Teach Live')
 if(await scope.getByRole('button',{name:'8th Grade'}).getAttribute('aria-pressed')!=='true')throw Error('CFU automatic grade is not 8th')
 await t.screenshot({path:`${out}/cfu-automatic.png`,fullPage:true})
 await scope.getByLabel('Class period').selectOption({index:0}).catch(()=>{})
 await scope.getByRole('button',{name:'7th Grade'}).click();await scope.getByText('Manual override',{exact:true}).waitFor()
 await scope.getByRole('button',{name:'Return to automatic'}).click();await scope.getByText('Automatic',{exact:true}).waitFor()
 await t.waitForURL(u=>new URL(u).searchParams.get('c')===autoId&&new URL(u).searchParams.get('auto')==='1',{timeout:15000}).catch(()=>{})
 if(new URL(t.url()).searchParams.get('c')!==autoId)throw Error('CFU return to automatic failed: '+t.url())
 ok('CFU: automatic grade and class match the schedule; teacher can change grade (manual override) and return')
 if(pageErrors.length)throw Error('Page errors: '+pageErrors.join(' | '))
 writeFileSync(`${out}/result.json`,JSON.stringify({engine,viewport,steps,passed:true},null,1));console.log(`PASS ${engine} ${viewport}: ${steps.length} checks`)
}catch(e){
 try{await (browser.contexts()[0]?.pages()[0])?.screenshot({path:`${out}/failure.png`,fullPage:true})}catch{}
 writeFileSync(`${out}/result.json`,JSON.stringify({engine,viewport,steps,passed:false,error:String(e),pageErrors},null,1));console.error('FAIL',e);process.exitCode=1
}finally{await browser.close()}
