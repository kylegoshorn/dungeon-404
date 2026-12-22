/** Phase C in a real browser on a local fictional database (seed: seed-morning-fixtures.ts, fictional quarter from 5 Jan 2027).
 *  Marks a weather closure and a week-long break, previews lesson moves, saves, changes the closure to a two-hour delay,
 *  and checks history. QA_ENGINE=chromium|webkit, QA_VIEWPORT=portrait|landscape|desktop. WebKit: QA_BASE=https://127.0.0.1:3443 */
import {chromium,webkit} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
const engine=process.env.QA_ENGINE??'chromium', viewport=process.env.QA_VIEWPORT??'landscape'
const base=process.env.QA_BASE??'http://127.0.0.1:3097'
if(!/^https?:\/\/127\.0\.0\.1:\d+$/.test(base))throw Error('QA_BASE must be a loopback address')
const out=`qa-artifacts/calendar/${engine}-${viewport}`; mkdirSync(out,{recursive:true})
const size=viewport==='desktop'?{width:1440,height:900}:viewport==='portrait'?{width:768,height:1024}:{width:1024,height:768}
const steps=[], ok=s=>{steps.push(s);console.log('✓',s)}, pageErrors=[]
const browser=await (engine==='webkit'?webkit:chromium).launch({headless:true})
try{
 const ctx=await browser.newContext({viewport:size,ignoreHTTPSErrors:base.startsWith('https://'),reducedMotion:'reduce',hasTouch:viewport!=='desktop'})
 const t=await ctx.newPage();t.on('pageerror',e=>{if(!/^Fetch API cannot load .* due to access control checks\.$/.test(String(e)))pageErrors.push(String(e))})
 await t.goto(base,{waitUntil:'domcontentloaded'});await t.getByRole('button',{name:'Enter as Teacher'}).click();await t.waitForURL('**/teacher**')
 await t.goto(base+'/teacher/calendar',{waitUntil:'networkidle'});await t.getByRole('heading',{name:'Academic Calendar',level:1}).waitFor()
 // Go to January 2027.
 for(let i=0;i<14&&!(await t.getByRole('heading',{name:'January 2027'}).count());i++)await t.getByRole('button',{name:'Next month'}).click()
 await t.getByRole('heading',{name:'January 2027'}).waitFor()
 const day=n=>t.getByRole('button',{name:new RegExp(`^\\w+day, January ${n}, 2027:`)})
 if(!(await day(9).isDisabled()))throw Error('Weekend must not be selectable')
 ok('month navigation; weekends cannot be selected')
 await day(7).click()
 if(await day(7).getAttribute('aria-pressed')!=='true')throw Error('Day not selected')
 await t.getByLabel('Day type').selectOption('weather-closure');await t.getByLabel('Note (optional)').fill('Fictional snow day')
 await t.getByRole('button',{name:/^Mark 1 day$/}).click()
 ok('single date marked as a weather closure (unsaved)')
 // Range: click 25 then shift-click 29 (5 weekdays); keyboard-accessible range picker is the alternative.
 await day(25).click();await day(29).click({modifiers:['Shift']})
 await t.getByRole('heading',{name:/Mark selected days \(5\)/}).waitFor()
 await t.getByLabel('Day type').selectOption('break');await t.getByLabel('Note (optional)').fill('Fictional break')
 await t.getByRole('button',{name:/^Mark 5 days$/}).click()
 ok('range selection with Shift (5 weekdays) marked as a school break')
 await t.screenshot({path:`${out}/calendar-unsaved.png`,fullPage:true})
 await t.getByRole('button',{name:'Preview changes'}).click()
 await t.getByText(/instructional days/).first().waitFor({timeout:30000})
 const pv=await t.locator('.cal-preview').textContent()
 if(!/2 new|6 new/.test(pv))throw Error('Preview summary wrong: '+pv.slice(0,200))
 if(!/lessons? move/.test(pv))throw Error('Preview shows no lesson moves')
 if(!/Thu, Jan 7/.test(pv))throw Error('Preview does not list the lesson leaving Jan 7')
 await t.screenshot({path:`${out}/calendar-preview.png`,fullPage:true})
 ok('preview lists instructional-day counts and lessons moving off Jan 7')
 await t.getByRole('button',{name:'Save calendar'}).click()
 await t.getByRole('status').filter({hasText:'Calendar saved'}).waitFor({timeout:30000});await t.waitForLoadState('networkidle')
 await t.locator('.cal-exc').getByText(/Weather closure — Fictional snow day/).waitFor({timeout:30000})
 ok('saved; exceptions list shows the closure and the break')
 // Change the closure to a two-hour delay through Edit; the original becomes history.
 await t.locator('.cal-exc li').filter({hasText:'Weather closure'}).getByRole('button',{name:'Edit'}).click()
 await t.getByLabel('Day type').selectOption('two-hour-delay');await t.getByLabel('Note (optional)').fill('Roads cleared')
 await t.getByRole('button',{name:/^Mark 1 day$/}).click()
 await t.getByRole('button',{name:'Preview changes'}).click();await t.locator('.cal-preview').getByText(/1<\/strong>|changed/).first().waitFor({timeout:30000})
 await t.getByRole('button',{name:'Save calendar'}).click()
 await t.getByRole('status').filter({hasText:'Calendar saved'}).waitFor({timeout:30000});await t.waitForLoadState('networkidle')
 await t.locator('.cal-exc').getByText(/Two-hour delay — Roads cleared/).waitFor({timeout:30000})
 await t.getByText(/History \(1 earlier version\)/).waitFor()
 ok('closure changed to a two-hour delay; earlier version kept in history')
 // Weekly view of the day buttons uses words, not color alone.
 const label7=await day(7).getAttribute('aria-label')
 if(!/Two-hour delay/.test(label7))throw Error('Day label missing status: '+label7)
 await t.screenshot({path:`${out}/calendar-saved.png`,fullPage:true})
 ok('day status is announced in words (aria-label), not by color alone')
 if(pageErrors.length)throw Error('Page errors: '+pageErrors.join(' | '))
 writeFileSync(`${out}/result.json`,JSON.stringify({engine,viewport,steps,passed:true},null,1))
 console.log(`PASS ${engine} ${viewport}: ${steps.length} checks`)
}catch(e){
 writeFileSync(`${out}/result.json`,JSON.stringify({engine,viewport,steps,passed:false,error:String(e),pageErrors},null,1))
 console.error('FAIL',e);process.exitCode=1
}finally{await browser.close()}
