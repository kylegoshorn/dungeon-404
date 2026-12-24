/** Before-and-after screenshots for docs/art-production (seeds: morning, teach-live, rpg, premium; fictional data only).
 *  Also runs on the approved checkpoint 7319cb1. Emulated browser, not a physical iPad. QA_VIEWPORT=portrait|landscape|desktop, QA_LABEL=before|after. */
import {chromium} from 'playwright'
import {mkdirSync,readFileSync} from 'node:fs'
const base='http://127.0.0.1:3097',viewport=process.env.QA_VIEWPORT??'landscape',label=process.env.QA_LABEL??'after'
const size={portrait:{width:768,height:1024},landscape:{width:1024,height:768},desktop:{width:1440,height:900}}[viewport]
const out='qa-artifacts/capture',ids=JSON.parse(readFileSync('qa-artifacts/premium.json','utf8'));mkdirSync(out,{recursive:true})
const browser=await chromium.launch(),made=[],skipped=[]
const page=async()=>{const p=await (await browser.newContext({viewport:size,deviceScaleFactor:2,hasTouch:viewport!=='desktop',reducedMotion:'reduce'})).newPage();p.setDefaultTimeout(8000);return p}
const settle=p=>p.waitForLoadState('networkidle',{timeout:5000}).catch(()=>{})
const quiet=async p=>{const a=p.locator('[aria-label="H.A.L.L. Monitor announcement"]').getByRole('button',{name:/^Skip/});for(let i=0;i<40&&await a.count();i++){await a.last().click({timeout:1000}).catch(()=>{});await p.waitForTimeout(120)}}
const shot=async(p,name,before,target)=>{try{await before?.();await settle(p);await p.waitForTimeout(500);await (target?target():p).screenshot({path:`${out}/${name}-${label}-${viewport}.jpg`,type:'jpeg',quality:76});made.push(name)}catch(e){skipped.push(name+': '+String(e).split('\n')[0].slice(0,140))}}
// A student whose character pictures do not arrive
let p=await page();await p.context().route(/\/art\/crawl\/(t\/)?race-/,r=>r.abort())
await p.goto(base+'/');await p.locator('details.ld-all summary').click();await p.getByLabel('Demonstration crawler').selectOption(ids.collector);await p.locator('details.ld-all').getByRole('button',{name:'Enter',exact:true}).click();await p.waitForURL('**/crawler**');await settle(p);await quiet(p);await p.waitForTimeout(1500)
await shot(p,'header-lost-picture',null,()=>p.locator('header').first());await p.context().close()
p=await page();await p.goto(base+'/');await p.getByRole('button',{name:'Enter as Teacher'}).click();await p.waitForURL('**/teacher**');await p.goto(base+'/teacher/collections');await settle(p)
// The toolbar follows the page, so it would cover the middle of a picture taller than the screen. It is unpinned for these pictures only.
await p.evaluate(()=>{for(const e of document.querySelectorAll('body *'))if(['sticky','fixed'].includes(getComputedStyle(e).position))e.style.position='static'})
const room=()=>p.locator('.tc-preview'),pv=p.locator('.pvr')
await shot(p,'preview',async()=>room().scrollIntoViewIfNeeded(),room)
for(const [n,l] of [['human','Human'],['robot','Robot'],['raccoonfolk','Raccoonfolk'],['slime','Slime']])await shot(p,'preview-helmet-'+n,()=>pv.getByRole('button',{name:l,exact:true}).click(),()=>pv.locator('.pvr-pair'))
await shot(p,'preview-many',async()=>{await p.locator('.tc-preview').getByRole('button',{name:'Rise of the Forge'}).click()},room)
await browser.close();console.log(`PASS ${label} ${viewport}: ${made.length} images`);for(const s of skipped)console.log('skipped',s)
