/** TCHR-06 / IPAD-18 in a real browser: wrong PINs lock one fictional account through the real sign-in form; the class
 *  teacher clears it in Sign-in Security with an audited reason; the leading-zero PIN then works. Fictional local data. */
import {chromium,webkit} from 'playwright'
import {mkdirSync,readFileSync} from 'node:fs'
const engineName=process.env.QA_ENGINE??'chromium'
if(!['chromium','webkit'].includes(engineName))throw Error('QA_ENGINE must be chromium or webkit')
const base=process.env.QA_BASE??'http://127.0.0.1:3097'
if(!/^https?:\/\/127\.0\.0\.1:\d+$/.test(base))throw Error('QA_BASE must be a loopback address')
const viewport=process.env.QA_VIEWPORT??'tablet'
const out='qa-artifacts/lockout'+(engineName==='webkit'?'/webkit':'');mkdirSync(out,{recursive:true})
const classId=readFileSync('qa-artifacts/lockout/class.txt','utf8')
const size=viewport==='desktop'?{width:1440,height:900}:viewport==='portrait'?{width:768,height:1024}:{width:1024,height:768}
const browser=await (engineName==='webkit'?webkit:chromium).launch({headless:true})
try{
 const student=await browser.newContext({ignoreHTTPSErrors:base.startsWith('https://'),viewport:size,hasTouch:true}),sp=await student.newPage()
 const signIn=async pin=>{
  await sp.goto(base,{waitUntil:'domcontentloaded'});await sp.getByRole('tab',{name:/Crawler login/}).click()
  const panel=sp.locator('#p-crawler');await panel.getByRole('button',{name:'Use crawler name / East Time sign-in instead'}).click()
  await panel.getByLabel(/Crawler name/).fill('RcLockout01');await panel.getByLabel('PIN',{exact:true}).fill(pin);await panel.getByRole('button',{name:'Enter the Dungeon'}).click()
 }
 for(let i=0;i<8;i++){await signIn('111111');await sp.locator('#p-crawler').getByRole('alert').filter({hasText:/not recognized|Too many attempts/}).waitFor()}
 await signIn('048213');await sp.locator('#p-crawler').getByRole('alert').filter({hasText:'Too many attempts'}).waitFor()
 await sp.screenshot({path:`${out}/${viewport}-student-locked.png`,fullPage:true})
 if(/\/crawler/.test(new URL(sp.url()).pathname))throw Error('A locked account was signed in')

 const teacher=await browser.newContext({ignoreHTTPSErrors:base.startsWith('https://'),viewport:size}),tp=await teacher.newPage()
 tp.on('dialog',d=>d.type()==='prompt'?d.accept('Fictional student forgot the PIN; identity confirmed in class'):d.accept())
 await tp.goto(base,{waitUntil:'domcontentloaded'});await tp.getByRole('button',{name:'Enter as Teacher'}).click();await tp.waitForURL('**/teacher**')
 await tp.goto(base+'/teacher/security?c='+encodeURIComponent(classId),{waitUntil:'domcontentloaded'})
 const row=tp.getByRole('row').filter({hasText:'RcLockout01'});await row.getByText(/Locked \(8 tries/).waitFor()
 await tp.screenshot({path:`${out}/${viewport}-teacher-locked.png`,fullPage:true})
 await row.getByRole('button',{name:'Clear lockout'}).click();await tp.getByText('Lockout cleared for Fictional Lockout Student.').waitFor()
 await tp.reload({waitUntil:'domcontentloaded'});await tp.getByRole('row').filter({hasText:'RcLockout01'}).getByText('Normal').waitFor()

 await signIn('048213');await sp.waitForURL(/\/crawler/,{timeout:30000})
 await sp.screenshot({path:`${out}/${viewport}-student-signed-in.png`,fullPage:false})
 console.log(JSON.stringify({engine:engineName,viewport,passed:['8 wrong PINs lock the account through the real form','the correct leading-zero PIN is refused while locked','the class teacher sees the lockout and clears it with a reason','the leading-zero PIN then signs in']}))
}finally{await browser.close()}
