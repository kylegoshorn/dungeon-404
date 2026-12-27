/** Signs in every fictional student of the artwork checks once and keeps the sessions in qa-artifacts/signed-in.json, so that several browsers can share them.
 *  Why: the game allows 60 demonstration sign-ins from one address in ten minutes. Three browsers side by side, each signing in for itself, reach that limit, and it is right that it stops them. Only for the throwaway preview on this computer. QA_BASE=http://127.0.0.1:3097 */
import {chromium} from 'playwright'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
const base=process.env.QA_BASE??'http://127.0.0.1:3097';if(!/^https?:\/\/127\.0\.0\.1:\d+$/.test(base))throw Error('QA_BASE must be a loopback address')
const read=f=>existsSync(`qa-artifacts/${f}.json`)?Object.values(JSON.parse(readFileSync(`qa-artifacts/${f}.json`,'utf8'))).map(x=>x.id):[],ids=[...new Set(['looks','looks-girl','owners','owners-girl','hats'].flatMap(read))].filter(Boolean)
if(!ids.length||ids.length>55)throw Error(`${ids.length} students: this script is made for 1 to 55, so that it stays below the limit`)
const b=await chromium.launch(),kept={};let next=0
const one=async()=>{for(let id;id=ids[next++];){const c=await b.newContext({viewport:{width:810,height:1080}}),p=await c.newPage();p.setDefaultTimeout(20000);await p.goto(base+'/',{waitUntil:'domcontentloaded'});await p.locator('details.ld-all summary').click();await p.getByLabel('Demonstration crawler').selectOption(id);await p.locator('details.ld-all').getByRole('button',{name:'Enter',exact:true}).click();await p.waitForURL(u=>u.pathname.startsWith('/crawler'));kept[id]=await c.storageState();await c.close()}}
try{await Promise.all([one(),one(),one()]);writeFileSync('qa-artifacts/signed-in.json',JSON.stringify(kept));console.log(`${Object.keys(kept).length} students signed in once`)}finally{await b.close()}
