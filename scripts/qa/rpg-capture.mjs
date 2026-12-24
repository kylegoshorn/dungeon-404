/** Before-and-after screenshots for docs/final-classroom-rpg (seeds: morning, teach-live, rpg; fictional data only). Also runs on the
 *  earlier checkpoint, so a scene that does not exist there is reported and skipped.
 *  QA_VIEWPORT=portrait|landscape|desktop, QA_LABEL=before|after. Emulated Chromium, not a physical iPad. */
import {chromium} from 'playwright'
import {mkdirSync,readFileSync} from 'node:fs'
const base='http://127.0.0.1:3097',viewport=process.env.QA_VIEWPORT??'landscape',label=process.env.QA_LABEL??'after'
const size={portrait:{width:768,height:1024},landscape:{width:1024,height:768},desktop:{width:1440,height:900}}[viewport]
const out='qa-artifacts/capture',ids=JSON.parse(readFileSync('qa-artifacts/rpg.json','utf8'));mkdirSync(out,{recursive:true})
const browser=await chromium.launch(),made=[],skipped=[]
const page=async()=>{const p=await (await browser.newContext({viewport:size,deviceScaleFactor:2,hasTouch:viewport!=='desktop',reducedMotion:'reduce'})).newPage();p.setDefaultTimeout(8000);return p}
const go=async(p,path)=>{await p.goto(base+path,{waitUntil:'domcontentloaded'});await p.waitForLoadState('networkidle',{timeout:5000}).catch(()=>{})}
const quiet=async p=>{const a=p.locator('[aria-label="H.A.L.L. Monitor announcement"]').getByRole('button',{name:/^Skip/});for(let i=0;i<40&&await a.count();i++){await a.last().click({timeout:1000}).catch(()=>{});await p.waitForTimeout(150)}}
const shot=async(p,name,before)=>{try{await before?.();await p.waitForTimeout(500);await p.screenshot({path:`${out}/${name}-${label}-${viewport}.jpg`,type:'jpeg',quality:68});made.push(name)}catch(e){skipped.push(name+': '+String(e).split('\n')[0].slice(0,120))}}
const student=async id=>{const p=await page();await go(p,'/');await p.locator('details.ld-all summary').click();await p.getByLabel('Demonstration crawler').selectOption(id);await p.locator('details.ld-all').getByRole('button',{name:'Enter',exact:true}).click();await p.waitForURL('**/crawler**');await p.waitForLoadState('networkidle',{timeout:5000}).catch(()=>{});return p}
const top=l=>l.evaluate(e=>window.scrollTo(0,e.getBoundingClientRect().top+scrollY-150))
// New Level 1 student
let p=await student(ids.rookie);await shot(p,'bell-work-hall')
await go(p,'/crawler/character');await quiet(p);await shot(p,'races-level-1')
await shot(p,'race-preview',async()=>{await p.getByRole('button',{name:'Preview Frogfolk'}).click();await top(p.locator('.cs-lore').first())})
if(label==='after')await shot(p,'race-confirm',async()=>{await p.getByRole('button',{name:'Choose Frogfolk'}).click();await p.getByRole('dialog',{name:'Confirm your race'}).waitFor()})
await go(p,'/crawler/character');await quiet(p)
await shot(p,'class-preview',async()=>{await p.locator('.cs-tabs').getByRole('button',{name:/Classes/}).click();await p.getByLabel('Class library').locator('.cs-card').first().click();await top(p.locator('.cs-lore').first())})
await p.context().close()
// Higher-level student
p=await student(ids.hero);await quiet(p);await go(p,'/crawler/identity');await quiet(p);await shot(p,'crawler-page')
if(label==='after')await shot(p,'attributes',()=>top(p.getByRole('region',{name:'Character Attributes'})))
await go(p,'/crawler/inventory')
await shot(p,'backgrounds',async()=>{const b=p.getByRole('group',{name:'Crawler background'});await b.locator('.look').nth(4).click();await p.waitForTimeout(1200);await top(b)})
await go(p,'/crawler/identity');await shot(p,'background-worn')
await go(p,'/crawler/loot');await quiet(p);await shot(p,'loot-boxes')
await shot(p,'loot-reveal',async()=>{await p.locator('.box-btn').first().click();const s=p.getByRole('button',{name:/^Skip/});await s.first().click({timeout:3000}).catch(()=>{});await p.waitForTimeout(6000)})
await go(p,label==='after'?'/crawler/checkpoint':'/crawler');await quiet(p);await shot(p,'song-of-the-week',()=>top(p.locator('#song-of-the-week, section[aria-labelledby=bc-h]').first()))
await p.context().close()
// Teacher
p=await page();await go(p,'/');await p.getByRole('button',{name:'Enter as Teacher'}).click();await p.waitForURL('**/teacher**');await p.waitForLoadState('networkidle',{timeout:5000}).catch(()=>{})
await shot(p,'command-center');await go(p,label==='after'?'/teacher/grading/export?grade=8th':'/teacher/grading?grade=8th');await shot(p,'weekly-export')
await go(p,'/teacher/broadcast');await shot(p,'teacher-song')
if(label==='after'){await go(p,'/teacher/student/'+ids.rookie);await shot(p,'race-correction',()=>top(p.getByRole('region',{name:'Race and stat point corrections'})))}
await browser.close();console.log(`PASS ${label} ${viewport}: ${made.length} images`);for(const s of skipped)console.log('skipped',s)
