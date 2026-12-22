/** Premium Experience before/after capture: the same teacher, projector and student pages in four configurations.
 * Fictional local data only (seed-morning-fixtures.ts + seed-teach-live.ts). Browser emulation, not physical devices.
 * QA_LABEL=before|after  QA_BASE_HTTP=http://127.0.0.1:3097  QA_BASE_HTTPS=https://127.0.0.1:3443 (WebKit, Secure cookies) */
import {chromium,webkit} from 'playwright'
import {mkdirSync,readFileSync,existsSync} from 'node:fs'
const label=process.env.QA_LABEL??'before'
if(!/^[a-z0-9-]+$/.test(label))throw Error('QA_LABEL')
const http=process.env.QA_BASE_HTTP??'http://127.0.0.1:3097',https=process.env.QA_BASE_HTTPS??'https://127.0.0.1:3443'
for(const b of [http,https])if(!/^https?:\/\/127\.0\.0\.1:\d+$/.test(b))throw Error('Loopback only')
const configs=(process.env.QA_CONFIGS??'chromium-desktop webkit-desktop ipad-portrait ipad-landscape').split(' ')
const sizes={'chromium-desktop':['chromium',1440,900],'webkit-desktop':['webkit',1440,900],'ipad-portrait':['webkit',768,1024],'ipad-landscape':['webkit',1024,768]}
const fixture=f=>existsSync('qa-artifacts/teach-live/'+f)?readFileSync('qa-artifacts/teach-live/'+f,'utf8').trim():''
const c8=fixture('class-8th.txt'),q=c8?'?c='+encodeURIComponent(c8):''
const teacherPages=[
 ['t01-command-center','/teacher'],['t02-morning-setup','/teacher/display'],['t03-teach-live','/teacher/teach-live'+q],
 ['t04-cfu','/teacher/cfu'+q],['t05-broadcast','/teacher/broadcast'],['t06-timer','/teacher/timer'],
 ['t07-enrollment','/teacher/enrollment'+q],['t08-classrooms','/teacher/classrooms'],['t09-cookbook','/teacher/cookbook'],
 ['t10-calendar','/teacher/calendar'],['t11-seating','/teacher/seating'+q],['t12-grading','/teacher/grading?grade=8th'],
]
const studentPages=[['s01-today','/crawler'],['s02-character','/crawler/identity'],['s03-activities','/crawler/checkpoint'],['s04-collection','/crawler/inventory'],['s05-profile','/crawler/preferences']]
const failures=[]
for(const name of configs){
 const [engine,width,height]=sizes[name];if(!engine)throw Error('Unknown config '+name)
 const base=engine==='webkit'?https:http,out=`qa-artifacts/premium/${label}/${name}`;mkdirSync(out,{recursive:true})
 const browser=await (engine==='webkit'?webkit:chromium).launch({headless:true})
 try{
  const shot=async(page,file,full=true)=>{await page.waitForLoadState('networkidle',{timeout:8000}).catch(()=>{});await page.waitForTimeout(400);await page.screenshot({path:`${out}/${file}.png`,fullPage:full})}
  const visit=async(page,file,path)=>{try{const r=await page.goto(base+path,{waitUntil:'domcontentloaded'});if(r&&r.status()>=500)failures.push(`${name} ${path} HTTP ${r.status()}`);await shot(page,file)}catch(e){failures.push(`${name} ${path} ${String(e).slice(0,120)}`)}}
  const t=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width,height}}),tp=await t.newPage()
  await tp.goto(base,{waitUntil:'domcontentloaded'});await shot(tp,'p00-landing');await tp.getByRole('button',{name:'Enter as Teacher'}).click();await tp.waitForURL('**/teacher**')
  for(const [file,path] of teacherPages)await visit(tp,file,path)
  await tp.goto(base+'/teacher/teach-live'+q,{waitUntil:'domcontentloaded'});await shot(tp,'t00-toolbar',false)
  const pc=await t.newPage();await visit(pc,'p01-projector','/display/remote');await pc.close()
  await t.close()
  const s=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width,height}}),sp=await s.newPage()
  await sp.goto(base,{waitUntil:'domcontentloaded'});await sp.locator('details.ld-all summary').click();await sp.getByLabel('Demonstration crawler').selectOption({index:0});await sp.locator('details.ld-all').getByRole('button',{name:'Enter',exact:true}).click();await sp.waitForURL('**/crawler**')
  for(const [file,path] of studentPages)await visit(sp,file,path)
  await s.close()
 }finally{await browser.close()}
 console.log('captured',name)
}
if(failures.length){console.log('FAIL\n'+failures.join('\n'));process.exit(1)}
console.log('PASS capture',label)
