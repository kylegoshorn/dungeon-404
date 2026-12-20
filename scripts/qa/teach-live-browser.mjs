/** Verify a private Teach Live workspace using fictional local data. */
import {chromium} from 'playwright'
import {mkdirSync,readFileSync} from 'node:fs'
const base='http://127.0.0.1:3097',out='qa-artifacts/teach-live',viewport=process.env.QA_VIEWPORT
if(!['desktop','tablet'].includes(viewport))throw Error('Choose a viewport')
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({headless:true})
try{
 const context=await browser.newContext({viewport:viewport==='desktop'?{width:1440,height:900}:{width:1024,height:768}}),page=await context.newPage()
 page.on('dialog',dialog=>dialog.accept())
 await page.goto(base,{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Enter as Teacher'}).click();await page.waitForURL('**/teacher**')
 const classId=readFileSync(`${out}/class-8th.txt`,'utf8')
 await page.goto(base+'/teacher/teach-live?c='+encodeURIComponent(classId),{waitUntil:'domcontentloaded'})
 await page.getByRole('heading',{name:'Teach Live'}).waitFor();await page.screenshot({path:`${out}/${viewport}-workspace.png`,fullPage:true})
 const seats=page.locator('.oasis-seat.occupied');if(await seats.count()<2)throw Error('Fictional seats missing')
 await seats.first().click();const student=page.getByRole('dialog',{name:'Private student tools'});await student.waitFor();await student.getByText('Fictional live answer').waitFor();await student.getByRole('button',{name:'Present',exact:true}).click();await student.getByText(/present saved/).waitFor();await student.getByRole('button',{name:'Record technical issue'}).click();await student.getByText('Technical issue recorded.').waitFor();await page.screenshot({path:`${out}/${viewport}-student.png`,fullPage:true});await page.getByRole('button',{name:'Close Private student tools'}).click()
 await page.getByText('Bulk XP',{exact:true}).click();await page.getByRole('button',{name:'All seated'}).click();await page.locator('details').filter({hasText:'Bulk XP'}).getByLabel('Reason').selectOption({index:1});await page.getByRole('button',{name:'Review award'}).click();await page.getByText(/total XP/).waitFor();await page.screenshot({path:`${out}/${viewport}-bulk-review.png`,fullPage:true});await page.getByRole('button',{name:'Confirm award'}).click();await page.getByRole('status').filter({hasText:'Awarded +2 XP'}).waitFor();await page.getByRole('button',{name:'Undo last bulk award'}).click();await page.getByRole('status').filter({hasText:'Bulk award corrected.'}).waitFor()
 await page.getByText('Classroom recap',{exact:true}).click();await page.screenshot({path:`${out}/${viewport}-recap.png`,fullPage:true})
 const sixth=readFileSync(`${out}/class-6th.txt`,'utf8');await page.goto(base+'/teacher/teach-live?c='+encodeURIComponent(sixth),{waitUntil:'domcontentloaded'});await page.getByText('Sixth grade has no Bell Work.').waitFor();await page.locator('.oasis-seat.occupied').first().click();const sixthPanel=page.getByRole('dialog',{name:'Private student tools'});await sixthPanel.getByRole('button',{name:'Absent',exact:true}).click();await sixthPanel.getByText(/absent saved/).waitFor();await page.screenshot({path:`${out}/${viewport}-sixth-attendance.png`,fullPage:true})
 const studentContext=await browser.newContext(),studentPage=await studentContext.newPage();await studentPage.goto(base,{waitUntil:'domcontentloaded'});await studentPage.locator('details.ld-all summary').click();await studentPage.getByLabel('Demonstration crawler').selectOption({index:0});await studentPage.locator('details.ld-all').getByRole('button',{name:'Enter',exact:true}).click();await studentPage.waitForURL('**/crawler**');await studentPage.goto(base+'/teacher/teach-live?c='+encodeURIComponent(classId),{waitUntil:'domcontentloaded'});if(!new URL(studentPage.url()).pathname.startsWith('/crawler'))throw Error('Student reached private Teach Live workspace');await studentContext.close()
 await context.close()
}finally{await browser.close()}
