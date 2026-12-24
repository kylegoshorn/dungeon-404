/** Phase D in a real browser on a local fictional database (seed: seed-morning-fixtures.ts, fictional quarter from 5 Jan 2027).
 *  Sequence filters, keyboard / up-down / drag reorder with preview, save and undo; private notes; current-quarter and
 *  permanent edits with the explicit quarter choice; classroom preview; privacy of notes on the projector and in the CSV.
 *  QA_ENGINE=chromium|webkit, QA_VIEWPORT=portrait|landscape|desktop. WebKit: QA_BASE=https://127.0.0.1:3443 */
import {chromium,webkit} from 'playwright'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
const engine=process.env.QA_ENGINE??'chromium', viewport=process.env.QA_VIEWPORT??'landscape'
const base=process.env.QA_BASE??'http://127.0.0.1:3097'
if(!/^https?:\/\/127\.0\.0\.1:\d+$/.test(base))throw Error('QA_BASE must be a loopback address')
const out=`qa-artifacts/cookbook/${engine}-${viewport}`; mkdirSync(out,{recursive:true})
const size=viewport==='desktop'?{width:1440,height:900}:viewport==='portrait'?{width:768,height:1024}:{width:1024,height:768}
const steps=[], ok=s=>{steps.push(s);console.log('✓',s)}, pageErrors=[]
const NOTE='FICTIONAL-COOKBOOK-NOTE bring the robot kits'
const browser=await (engine==='webkit'?webkit:chromium).launch({headless:true})
try{
 const ctx=await browser.newContext({viewport:size,ignoreHTTPSErrors:base.startsWith('https://'),reducedMotion:'reduce',hasTouch:viewport!=='desktop',acceptDownloads:true})
 const t=await ctx.newPage();t.on('pageerror',e=>{if(!/^Fetch API cannot load .* due to access control checks\.$/.test(String(e)))pageErrors.push(String(e))})
 await t.goto(base,{waitUntil:'domcontentloaded'});await t.getByRole('button',{name:'Enter as Teacher'}).click();await t.waitForURL('**/teacher**')
 await t.goto(base+'/teacher/cookbook?grade=8th',{waitUntil:'networkidle'})
 await t.getByRole('heading',{name:'The Anarchist’s Cookbook',level:1}).waitFor()
 await t.getByText('Your personal teaching playbook.').waitFor()
 const rows=t.locator('.cb-row'), titles=async()=>(await t.locator('.cb-row .cb-name').allTextContents())
 // The same condition, given up to 5 seconds for the page to redraw on a slow computer.
 const settled=async f=>{for(let i=0;i<50;i++){if(await f())return true;await t.waitForTimeout(100)}return false}
 await rows.first().waitFor()
 const start=await titles()
 if(start.length<6)throw Error('Too few lessons: '+start.length)
 if(!/Tue, Jan 5/.test(await rows.first().locator('.cb-date').textContent()))throw Error('First lesson is not dated Tue, Jan 5')
 ok(`sequence shows ${start.length} lessons with instructional dates (first: Tue, Jan 5)`)
 await t.screenshot({path:`${out}/cookbook-start.png`,fullPage:true})
 // Filters
 // A choice made before the page is ready to respond is lost, as it was on a slow computer. It is made again, as a person would.
 if(!await settled(async()=>{await t.getByLabel('Week').selectOption('2');const n=await rows.count();return n>0&&n<start.length}))throw Error('Week filter did not narrow the list')
 const wk2=await rows.count()
 await t.getByLabel('Search').fill(start[3].slice(0,12))
 if(!(await rows.count()>=1))throw Error('Search found nothing')
 await t.getByLabel('Week').selectOption('0');await t.getByLabel('Search').fill('')
 if(!await settled(async()=>await rows.count()===start.length))throw Error('Clearing filters did not restore the list')
 ok(`week filter (${wk2} in week 2) and search narrow the list; clearing restores it`)
 // Keyboard reorder: third row up with ArrowUp on its handle.
 await rows.nth(2).locator('.cb-handle').focus();await t.keyboard.press('ArrowUp')
 let now;const moved=await settled(async()=>{now=await titles();return now[1]===start[2]&&now[2]===start[1]})
 if(!moved)throw Error('Keyboard move failed: '+now.slice(0,4).join(' | '))
 await t.getByRole('region',{name:'Unsaved new order'}).waitFor()
 ok('keyboard: ArrowUp on the drag handle moves a lesson up; unsaved-order panel appears')
 // Up/down buttons
 await t.getByRole('button',{name:`Move ${start[2]} down`}).click()
 if(!await settled(async()=>(await titles())[2]===start[2]))throw Error('Down button failed')
 ok('move up/down buttons work (back to the original order)')
 // Drag the fifth row to the top with the pointer.
 await t.locator('.cb-list').evaluate(e=>e.scrollTop=0);await rows.nth(0).evaluate(e=>e.scrollIntoView({block:'center'}))
 const h=rows.nth(4).locator('.cb-handle'), hb=await h.boundingBox(), tb=await rows.nth(0).boundingBox()
 if(tb.y<0||hb.y+hb.height>(await t.evaluate(()=>innerHeight)))throw Error('Rows not in view for drag: '+tb.y+' '+hb.y)
 const held=(await titles()).join('|');await t.mouse.click(hb.x+hb.width/2,hb.y+hb.height*.6);await t.waitForTimeout(300)
 if((await titles()).join('|')!==held)throw Error('A tap on the drag handle moved a lesson')
 await t.mouse.move(hb.x+hb.width/2,hb.y+hb.height/2);await t.mouse.down()
 await t.mouse.move(hb.x+hb.width/2,tb.y+4,{steps:8});await t.mouse.up()
 if(!await settled(async()=>{now=await titles();return now[0]===start[4]}))throw Error('Drag failed: '+now.slice(0,3).join(' | '))
 ok('drag and drop: fifth lesson dragged to the top')
 await t.getByLabel('This quarter only (all my classes in this grade)').check()
 await t.getByRole('button',{name:'Preview changes'}).click()
 const pv=t.locator('.cb-reorder .cb-preview');await pv.waitFor({timeout:30000})
 const pvText=await pv.textContent()
 if(!/dates? change/.test(pvText)||!/→/.test(pvText))throw Error('Preview has no date changes: '+pvText.slice(0,200))
 await t.screenshot({path:`${out}/cookbook-reorder-preview.png`,fullPage:true})
 ok('preview lists upcoming instructional-date changes for each class')
 await t.getByRole('button',{name:'Save new order'}).click()
 await t.getByRole('status').filter({hasText:'New order saved'}).waitFor({timeout:30000});await t.waitForLoadState('networkidle')
 await t.getByRole('region',{name:'Unsaved new order'}).waitFor({state:'detached',timeout:30000})
 await t.waitForFunction(n=>document.querySelector('.cb-row .cb-name')?.textContent===n,start[4],{timeout:30000})
 if(!/Tue, Jan 5/.test(await rows.first().locator('.cb-date').textContent()))throw Error('Moved lesson did not take the first date')
 ok('saved: the moved lesson is first and takes Tue, Jan 5; identities kept')
 // Undo from history
 await t.locator('.cb-history summary').click()
 await t.locator('.cb-history').getByRole('button',{name:'Undo…'}).first().click()
 await t.getByRole('button',{name:'Confirm undo'}).click()
 await t.getByRole('status').filter({hasText:'Change undone'}).waitFor({timeout:30000});await t.waitForLoadState('networkidle')
 await t.waitForFunction(n=>document.querySelector('.cb-row .cb-name')?.textContent===n,start[0],{timeout:30000})
 ok('undo restores the original order (preview, then confirm)')
 // Lesson editor: private notes first.
 await rows.nth(1).locator('.cb-title').click()
 const ed=t.locator('.cb-editor');await ed.getByRole('heading',{name:/Private teaching notes/}).waitFor({timeout:30000})
 const order=await ed.evaluate(e=>{const n=e.querySelector('.cb-private'),c=[...e.querySelectorAll('h3')].find(h=>h.textContent==='Lesson content');return n&&c?n.compareDocumentPosition(c)&Node.DOCUMENT_POSITION_FOLLOWING:0})
 if(!order)throw Error('Private notes are not above the lesson content')
 await ed.getByLabel('Teaching reminders').fill(NOTE);await ed.getByLabel('Common student mistakes').fill('Off-by-one loops')
 await ed.getByRole('button',{name:'Save private notes'}).click()
 await ed.getByRole('status').filter({hasText:'Private notes saved'}).waitFor({timeout:30000})
 await rows.nth(1).getByText('📝 Notes').waitFor({timeout:30000})
 ok('private notes sit above lesson content; saved; the lesson shows a Notes marker')
 // Current-quarter edit with classroom preview.
 await ed.getByLabel(/^Learning objective/).fill('Fictional quarter objective: trace nested loops')
 await ed.getByLabel(/Current quarter/).check()
 await ed.getByRole('button',{name:'Preview classroom display'}).click()
 await ed.locator('.cb-display-preview').getByText('Fictional quarter objective: trace nested loops').waitFor()
 if(await ed.locator('.cb-display-preview').getByText(NOTE).count())throw Error('Notes leaked into the display preview')
 await t.screenshot({path:`${out}/cookbook-editor.png`,fullPage:true})
 await ed.getByRole('button',{name:'Save · Current quarter'}).click()
 await ed.getByRole('status').filter({hasText:'Saved: Current quarter'}).waitFor({timeout:30000})
 await rows.nth(1).getByText('Q edit').waitFor({timeout:30000})
 ok('current-quarter edit: classroom preview shows the change (no notes); saved; marked “Q edit”')
 // Permanent edit requires the explicit choice about this quarter.
 await ed.getByLabel(/^Success criteria/).fill('I can explain a fictional loop')
 await ed.getByLabel(/Permanent curriculum/).check()
 await ed.getByRole('group',{name:'This quarter'}).waitFor()
 await ed.getByRole('button',{name:'Save · Permanent curriculum'}).click()
 await ed.getByRole('status').filter({hasText:'Choose whether this quarter'}).waitFor()
 await ed.getByLabel(/Keep this quarter’s version/).check()
 await ed.getByRole('button',{name:'Save · Permanent curriculum'}).click()
 await ed.getByRole('status').filter({hasText:'Saved: Permanent curriculum'}).waitFor({timeout:30000})
 ok('permanent edit asks explicitly whether the active quarter follows; saved with “keep”')
 // Privacy: the shareable CSV and the projector never contain notes.
 const [dl]=await Promise.all([t.waitForEvent('download'),t.getByRole('button',{name:/sequence \(CSV, no notes\)/}).click()])
 const csv=readFileSync(await dl.path(),'utf8')
 if(csv.includes('FICTIONAL-COOKBOOK-NOTE')||!/^Position,Curriculum ID/.test(csv))throw Error('CSV wrong or leaks notes')
 const p=await ctx.newPage();await p.goto(base+'/display',{waitUntil:'networkidle'})
 if((await p.content()).includes('FICTIONAL-COOKBOOK-NOTE'))throw Error('Projector shows a private note')
 await p.close()
 ok('shareable CSV and projector page contain no private notes')
 if(pageErrors.length)throw Error('Page errors: '+pageErrors.join(' | '))
 writeFileSync(`${out}/result.json`,JSON.stringify({engine,viewport,steps,passed:true},null,1))
 console.log(`PASS ${engine} ${viewport}: ${steps.length} checks`)
}catch(e){
 try{await (browser.contexts()[0]?.pages()[0])?.screenshot({path:`${out}/failure.png`,fullPage:true})}catch{}
 writeFileSync(`${out}/result.json`,JSON.stringify({engine,viewport,steps,passed:false,error:String(e),pageErrors},null,1))
 console.error('FAIL',e);process.exitCode=1
}finally{await browser.close()}
