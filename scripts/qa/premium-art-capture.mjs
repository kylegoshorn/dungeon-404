/** Screenshots for docs/premium-collections (seeds: morning, teach-live, rpg, premium; fictional data only). Also runs on the approved
 *  checkpoint, so a scene that does not exist there is reported and skipped. Emulated browser, not a physical iPad.
 *  QA_VIEWPORT=portrait|landscape|desktop, QA_LABEL=before|after. */
import {chromium} from 'playwright'
import {mkdirSync,readFileSync} from 'node:fs'
const base='http://127.0.0.1:3097',viewport=process.env.QA_VIEWPORT??'landscape',label=process.env.QA_LABEL??'after'
const size={portrait:{width:768,height:1024},landscape:{width:1024,height:768},desktop:{width:1440,height:900}}[viewport]
const out='qa-artifacts/capture',ids=JSON.parse(readFileSync('qa-artifacts/premium.json','utf8'));mkdirSync(out,{recursive:true})
const browser=await chromium.launch(),made=[],skipped=[]
const page=async()=>{const p=await (await browser.newContext({viewport:size,deviceScaleFactor:2,hasTouch:viewport!=='desktop',reducedMotion:'reduce'})).newPage();p.setDefaultTimeout(8000);return p}
const settle=p=>p.waitForLoadState('networkidle',{timeout:5000}).catch(()=>{})
const go=async(p,path)=>{await p.goto(base+path,{waitUntil:'domcontentloaded'});await settle(p)}
const quiet=async p=>{const a=p.locator('[aria-label="H.A.L.L. Monitor announcement"]').getByRole('button',{name:/^Skip/});for(let i=0;i<40&&await a.count();i++){await a.last().click({timeout:1000}).catch(()=>{});await p.waitForTimeout(120)}}
const shot=async(p,name,before,target)=>{try{await before?.();await settle(p);await p.waitForTimeout(400);await (target?target():p).screenshot({path:`${out}/${name}-${label}-${viewport}.jpg`,type:'jpeg',quality:72});made.push(name)}catch(e){skipped.push(name+': '+String(e).split('\n')[0].slice(0,140))}}
const student=async id=>{const p=await page();await go(p,'/');await p.locator('details.ld-all summary').click();await p.getByLabel('Demonstration crawler').selectOption(id);await p.locator('details.ld-all').getByRole('button',{name:'Enter',exact:true}).click();await p.waitForURL('**/crawler**');await settle(p);return p}
const equip=async(p,tab,name)=>{await p.getByRole('tab',{name:new RegExp('^'+tab)}).click();const b=p.getByRole('button',{name:new RegExp('^'+name+', ')});if(!/equipped/.test(await b.getAttribute('aria-label')))await b.click();await p.getByRole('button',{name:name+', equipped'}).waitFor()}
const stage=p=>p.locator('.preview').first()
let p=await student(ids.collector);await quiet(p);await go(p,'/crawler/inventory');await quiet(p);await shot(p,'inventory')
const looks=[['hat-crown','Headwear','Crown of Temporary Royalty'],['hat-astronaut','Headwear','Astronaut Helmet of Deep Space'],['back-cape','Accessories','Cape of the Overachiever'],['tool-sword','Tools','Sword of Refactoring'],['artifact-heart','Artifacts','Heart of the Dungeon'],['companion-potato','Familiars','His Royal Starchness'],['frame-gold','Collected frames','Gold Filigree'],['background-library','Portrait backdrops','Forbidden Library']]
for(const [n,t,i] of looks)await shot(p,'pilot-'+n,()=>equip(p,t,i),()=>stage(p).locator('.spotlight, .avatar').first())
await go(p,'/crawler/identity');await quiet(p);await shot(p,'crawler-dashboard')
await go(p,'/crawler/collection');await quiet(p);await shot(p,'collection-gallery')
await shot(p,'collection-everything',()=>p.getByRole('button',{name:/^Everything/}).click())
await shot(p,'collection-item',()=>p.getByRole('button',{name:/^Viking Helmet/}).click())
await go(p,'/crawler/codex');await quiet(p);await shot(p,'codex')
await go(p,'/crawler/loot');await quiet(p);await shot(p,'loot-boxes')
await shot(p,'loot-reveal',async()=>{await p.locator('.box-btn').last().click();await p.getByRole('dialog',{name:/You received/}).waitFor({timeout:15000})})
await p.context().close()
p=await student(ids.newcomer);await quiet(p);await go(p,'/crawler/identity');await quiet(p);await shot(p,'newcomer-dashboard');await p.context().close()
p=await page();await go(p,'/');await p.getByRole('button',{name:'Enter as Teacher'}).click();await p.waitForURL('**/teacher**')
await go(p,'/teacher/collections');await shot(p,'teacher-collections')
for(const [n,e] of [['infrastructure','Forgotten Infrastructure'],['neon','Neon Awakening'],['frozen','Frozen Firewall'],['forge','Rise of the Forge'],['beyond','Beyond the Dungeon']])await shot(p,'season-'+n,async()=>{await p.locator('.tc-preview').getByRole('button',{name:e}).click()},()=>p.locator('.tc-preview'))
await browser.close();console.log(`PASS ${label} ${viewport}: ${made.length} images`);for(const s of skipped)console.log('skipped',s)
