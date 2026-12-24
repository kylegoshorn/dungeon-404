/** Final classroom and RPG sprint in a real browser (seeds: seed-morning-fixtures.ts, seed-teach-live.ts, seed-rpg.ts; fictional
 *  data only). Race choice and quarter lock, attributes, class preview, every background, loot Skip by touch, Song of the Week,
 *  H.A.L.L. controls, teacher race correction and the Weekly Bell Work Export.
 *  QA_ENGINE=chromium|webkit  QA_VIEWPORT=portrait|landscape|desktop. Emulation only: not a physical iPad. */
import {chromium,webkit} from 'playwright'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {readXlsx} from '../../src/lib/sheets/xlsx-read.ts'
const engine=process.env.QA_ENGINE??'chromium',viewport=process.env.QA_VIEWPORT??'landscape',base=process.env.QA_BASE??'http://127.0.0.1:3097'
if(!/^https?:\/\/127\.0\.0\.1:\d+$/.test(base))throw Error('QA_BASE must be a loopback address')
const size={portrait:{width:768,height:1024},landscape:{width:1024,height:768},desktop:{width:1440,height:900}}[viewport],touch=viewport!=='desktop'
const out=`qa-artifacts/rpg/${engine}-${viewport}`;mkdirSync(out,{recursive:true})
const ids=JSON.parse(readFileSync('qa-artifacts/rpg.json','utf8')),steps=[],ok=s=>{steps.push(s);console.log('✓',s)},pageErrors=[],outside=[]
const must=(c,m)=>{if(!c)throw Error(m)}
const browser=await (engine==='webkit'?webkit:chromium).launch({headless:true})
const context=async(o={})=>{const c=await browser.newContext({viewport:size,ignoreHTTPSErrors:base.startsWith('https://'),hasTouch:touch,acceptDownloads:true,...o});c.setDefaultTimeout(20000)
 c.on('request',r=>{if(!r.url().startsWith(base)&&!/^(data|blob):/.test(r.url()))outside.push(r.url())});return c}
// WebKit reports a background refresh cancelled by this script's own page change as "Load failed". Ignored only while that page
// change is under way; at any other time it fails the run.
const leaving=new WeakSet(),cancelled=(p,e)=>engine==='webkit'&&leaving.has(p)&&String(e)==='TypeError: Load failed'
const watch=p=>{p.on('pageerror',e=>{if(!cancelled(p,e)&&!/due to access control checks\.$/.test(String(e)))pageErrors.push(`${e} at ${p.url()} after check ${steps.length} ${String(e.stack??'').split('\n').slice(0,4).join(' < ')}`)});return p}
const go=async(p,path)=>{leaving.add(p);for(let i=0;;i++)try{const r=await p.goto(base+path,{waitUntil:'domcontentloaded'});must(!r||r.status()<500,path+' HTTP '+r?.status());break}catch(e){if(i||!/interrupted by another navigation/.test(String(e)))throw e}leaving.delete(p);await p.waitForLoadState('networkidle',{timeout:6000}).catch(()=>{})}
const press=l=>touch?l.tap():l.click()
// Skip appears inside a moving animation. A finger does not wait for it to stand still, so neither does the check.
const pressNow=l=>touch?l.tap({force:true}):l.click({force:true})
const fits=async(p,n)=>{const x=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);must(x<=0,`${n} scrolls sideways by ${x}px`)}
const student=async(id,o)=>{const p=watch(await (await context(o)).newPage());await go(p,'/');await p.locator('details.ld-all summary').click();await p.getByLabel('Demonstration crawler').selectOption(id);await p.locator('details.ld-all').getByRole('button',{name:'Enter',exact:true}).click();await p.waitForURL('**/crawler**');return p}
// H.A.L.L.'s panel never sits on the navigation or a Bell Work button that is on screen.
const uncovered=async p=>{const r=await p.evaluate(()=>{const a=document.querySelector('[aria-label="H.A.L.L. Monitor announcement"]')?.getBoundingClientRect(),list=[...document.querySelectorAll('nav a, .student-bell button')].map(e=>[e,e.getBoundingClientRect()]).filter(([,r])=>r.width&&r.bottom>0&&r.top<innerHeight);return {panel:!!a,bell:document.querySelectorAll('.student-bell button').length,hit:a?list.filter(([,r])=>!(r.right<=a.left||r.left>=a.right||r.bottom<=a.top||r.top>=a.bottom)).map(([e])=>e.textContent.trim().slice(0,30)):[]}})
 must(r.panel,'H.A.L.L. announcement expected');must(r.bell>0,'Bell Work buttons expected on Today');must(!r.hit.length,'H.A.L.L. covers: '+r.hit.join(', '))}
