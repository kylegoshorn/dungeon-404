/** Phase B in a real browser on a local fictional database: Classroom Management (six-class template, rename, archive,
 *  restore) and the Quarterly Setup Wizard opened by the demo teacher (the only teacher with classes in the demo seed).
 *  QA_ENGINE=chromium|webkit, QA_VIEWPORT=desktop|tablet. WebKit needs QA_BASE=https://127.0.0.1:3443. */
import {chromium,webkit} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
const engine=process.env.QA_ENGINE??'chromium', viewport=process.env.QA_VIEWPORT??'tablet'
if(!['chromium','webkit'].includes(engine)||!['desktop','tablet','portrait','landscape'].includes(viewport))throw Error('QA_ENGINE and QA_VIEWPORT required')
const base=process.env.QA_BASE??'http://127.0.0.1:3097'
if(!/^https?:\/\/127\.0\.0\.1:\d+$/.test(base))throw Error('QA_BASE must be a loopback address')
const out=`qa-artifacts/classrooms/${engine}-${viewport}`; mkdirSync(out,{recursive:true})
const size=viewport==='desktop'?{width:1440,height:900}:viewport==='portrait'?{width:768,height:1024}:{width:1024,height:768}
const steps=[], ok=s=>{steps.push(s);console.log('✓',s)}, pageErrors=[]
const browser=await (engine==='webkit'?webkit:chromium).launch({headless:true})
try{
 const ctx=await browser.newContext({viewport:size,ignoreHTTPSErrors:base.startsWith('https://'),reducedMotion:'reduce',hasTouch:viewport!=='desktop'})
 const t=await ctx.newPage();t.on('dialog',d=>d.accept());t.on('pageerror',e=>{if(!/^Fetch API cannot load .* due to access control checks\.$/.test(String(e)))pageErrors.push(String(e))})
 await t.goto(base,{waitUntil:'domcontentloaded'});await t.getByRole('button',{name:'Enter as Teacher'}).click();await t.waitForURL('**/teacher**')
 await t.goto(base+'/teacher/classrooms',{waitUntil:'networkidle'});await t.getByRole('heading',{name:'Classroom Management'}).waitFor()
 const activeBefore=await t.locator('section').filter({has:t.getByRole('heading',{name:/^Active classes/})}).locator('.cm-class').count()
 await t.screenshot({path:`${out}/classrooms-before.png`,fullPage:true})
 ok(`Classroom Management lists the teacher's ${activeBefore} active classes`)
 await t.getByRole('button',{name:'Create missing classes'}).click()
 const created=t.getByRole('status').filter({hasText:/Created \d+ class/});await created.waitFor({timeout:30000})
 const msg=await created.innerText()
 await t.waitForLoadState('networkidle')
 const active=t.locator('section').filter({has:t.getByRole('heading',{name:/^Active classes/})}).locator('.cm-class')
 const made=(msg.match(/\(([^)]*)\)\./)?.[1]??'').split(', ').filter(Boolean), skipped=(msg.match(/Skipped ([^(]*) \(/)?.[1]??'').split(', ').filter(Boolean)
 if([...made,...skipped].sort().join()!==['6.5','6.6','7.3','7.4','8.1','8.2'].join())throw Error('Template outcome does not cover the six classes: '+msg)
 // The list refreshes after the action; wait until every created class is shown.
 for(const n of made)await active.filter({has:t.getByRole('heading',{name:n,exact:true})}).waitFor({timeout:30000})
 if(await active.count()!==activeBefore+made.length)throw Error(`Expected ${activeBefore+made.length} active classes`)
 ok(`six-class template: ${msg}`)
 // Running it again creates nothing.
 await t.reload({waitUntil:'networkidle'})
 if(await t.getByRole('button',{name:'Create missing classes'}).isEnabled())throw Error('Template should have nothing left to create')
 ok('template is idempotent (nothing left to create)')
 const c81=active.filter({has:t.getByRole('heading',{name:made[0],exact:true})})
 await c81.getByRole('button',{name:'Rename / period'}).click();const form=t.locator('.cm-class form.cm-edit');await form.getByLabel('Name').fill(made[0]+' Code Caverns');await form.getByRole('button',{name:'Save'}).click()
 await t.getByRole('status').filter({hasText:'Class updated.'}).waitFor({timeout:30000})
 const renamed=t.locator('.cm-class').filter({has:t.getByRole('heading',{name:made[0]+' Code Caverns'})})
 await renamed.waitFor({timeout:30000});ok('rename')
 await renamed.getByRole('button',{name:'Archive'}).click();await t.getByRole('status').filter({hasText:'archived'}).waitFor({timeout:30000})
 await t.getByRole('heading',{name:/^Archived classes/}).waitFor({timeout:30000})
 await t.screenshot({path:`${out}/classrooms-archived.png`,fullPage:true});ok('archive (moves to Archived classes)')
 await t.locator('.cm-class.archived').filter({hasText:made[0]+' Code Caverns'}).getByRole('button',{name:'Restore'}).click()
 await t.getByRole('status').filter({hasText:'restored'}).waitFor({timeout:30000})
 await active.filter({has:t.getByRole('heading',{name:made[0]+' Code Caverns'})}).waitFor({timeout:30000});await t.waitForLoadState('networkidle');ok('restore (back in Active classes)')
 // Enrollment shows the new classes locked.
 await t.goto(base+'/teacher/enrollment',{waitUntil:'networkidle'})
 const card=t.locator('.enroll-class').filter({has:t.getByRole('heading',{name:'7.4',exact:true})})
 if(!/LOCKED/.test(await card.locator('.enroll-class-head').innerText()))throw Error('New template class must be locked')
 ok('new template classes appear in Student Enrollment with registration locked')
 // Quarterly Setup opens for the only teacher with classes; the template button fills the Classes step.
 await t.goto(base+'/teacher/quarter-setup',{waitUntil:'networkidle'});await t.getByRole('heading',{name:'Quarterly Setup'}).waitFor()
 if(await t.getByText('Only an administrator').count())throw Error('Sole teacher was refused Quarterly Setup')
 await t.getByRole('button',{name:/^4\. Classes/}).click()
 await t.getByRole('button',{name:'Use the six-class template'}).click()
 await t.screenshot({path:`${out}/quarter-classes.png`,fullPage:true})
 ok('Quarterly Setup opens for the teacher; six-class template button available in the Classes step')
 if(pageErrors.length)throw Error('Page errors: '+pageErrors.join(' | '))
 writeFileSync(`${out}/result.json`,JSON.stringify({engine,viewport,steps,passed:true},null,1))
 console.log(`PASS ${engine} ${viewport}: ${steps.length} checks`)
}catch(e){
 writeFileSync(`${out}/result.json`,JSON.stringify({engine,viewport,steps,passed:false,error:String(e),pageErrors},null,1))
 console.error('FAIL',e);process.exitCode=1
}finally{await browser.close()}
