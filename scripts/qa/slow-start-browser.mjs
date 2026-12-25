/** A slow network: the page is visible before its code has arrived. Whatever a person types or chooses in that time must
 *  count once the page is ready. It must not be shown and ignored, and must not be erased by the next key press.
 *  Seed: seed-morning-fixtures.ts (fictional). QA_ENGINE=chromium|webkit, QA_VIEWPORT=portrait|landscape. */
import {chromium,webkit} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
const engine=process.env.QA_ENGINE??'chromium',viewport=process.env.QA_VIEWPORT??'landscape',base=process.env.QA_BASE??'http://127.0.0.1:3097'
if(!/^https?:\/\/127\.0\.0\.1:\d+$/.test(base))throw Error('QA_BASE must be a loopback address')
const out=`qa-artifacts/slow-start/${engine}-${viewport}`;mkdirSync(out,{recursive:true})
const results=[],check=(name,pass,detail='')=>{results.push({name,pass,detail});console.log(pass?'✓':'✗',name,detail)}
const browser=await (engine==='webkit'?webkit:chromium).launch({headless:true}),pageErrors=[]
try{
 const size=viewport==='portrait'?{width:768,height:1024}:{width:1024,height:768}
 const open=async()=>{const c=await browser.newContext({viewport:size,ignoreHTTPSErrors:base.startsWith('https://'),reducedMotion:'reduce',hasTouch:true}),p=await c.newPage()
  p.on('pageerror',e=>{if(!/due to access control checks\.$/.test(String(e)))pageErrors.push(String(e))});return p}
 // Every page script waits until release() is called, so "before the page is ready" is certain and never a matter of luck.
 const slowly=async(p,path)=>{let release;const gate=new Promise(r=>{release=r}),held=async r=>{await gate;await r.continue().catch(()=>{})}
  await p.route(/\/_next\/static\/.*\.js/,held);await p.goto(base+path,{waitUntil:'commit'})
  return async()=>{release();await p.waitForLoadState('networkidle');await p.unroute(/\/_next\/static\/.*\.js/,held);await p.waitForTimeout(400)}}

 // 1. A student filling in the registration form.
 const s=await open(); let ready=await slowly(s,'/join')
 await s.getByLabel('First name').fill('Quinby');await s.getByLabel('Last initial').fill('Z')
 await ready()
 await s.getByLabel('Class code').fill('ABC234')                 // the next key press, once the page is ready
 const first=await s.getByLabel('First name').inputValue(),initial=await s.getByLabel('Last initial').inputValue()
 check('registration keeps the name typed before the page was ready',first==='Quinby'&&initial==='Z',`name "${first}", initial "${initial}"`)
 await s.screenshot({path:`${out}/registration.png`})

 // Sign-in keeps its own text and is not touched.
 const l=await open(); ready=await slowly(l,'/');await l.getByLabel('First name').fill('Quinby');await ready()
 await l.getByLabel('Last initial').fill('Z')
 check('sign-in keeps the name typed before the page was ready',await l.getByLabel('First name').inputValue()==='Quinby')

 // 2. A teacher.
 const t=await open();await t.goto(base,{waitUntil:'networkidle'});await t.getByRole('button',{name:'Enter as Teacher'}).click();await t.waitForURL('**/teacher**')
 await t.goto(base+'/teacher/cookbook?grade=8th',{waitUntil:'networkidle'});const all=await t.locator('.cb-row').count()
 // Eight loads in a row: the moment React takes over differs each time. Up to 5 seconds each, so late is not mistaken for lost.
 const kept=[];for(let i=0;i<8;i++){
  ready=await slowly(t,'/teacher/cookbook?grade=8th');await t.getByLabel('Week').selectOption('2');await ready()
  let week='',shown=0;for(let n=0;n<50;n++){week=await t.getByLabel('Week').inputValue();shown=await t.locator('.cb-row').count();if(week==='2'&&shown>0&&shown<all)break;await t.waitForTimeout(100)}
  kept.push(week==='2'&&shown>0&&shown<all)
 }
 check('lesson planning applies the week chosen before the page was ready, on every load',kept.every(Boolean),`${kept.filter(Boolean).length} of ${kept.length} loads kept the choice`)
 await t.screenshot({path:`${out}/lesson-planning.png`})
 ready=await slowly(t,'/teacher/cookbook?grade=8th');await t.getByLabel('Search').fill('zzzz-no-such-lesson');await ready()
 for(let n=0;n<50&&await t.locator('.cb-row').count();n++)await t.waitForTimeout(100)
 check('lesson planning applies the search typed before the page was ready',await t.locator('.cb-row').count()===0,`${await t.locator('.cb-row').count()} of ${all} lessons listed`)

 // 3. The class picker must never show one class above another class's page.
 await t.goto(base+'/teacher/teach-live',{waitUntil:'networkidle'})
 const picker=()=>t.getByLabel('Current class')
 if(await picker().count()){
  const ids=await picker().locator('option').evaluateAll(o=>o.map(x=>x.value).filter(Boolean)),now=await picker().inputValue(),other=ids.find(x=>x!==now)
  ready=await slowly(t,'/teacher/teach-live?c='+now);await picker().selectOption(other);await ready();await t.waitForTimeout(1500)
  const label=await picker().inputValue(),page=new URL(t.url()).searchParams.get('c')
  check('the class picker and the open class agree',label===page,`picker ${label===other?'new':'old'} class, page ${page===other?'new':'old'} class`)
  await t.screenshot({path:`${out}/class-picker.png`})
 }else check('the class picker is on Teach Live',false)
 check('no page errors',!pageErrors.length,pageErrors.join(' | '))
 const failed=results.filter(r=>!r.pass)
 writeFileSync(`${out}/result.json`,JSON.stringify({engine,viewport,results,passed:!failed.length},null,1))
 if(failed.length)throw Error(`${failed.length} of ${results.length} failed: `+failed.map(f=>f.name).join('; '))
 console.log(`PASS ${engine} ${viewport}: ${results.length} checks`)
}catch(e){console.error('FAIL',e);process.exitCode=1}finally{await browser.close()}
