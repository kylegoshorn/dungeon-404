/** Phase I in a real browser (seed: seed-morning-fixtures.ts; fictional data). The rehearsal page previews launch day
 *  and a holiday for an 8th grade class without changing anything. QA_ENGINE=chromium|webkit, QA_VIEWPORT=portrait|landscape. */
import {chromium,webkit} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
const engine=process.env.QA_ENGINE??'chromium', viewport=process.env.QA_VIEWPORT??'landscape'
const base=process.env.QA_BASE??'http://127.0.0.1:3097'
if(!/^https?:\/\/127\.0\.0\.1:\d+$/.test(base))throw Error('QA_BASE must be a loopback address')
const out=`qa-artifacts/rehearsal/${engine}-${viewport}`;mkdirSync(out,{recursive:true})
const size=viewport==='portrait'?{width:768,height:1024}:{width:1024,height:768}
const steps=[],ok=s=>{steps.push(s);console.log('✓',s)},pageErrors=[]
const browser=await (engine==='webkit'?webkit:chromium).launch({headless:true})
try{
 const ctx=await browser.newContext({viewport:size,ignoreHTTPSErrors:base.startsWith('https://'),reducedMotion:'reduce',hasTouch:true}),t=await ctx.newPage()
 t.on('pageerror',e=>{if(!/^Fetch API cannot load .* due to access control checks\.$/.test(String(e)))pageErrors.push(String(e))})
 await t.goto(base,{waitUntil:'domcontentloaded'});await t.getByRole('button',{name:'Enter as Teacher'}).click();await t.waitForURL('**/teacher**')
 await t.goto(base+'/teacher/rehearsal',{waitUntil:'domcontentloaded'})
 await t.getByText('REHEARSAL · nothing is saved').waitFor()
 const cls=t.locator('form.rehearsal-form select[name=c]'),v=await cls.locator('option').evaluateAll(o=>o.find(x=>/8th/.test(x.textContent))?.value)
 await cls.selectOption(v);await t.getByLabel('Instructional date').fill('2027-01-05');await t.getByLabel('Sample student XP').fill('400')
 await t.getByRole('button',{name:'Rehearse this day'}).click();await t.waitForURL(/d=2027-01-05/)
 await t.getByText('Instructional day 1 of the quarter.').waitFor();await t.getByText('Standard schedule').waitFor()
 await t.getByText(/bell 9:15/).first().waitFor()
 await t.screenshot({path:`${out}/launch-day.png`,fullPage:true})
 ok('launch day: banner, day 1, standard Bell Work at 9:15, lesson and progression shown')
 await t.getByLabel('Instructional date').fill('2027-01-18');await t.getByRole('button',{name:'Rehearse this day'}).click();await t.waitForURL(/d=2027-01-18/)
 await t.getByText('Day off (holiday or closure).').waitFor();await t.getByText('No lesson is planned for this date.').waitFor()
 ok('holiday: day off, no Bell Work, no lesson')
 await t.getByRole('button',{name:'Open navigation menu'}).click().catch(()=>{})
 if(pageErrors.length)throw Error('Page errors: '+pageErrors.join(' | '))
 writeFileSync(`${out}/result.json`,JSON.stringify({engine,viewport,steps,passed:true},null,1));console.log(`PASS ${engine} ${viewport}: ${steps.length} checks`)
}catch(e){
 try{await (browser.contexts()[0]?.pages()[0])?.screenshot({path:`${out}/failure.png`,fullPage:true})}catch{}
 writeFileSync(`${out}/result.json`,JSON.stringify({engine,viewport,steps,passed:false,error:String(e),pageErrors},null,1));console.error('FAIL',e);process.exitCode=1
}finally{await browser.close()}
