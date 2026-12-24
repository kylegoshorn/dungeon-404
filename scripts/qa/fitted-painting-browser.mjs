/** One integrated painting on its character in a real browser: put it on, reload, take it off (fictional data only).
 *  Run it with scripts/qa/fitted-painting.sh. It fails while the painting is not in the game: a badge is not a painting. */
import {chromium,webkit} from 'playwright'
import {mkdirSync,readFileSync} from 'node:fs'
const engine=process.env.QA_ENGINE??'chromium',viewport=process.env.QA_VIEWPORT??'landscape',base=process.env.QA_BASE??'http://127.0.0.1:3097',[portrait,item]=(process.env.QA_JOB??'').split('__')
if(!/^https?:\/\/127\.0\.0\.1:\d+$/.test(base))throw Error('QA_BASE must be a loopback address')
const must=(c,m)=>{if(!c)throw Error(m)},ok=s=>console.log('✓',s),errors=[],own=JSON.parse(readFileSync('src/lib/art/stage/equipped-list.ts','utf8').split('EquippedArt = ')[1])[portrait]
const size={portrait:{width:768,height:1024},landscape:{width:1024,height:768},desktop:{width:1440,height:900}}[viewport],touch=viewport!=='desktop',{collector,itemName,slot}=JSON.parse(readFileSync('qa-artifacts/fitted.json','utf8'))
const out=`qa-artifacts/fitted/${portrait}__${item}`;mkdirSync(out,{recursive:true})
const browser=await (engine==='webkit'?webkit:chromium).launch({headless:true})
try{
 must(own?.items?.[item],`${portrait}__${item} is not in the game yet (src/lib/art/stage/equipped-list.ts)`)
 const p=await (await browser.newContext({viewport:size,hasTouch:touch,reducedMotion:'reduce',ignoreHTTPSErrors:base.startsWith('https://')})).newPage();p.setDefaultTimeout(20000)
 p.on('pageerror',e=>{if(!/Load failed|due to access control checks/.test(String(e)))errors.push(String(e))});p.on('crash',()=>errors.push('the page crashed'));p.on('response',r=>{if(/\/art\//.test(r.url())&&r.status()>=400)errors.push(r.status()+' '+r.url())})
 const go=async path=>{await p.goto(base+path,{waitUntil:'domcontentloaded'});await p.waitForLoadState('networkidle',{timeout:6000}).catch(()=>{});const a=p.locator('[aria-label="H.A.L.L. Monitor announcement"]').getByRole('button',{name:/^Skip/});for(let i=0;i<40&&await a.count();i++){await a.last().click({timeout:1000}).catch(()=>{});await p.waitForTimeout(120)}}
 const press=l=>touch?l.tap():l.click()
 await go('/');await p.locator('details.ld-all summary').click();await p.getByLabel('Demonstration crawler').selectOption(collector);await p.locator('details.ld-all').getByRole('button',{name:'Enter',exact:true}).click();await p.waitForURL('**/crawler**')
 const at='/art/equipped/'+portrait+'/',front=own.items[item].front,back=own.items[item].back
 /** What the scene shows: the character's own file, painted pieces, and whether this slot still has a badge. */
 const scene=()=>p.locator('.cst').first().evaluate((e,slot)=>({body:e.querySelector('.cst-portrait')?.dataset.src,pieces:[...e.querySelectorAll('.cst-scene img[data-item]')].map(i=>i.dataset.src),badge:!!e.querySelector(`.cst-badge[data-slot="${slot}"]`),filter:[...e.querySelectorAll('*')].some(x=>getComputedStyle(x).filter!=='none'),seen:[...e.querySelectorAll('.cst-scene img')].every(i=>i.complete&&i.naturalWidth>0)}),slot)
 const until=async(f,what)=>{let s;for(let i=0;i<60;i++){s=await scene();if(s.seen&&f(s))return s;await p.waitForTimeout(150)}throw Error(what+': '+JSON.stringify(s))}
 const original='/art/crawl/'+portrait+'.webp',bare=s=>s.body===original&&!s.badge&&!s.pieces.some(x=>x.startsWith(at))
 const worn=s=>!s.badge&&s.body===(slot==='headwear'?at+'body.webp':original)&&(!front||s.pieces.includes(`${at}${item}.webp`))&&(!back||s.pieces.includes(`${at}${item}-back.webp`))
 const shot=n=>p.locator('.cst').first().screenshot({path:`${out}/${engine}-${viewport}-${n}.png`}),tab=()=>press(p.getByRole('tab',{name:slot==='headwear'?/^Headwear/:/^Accessories/}))
 await go('/crawler/inventory');await until(bare,'before: the original character');await shot('1-before');ok('before: the original character, nothing worn')
 await tab();await press(p.getByRole('button',{name:itemName+', equip',exact:true}));must(!(await until(worn,'the painting is worn')).filter,'no filter on the character');await shot('2-equipped');ok('equipped: the painting is on the character and the badge is gone')
 await go('/crawler/inventory');await until(worn,'still worn after a reload');await go('/crawler/identity');await until(worn,'worn on My Crawler');await shot('3-my-crawler');ok('still worn after a reload and on My Crawler')
 await go('/crawler/inventory');if(slot==='headwear'){await tab();await press(p.getByRole('button',{name:'Crown of Temporary Royalty, equip',exact:true}));const painted=!!own.items['item-crown-of-temporary-royalty'];await until(s=>painted?s.body===at+'body.webp'&&!s.pieces.includes(`${at}${item}.webp`):s.body===original&&s.badge,'another hat');ok('another hat takes its place; no trace of this one');await press(p.getByRole('button',{name:itemName+', equip',exact:true}));await until(worn,'worn again')}
 await tab();await press(p.getByRole('button',{name:'Unequip'}));await until(bare,'taken off');await go('/crawler/inventory');await until(bare,'still off after a reload');await shot('4-unequipped');ok('unequipped: the whole original character is back, also after a reload')
 must(!errors.length,errors.slice(0,3).join('\n'));console.log(`PASS ${portrait}__${item} ${engine} ${viewport}: 5 checks. Pictures: ${out}`)
}catch(e){console.error('FAIL',e);process.exitCode=1}finally{await browser.close()}
