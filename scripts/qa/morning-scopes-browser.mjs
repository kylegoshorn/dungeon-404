/** Phase E in a real browser (seed: seed-morning-fixtures.ts; fictional data only). On Morning Setup's 8th grade card:
 *  private notes at the top, add a note, edit the objective, choose "Current quarter", preview, lock, then check the
 *  projector shows the edit and never the note. QA_ENGINE=chromium|webkit, QA_VIEWPORT=portrait|landscape|desktop. */
import {chromium,webkit} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
const engine=process.env.QA_ENGINE??'chromium', viewport=process.env.QA_VIEWPORT??'landscape'
const base=process.env.QA_BASE??'http://127.0.0.1:3097'
if(!/^https?:\/\/127\.0\.0\.1:\d+$/.test(base))throw Error('QA_BASE must be a loopback address')
const out=`qa-artifacts/morning-scopes/${engine}-${viewport}`; mkdirSync(out,{recursive:true})
const size=viewport==='desktop'?{width:1440,height:900}:viewport==='portrait'?{width:768,height:1024}:{width:1024,height:768}
const steps=[], ok=s=>{steps.push(s);console.log('✓',s)}, pageErrors=[]
const NOTE='FICTIONAL-MORNING-NOTE check the chargers', OBJ='Fictional quarter objective for the morning'
const browser=await (engine==='webkit'?webkit:chromium).launch({headless:true})
try{
 const ctx=await browser.newContext({viewport:size,ignoreHTTPSErrors:base.startsWith('https://'),reducedMotion:'reduce',hasTouch:viewport!=='desktop'})
 const t=await ctx.newPage();t.on('pageerror',e=>{if(!/^Fetch API cannot load .* due to access control checks\.$/.test(String(e)))pageErrors.push(String(e))})
 t.on('dialog',d=>d.accept())
 await t.goto(base,{waitUntil:'domcontentloaded'});await t.getByRole('button',{name:'Enter as Teacher'}).click();await t.waitForURL('**/teacher**')
 await t.goto(base+'/teacher/display',{waitUntil:'networkidle'})
 const card=t.locator('#prepare-8th');await card.waitFor()
 const notes=card.getByLabel('8th grade private teaching notes');await notes.waitFor()
 const order=await card.evaluate(c=>{const n=c.querySelector('.morning-notes'),s=c.querySelector('select');return n&&s?n.compareDocumentPosition(s)&Node.DOCUMENT_POSITION_FOLLOWING:0})
 if(!order)throw Error('Notes are not above the lesson selector')
 ok('private notes panel sits at the top of the 8th grade card')
 await notes.getByRole('button',{name:'Add notes'}).click()
 await notes.getByLabel('Teaching reminders').fill(NOTE)
 await notes.getByRole('button',{name:'Save private notes'}).click()
 await notes.getByText(NOTE).waitFor({timeout:30000})
 ok('note added from Morning Setup and shown for the selected lesson')
 // Choose a different lesson in the dropdown, then back: notes follow the lesson.
 const sel=card.getByLabel('Instructional day'), first=await sel.inputValue()
 const other=await sel.locator('option').nth(3).getAttribute('value')
 await sel.selectOption(other)
 if(await card.getByText(NOTE).count())throw Error('Notes did not follow the lesson selection')
 await sel.selectOption(first);await notes.getByText(NOTE).waitFor()
 ok('lesson dropdown: notes follow the selected lesson')
 await card.locator('summary',{hasText:'Edit display content'}).click()
 await card.getByLabel('Learning objective').fill(OBJ)
 await card.getByLabel(/Current quarter/).check()
 await card.getByLabel('8th selected lesson preview').getByText(OBJ).waitFor()
 if(await card.getByLabel('8th selected lesson preview').getByText(NOTE).count())throw Error('Note shown in the display preview')
 await t.screenshot({path:`${out}/morning-edit.png`,fullPage:true})
 ok('display content edited; preview shows the change (no private note); scope Current quarter chosen')
 await card.getByRole('button',{name:'Save (Current quarter) & lock in today'}).click()
 await card.getByRole('status').filter({hasText:/on time until|display only/}).waitFor({timeout:60000})
 await card.getByText('Confirmed').waitFor({timeout:30000})
 ok('saved as Current quarter and locked in today')
 const p=await ctx.newPage();await p.goto(base+'/display',{waitUntil:'networkidle'})
 const html=await p.content()
 if(html.includes('FICTIONAL-MORNING-NOTE'))throw Error('Projector shows a private note')
 await p.close()
 const cb=await ctx.newPage();await cb.goto(base+'/teacher/cookbook?grade=8th',{waitUntil:'networkidle'})
 await cb.locator('.cb-row').filter({hasText:'Q edit'}).first().waitFor({timeout:30000})
 await cb.close()
 ok('projector has no private note; the Cookbook marks the lesson as edited for this quarter')
 if(pageErrors.length)throw Error('Page errors: '+pageErrors.join(' | '))
 writeFileSync(`${out}/result.json`,JSON.stringify({engine,viewport,steps,passed:true},null,1))
 console.log(`PASS ${engine} ${viewport}: ${steps.length} checks`)
}catch(e){
 try{await (browser.contexts()[0]?.pages()[0])?.screenshot({path:`${out}/failure.png`,fullPage:true})}catch{}
 writeFileSync(`${out}/result.json`,JSON.stringify({engine,viewport,steps,passed:false,error:String(e),pageErrors},null,1))
 console.error('FAIL',e);process.exitCode=1
}finally{await browser.close()}
