/** HTTP authorization on a running local server (seed: seed-morning-fixtures.ts + seed-teach-live.ts; fictional data only).
 *  1. Every teacher page and private API is requested signed out and as a student: no teacher content may come back.
 *  2. A real "Award XP" request is captured from the teacher and replayed signed out and as a student: XP must not change.
 *  QA_ENGINE=chromium|webkit. WebKit needs QA_BASE=https://127.0.0.1:3443. */
import {chromium,webkit} from 'playwright'
import {readFileSync,readdirSync} from 'node:fs'
const engine=process.env.QA_ENGINE??'chromium',base=process.env.QA_BASE??'http://127.0.0.1:3097',tls=base.startsWith('https://')
if(!/^https?:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base))throw Error('Local servers only')
const classId=readFileSync('qa-artifacts/teach-live/class-8th.txt','utf8').trim()
const walk=(d,f)=>readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(`${d}/${e.name}`,f):e.name===f?[d]:[])
const route=d=>d.replace('src/app','').replace(/\/\([^/]+\)/g,'')
const pages=walk('src/app/teacher','page.tsx').map(route).filter(r=>!r.includes('[')),files=walk('src/app/teacher','route.ts').map(route).filter(r=>!r.includes('['))
if(pages.length<20)throw Error('Teacher page list looks wrong: '+pages.length)
const browser=await({chromium,webkit})[engine].launch()
const fresh=async()=>{const c=await browser.newContext({ignoreHTTPSErrors:tls}),p=await c.newPage();p.setDefaultTimeout(30000);await p.goto(base,{waitUntil:'domcontentloaded'});return p}
const bad=[]
try{
 const out=await fresh(),kid=await fresh(),t=await fresh()
 await t.getByRole('button',{name:'Enter as Teacher'}).click();await t.waitForURL('**/teacher**')
 await kid.locator('details.ld-all summary').click();await kid.locator('details.ld-all').getByRole('button',{name:'Enter',exact:true}).click();await kid.waitForURL('**/crawler**')
 // Requests are made inside each page so that Secure cookies behave exactly as in the browser.
 const get=(p,u)=>p.evaluate(async u=>{const r=await fetch(u,{cache:'no-store'});return{status:r.status,url:new URL(r.url).pathname,text:(await r.text())}},u)
 for(const u of [...pages,...files]){
  const mine=await get(t,`${u}?c=${classId}`)
  if(mine.status===200&&!mine.url.startsWith('/teacher'))bad.push(`the teacher was sent away from ${u} to ${mine.url}`)
  for(const [who,p] of [['signed out',out],['student',kid]]){const r=await get(p,`${u}?c=${classId}`);if(r.status===200&&r.url.startsWith('/teacher'))bad.push(`${who} received ${u} (${r.status} ${r.url})`)}
 }
 const privateApis=['/api/feed','/api/bell-work','/api/checkpoint']
 for(const u of privateApis){const r=await get(out,u);if(r.status===200&&/"(session|items|events|question)":(\{|\[\{)/.test(r.text))bad.push(`signed out received data from ${u}`)}
 // Replay
 await t.goto(`${base}/teacher/teach-live?c=${classId}`,{waitUntil:'domcontentloaded'});const seat=t.locator('.oasis-seat.occupied').filter({hasText:/XP/}).first();await seat.waitFor()
 const xp=async()=>Number((await seat.innerText()).match(/([\d,]+) XP/)[1].replace(',',''))
 const before=await xp(),[req]=await Promise.all([t.waitForRequest(r=>r.method()==='POST'&&!!r.headers()['next-action']),seat.click()])
 await t.getByRole('button',{name:/^Undo last XP \(/}).waitFor();const after=await xp();if(after!==before+1)throw Error(`The captured request was not a +1 award (${before} -> ${after})`)
 // A new request ID, so a refusal cannot be mistaken for ordinary duplicate protection.
 const type=req.headers()['content-type'],body=()=>req.postData().replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g,(m,at,all)=>all.indexOf(m)===at&&m!==classId&&/request|key|id/i.test(all.slice(Math.max(0,at-24),at))&&!/student/i.test(all.slice(Math.max(0,at-24),at))?crypto.randomUUID():m)
 const replay=(p,b)=>p.evaluate(async({id,type,b})=>{const r=await fetch('/teacher/teach-live',{method:'POST',headers:{'next-action':id,'content-type':type,accept:'text/x-component'},body:b});return{status:r.status,text:(await r.text()).slice(0,300)}},{id:req.headers()['next-action'],type,b})
 const results=[];for(const [who,p] of [['signed out',out],['student',kid]])results.push([who,await replay(p,body())])
 await t.reload({waitUntil:'domcontentloaded'});await seat.waitFor();const later=await xp()
 if(later!==after)bad.push(`a replayed award changed XP from ${after} to ${later}`)
 // Control: the same replay by the teacher does award, which proves that the refusals above came from authorization.
 const control=await replay(t,body());await t.reload({waitUntil:'domcontentloaded'});await seat.waitFor();const last=await xp()
 console.log(JSON.stringify({pages:pages.length,files:files.length,replays:results.map(([w,r])=>[w,r.status]),before,after,later,control:[control.status,last]}))
 if(last!==later+1)bad.push('control: the teacher replay did not award, so the replay test proves nothing')
 if(bad.length)throw Error(bad.join('\n'))
 console.log(`PASS ${engine}: ${pages.length+files.length} teacher addresses, ${privateApis.length} APIs and 2 replayed awards refused`)
}finally{await browser.close()}