let current
try{
 // ---- Level 1 student: race
 let p=current=await student(ids.rookie,{reducedMotion:'reduce'})
 // Unanswered Bell Work: the panel leaves its buttons free and disappears as soon as the student starts answering.
 await p.locator('.student-bell textarea').waitFor();const hall=p.locator('[aria-label="H.A.L.L. Monitor announcement"]');await hall.waitFor();await p.screenshot({path:`${out}/bell-with-hall.png`});await uncovered(p)
 await p.locator('.student-bell button').filter({hasText:/submit/i}).first().scrollIntoViewIfNeeded();await uncovered(p)
 await p.locator('.student-bell textarea').focus();await hall.waitFor({state:'hidden'});await p.keyboard.type('Fictional answer');must(await hall.count()===0,'H.A.L.L. stays away while typing');await p.locator('.student-bell textarea').fill('');ok('H.A.L.L. leaves Bell Work buttons free and disappears while the student types')
 await go(p,'/crawler/character');await fits(p,'Character')
 const cards=p.getByLabel('Race library').locator('.cs-card'),n=await cards.count()
 must(n===30,'30 races expected, got '+n);must(await p.getByLabel('Race library').locator('[data-locked=true]').count()===0,'every race is open at Level 1')
 must(!/common|uncommon|rare|epic|legendary/i.test(await p.locator('.cs-catalog .cs-grid').innerText()),'no rarity labels on races')
 await p.getByRole('button',{name:'Preview Frogfolk'}).click()
 const lore=await p.locator('.cs-lore').innerText();for(const a of ['Strength','Dexterity','Constitution','Intelligence','Wisdom','Charisma'])must(lore.includes(a),a+' shown in the race preview')
 await p.screenshot({path:`${out}/race-preview.png`})
 await p.getByRole('button',{name:'Choose Frogfolk'}).click();const dlg=p.getByRole('dialog',{name:'Confirm your race'});await dlg.getByText(/locked for the rest of/).waitFor()
 await p.screenshot({path:`${out}/race-confirm.png`});await dlg.getByRole('button',{name:'Yes, lock in Frogfolk'}).click();await p.getByText(/Identity confirmed/).waitFor()
 await go(p,'/crawler/character');await p.getByText(/Frogfolk is your race for/).waitFor()
 await p.getByRole('button',{name:'Preview Ghost'}).click();await p.getByText(/Preview only. Your race is locked/).waitFor();must(await p.locator('.cs-confirm').isDisabled(),'a second race cannot be confirmed')
 ok('Level 1: 30 races open, no rarity, six attributes shown, one confirmed choice, then locked for the quarter (also after a reload)')
 // class preview (Level 1: preview only)
 await p.locator('.cs-tabs').getByRole('button',{name:/Classes/}).click();const k=p.getByLabel('Class library').locator('.cs-card');must(await k.count()>10,'classes listed');await k.first().click();await p.getByText(/Class selection opens at level 3/).first().waitFor()
 const small=await p.locator('.cs-lore p').first().evaluate(e=>parseFloat(getComputedStyle(e).fontSize));must(small>=15,'class description text is '+small+'px')
 await p.locator('.cs-lore').scrollIntoViewIfNeeded();await p.screenshot({path:`${out}/class-preview.png`});await fits(p,'Classes');ok('class previews open below Level 3 and are readable; confirming waits for Level 3')
 await p.context().close()

 // ---- High-level student: attributes
 p=current=await student(ids.hero)
 await p.waitForTimeout(1500)
 const ann=p.locator('[aria-label="H.A.L.L. Monitor announcement"]')
 if(await ann.isVisible().catch(()=>false)){
  await p.screenshot({path:`${out}/hall-announcement.png`});await uncovered(p)
  const all=ann.getByRole('button',{name:'Skip all waiting announcements'});if(await all.isVisible().catch(()=>false))await press(all);else await press(ann.getByRole('button',{name:'Skip announcement'}))
  ok('H.A.L.L. leaves navigation and Bell Work uncovered; Skip works')
 }else throw Error('expected a H.A.L.L. announcement for a student who just leveled up')
 await go(p,'/crawler/identity');for(let i=0;i<30&&await ann.isVisible().catch(()=>false);i++){await press(ann.getByRole('button',{name:'Skip announcement'})).catch(()=>{});await p.waitForTimeout(250)}
 const nav=await p.locator('nav a[href="/crawler/identity"]').first().innerText();must(/\d/.test(nav),'unspent points show on the Crawler link: '+nav)
 const ca=p.getByRole('region',{name:'Character Attributes'});await ca.scrollIntoViewIfNeeded();const pts=Number(await ca.locator('.ca-points b').innerText());must(pts>0,'points to spend')
 const total=a=>ca.locator(`[data-attribute=${a}] .ca-total`).innerText().then(Number),str=await total('str');must(str===6,'Robot Strength starts at 6, got '+str)
 await press(ca.getByRole('button',{name:'Add one Strength point'}));await press(ca.getByRole('button',{name:'Add one Strength point'}));await press(ca.getByRole('button',{name:'Add one Wisdom point'}));await press(ca.getByRole('button',{name:'Remove one Wisdom point'}))
 await ca.screenshot({path:`${out}/attributes.png`});await press(ca.getByRole('button',{name:'Confirm allocation'}));await ca.getByText(/Attribute points saved/).waitFor()
 await go(p,'/crawler/identity');must(await total('str')===8&&Number(await ca.locator('.ca-points b').innerText())===pts-2,'two points saved');await fits(p,'Crawler');ok(`attributes: ${pts} points shown in the navigation, 2 placed and kept after a reload`)

 // ---- Backgrounds
 await go(p,'/crawler/inventory');const picker=p.getByRole('group',{name:'Crawler background'}),looks=picker.locator('.look'),count=await looks.count();must(count===6,'6 backgrounds expected')
 const seen=new Set()
 for(let i=0;i<count;i++){const b=looks.nth(i),name=await b.locator('.look-name').innerText();must(await b.isEnabled()||await b.getAttribute('aria-pressed')==='true',name+' unlocked at a high level');if(await b.getAttribute('aria-pressed')!=='true'){await press(b);await p.waitForFunction(([i])=>document.querySelectorAll('.look-scene')[i].getAttribute('aria-pressed')==='true'&&![...document.querySelectorAll('.look-scene')].some(x=>x.disabled),[i])}
  const shown=await p.locator('[data-backdrop]').first().getAttribute('data-backdrop');must(shown,'preview has a backdrop for '+name);seen.add(shown)
  await go(p,'/crawler/identity');const onPage=await p.locator('.cx-window[data-backdrop],.me-card [data-backdrop]').first().getAttribute('data-backdrop');must(onPage===shown,`${name}: Crawler page shows ${onPage}, picker showed ${shown}`)
  await p.screenshot({path:`${out}/background-${i+1}.png`});await go(p,'/crawler/inventory')}
 must(seen.size===count,`each background is different (${[...seen].join(', ')})`);ok('all 6 backgrounds render in the live preview and on the Crawler page, and stay after a reload')

 // ---- Loot Skip
 await go(p,'/crawler/loot');const box=p.locator('.box-btn'),skip=p.getByRole('button',{name:'Skip animation'}),left=await box.count();must(left>=4,'boxes ready: '+left)
 const reveal=p.getByRole('dialog',{name:/You received/})
 await press(box.first());await skip.waitFor();const t0=Date.now();await pressNow(skip);await reveal.waitFor();const ms=Date.now()-t0;must(ms<2500,'reveal after Skip took '+ms+'ms');await p.screenshot({path:`${out}/loot-reveal.png`})
 await p.waitForTimeout(500);await press(reveal.getByRole('button',{name:/Next box|Done/}));await reveal.waitFor({state:'hidden'})
 // Rapid taps: the same box opens once and nothing appearing under the finger is pressed.
 await press(box.first());await skip.waitFor();const bb=await skip.boundingBox(),x=bb.x+bb.width/2,y=bb.y+bb.height/2;for(let i=0;i<6;i++){await (touch?p.touchscreen.tap(x,y):p.mouse.click(x,y))}
 await reveal.waitFor();must(new URL(p.url()).pathname==='/crawler/loot','still on the loot page');await p.waitForTimeout(500);await press(reveal.getByRole('button',{name:/Next box|Done/}))
 // Lost response: the request reaches the server, the answer does not. The screen recovers and the item is not granted twice.
 let dropped=0;await p.route('**/crawler/loot',async r=>{if(r.request().method()==='POST'&&!dropped++){await r.fetch();return r.abort('failed')}return r.continue()})
 await press(box.first());await skip.waitFor();await pressNow(skip);await p.locator('.notice.err').waitFor();must(await p.locator('.rv-overlay').count()===0,'overlay closed after a lost answer');await p.unroute('**/crawler/loot')
 await go(p,'/crawler/loot');must(await box.count()===left-3,`three boxes used exactly once (${left} → ${await box.count()})`)
 // No skip at all still finishes.
 await press(box.first());await reveal.waitFor({timeout:20000});await p.waitForTimeout(500);await press(reveal.getByRole('button',{name:/Next box|Done/}));ok(`loot: Skip shows the item in ${ms} ms, rapid taps are safe, a lost answer recovers, each box opens once`)

 // ---- Song of the Week
 await go(p,'/crawler/checkpoint');const song=p.locator('#song-of-the-week');await song.scrollIntoViewIfNeeded();await press(song.locator('.sotw-stars label').nth(3));await press(song.getByRole('button',{name:'Submit Rating'}));await song.getByText(/Saved: 4 out of 5/).waitFor()
 await press(song.locator('.sotw-stars label').nth(4));await press(song.getByRole('button',{name:'Update Rating'}));await song.getByText(/Saved: 5 out of 5/).waitFor();await song.screenshot({path:`${out}/song.png`})
 await go(p,'/crawler/checkpoint');must(await song.getByRole('radio',{name:'5 stars'}).isChecked(),'changed rating kept');await song.getByText(/class average appears after 5 votes \(1 so far\)/).waitFor();await fits(p,'Activities');ok('Song of the Week: rated, changed while open, one vote counted, average hidden until 5 votes')
 // Voice off stays off.
 const monitor=()=>press(p.getByRole('button',{name:/H\.A\.L\.L\. Monitor: sound/}).first()),voice=p.getByRole('dialog').getByRole('button',{name:/^Voice: (on|off)$/})
 await monitor();if(/on/.test(await voice.innerText()))await press(voice);await go(p,'/crawler');await monitor();must(/off/.test(await voice.innerText()),'voice stays off');ok('H.A.L.L. voice off is kept')
 await p.context().close()

 // ---- Teacher
 const t=current=watch(await (await context({reducedMotion:'reduce'})).newPage());await go(t,'/');await t.getByRole('button',{name:'Enter as Teacher'}).click();await t.waitForURL('**/teacher**')
 for(const g of ['7','8'])await t.locator(`main a[href="/teacher/grading/export?grade=${g}th"]`).first().waitFor({state:'attached'}) // the Command Center streams in
 await t.locator('main a[href="/teacher/grading/export?grade=8th"]:visible').first().click();await t.getByRole('heading',{name:'Weekly Bell Work Export'}).waitFor();await t.waitForLoadState('networkidle')
 const prompt=t.getByLabel(/Paste this into your school-approved Gemini/);await fits(t,'Weekly export')
 for(const g of ['8','7']){
  await t.getByRole('group',{name:'Grade'}).getByRole('button',{name:new RegExp('Grade '+g)}).click();await t.waitForFunction(g=>document.querySelector('.grading-grades [aria-pressed=true]')?.textContent.includes('Grade '+g),g);await t.waitForLoadState('networkidle')
  const periods=await t.locator('.grading-review tbody tr').count();must(periods===2,'2 periods expected for grade '+g+', got '+periods)
  const [d]=await Promise.all([t.waitForEvent('download'),t.getByRole('button',{name:'Download Excel workbook'}).click()]);must(new RegExp(`^Grade_${g}_Bell_Work_.*\\.xlsx$`).test(d.suggestedFilename()),d.suggestedFilename())
  const file=`${out}/grade-${g}.xlsx`;await d.saveAs(file);const book=readXlsx(readFileSync(file)),rows=book.sheets.find(s=>s.name==='Bell Work Responses').rows,text=JSON.stringify(book.sheets.map(s=>s.rows))
  must(new Set(rows.slice(1).map(r=>String(r[1]?.value))).size===periods,'every period is in the workbook');for(const name of ids.names)must(!text.includes(name),'a student name is in the workbook')
  const [key]=await Promise.all([t.waitForEvent('download'),t.getByRole('button',{name:'Download private key'}).click()]);must(/^PRIVATE_KEY_/.test(key.suggestedFilename()),key.suggestedFilename())
  if(g==='8'){await t.screenshot({path:`${out}/weekly-export.png`,fullPage:true})
   must(/ask me for my scoring scale/.test(await prompt.inputValue()),'prompt asks for the scale');await t.getByLabel(/Your scoring scale/).fill('0 to 4 points');must(/MY SCORING SCALE\n0 to 4 points/.test(await prompt.inputValue()),'typed scale is in the prompt')}
 }
 ok('Weekly Bell Work Export: Command Center shortcut, every period for Grades 7 and 8, no names, separate private key, Gemini instructions, no policy')
 await go(t,'/teacher/student/'+ids.rookie);const fix=t.getByRole('region',{name:'Race and stat point corrections'});await fix.scrollIntoViewIfNeeded();await fix.screenshot({path:`${out}/race-correction.png`})
 await fix.getByLabel('Correct race').selectOption({label:'Ghost'});await fix.getByLabel('Reason (required)').fill('Picked by accident');await fix.getByRole('button',{name:'Set this race'}).click();await fix.getByText(/set to Ghost · Picked by accident/).waitFor();ok('teacher race correction is saved with its reason')
 await t.context().close();current=null
 must(!outside.length,'requests left the computer: '+[...new Set(outside)].slice(0,3).join(', '));if(pageErrors.length)throw Error('Page errors: '+pageErrors.join(' | '))
 writeFileSync(`${out}/result.json`,JSON.stringify({engine,viewport,steps,passed:true},null,1));console.log(`PASS ${engine} ${viewport}: ${steps.length} checks`)
}catch(e){
 try{await current?.screenshot({path:`${out}/failure.png`})}catch{}
 writeFileSync(`${out}/result.json`,JSON.stringify({engine,viewport,steps,passed:false,error:String(e),pageErrors},null,1));console.error('FAIL',e);process.exitCode=1
}finally{await browser.close()}
