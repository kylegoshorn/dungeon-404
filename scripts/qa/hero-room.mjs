/** How much room does the My Crawler scene leave above the character? Measured on the real page for iPad sizes, with and without a platform.
 *  Emulated browser, not a physical iPad. Needs the students of seed-student-looks.ts; writes qa-artifacts/hero-room.json for scripts/premium/hero-room.py.
 *  QA_TRY_CSS: a style rule to try on the open page only, nothing is saved; QA_OUT: another name for the result. */
import {chromium} from 'playwright'
import {readFileSync,writeFileSync} from 'node:fs'
const base=process.env.QA_BASE??'http://127.0.0.1:3097';if(!/^https?:\/\/127\.0\.0\.1:\d+$/.test(base))throw Error('QA_BASE must be a loopback address')
const looks=JSON.parse(readFileSync('qa-artifacts/looks.json','utf8')),SIZES=[[768,1024],[1024,768],[744,1133],[1133,744],[810,1080],[1080,810],[820,1180],[1180,820],[834,1194],[1194,834],[1024,1366],[1366,1024]],out=[]
const b=await chromium.launch();try{for(const who of ['common','mythic']){const c=await b.newContext({viewport:{width:810,height:1080},hasTouch:true,reducedMotion:'reduce'}),p=await c.newPage();p.setDefaultTimeout(15000)
 await p.goto(base+'/',{waitUntil:'domcontentloaded'});await p.locator('details.ld-all summary').click();await p.getByLabel('Demonstration crawler').selectOption(looks[who].id);await p.locator('details.ld-all').getByRole('button').first().click();await p.waitForURL(/\/crawler/)
 for(const [width,height] of SIZES){await p.setViewportSize({width,height});await p.goto(base+'/crawler/identity',{waitUntil:'load'});await p.locator('.cst-hero .cst-portrait').first().waitFor();if(process.env.QA_TRY_CSS)await p.addStyleTag({content:process.env.QA_TRY_CSS})
  out.push({platform:who==='mythic',width,height,...await p.evaluate(()=>{const i=document.querySelector('.cst-hero .cst-portrait'),r=i.getBoundingClientRect(),clip=[];for(let e=i.parentElement;e;e=e.parentElement){const s=getComputedStyle(e);if(s.overflowY!=='visible'&&e!==document.body&&e!==document.documentElement)clip.push([e.className||e.tagName,e.getBoundingClientRect().top])}const name=[...i.closest('.cst').querySelectorAll('.cst-badge')].length;return {top:r.top,size:r.height,clip,name}})})}
 await c.close()}}finally{await b.close()}
writeFileSync(process.env.QA_OUT??'qa-artifacts/hero-room.json',JSON.stringify(out));for(const r of out)console.log(r.platform?'platform   ':'no platform',`${r.width}x${r.height}`,'character',Math.round(r.size),'px, room above its picture',r.clip.map(c=>c[0]+' '+Math.round(r.top-c[1])).join(' | '))
