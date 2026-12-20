/** Chromium browser evidence using only the fictional local fixture. */
import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'
const base='http://127.0.0.1:3097',out='qa-artifacts/morning-setup'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({headless:true})
try{
 const viewport=process.env.QA_VIEWPORT
 if(!['desktop','tablet'].includes(viewport))throw Error('Choose an explicit QA_VIEWPORT')
 for(const [name,width,height] of (viewport==='desktop'?[['desktop',1440,900]]:[['tablet',1024,768]])){
  const ctx=await browser.newContext({viewport:{width,height}}),page=await ctx.newPage()
  page.on('dialog',dialog=>dialog.accept())
  await page.goto(base,{waitUntil:'domcontentloaded'})
  await page.getByRole('button',{name:'Enter as Teacher'}).click()
  await page.waitForURL('**/teacher**')
  await page.goto(base+'/teacher/display',{waitUntil:'domcontentloaded'})
  await page.getByRole('heading',{name:'Morning Setup',exact:true}).first().waitFor()
  const shot=async label=>page.screenshot({path:`${out}/${name}-${label}.png`,fullPage:true})
  await shot('dashboard')
  await page.locator('details.school-day > summary').click()
  await shot('schedule')
  await page.getByText('Curriculum progress and pacing controls',{exact:true}).click()
  await shot('pacing')
  const eight=page.locator('#prepare-8th')
  await eight.locator('input[type=checkbox]').check()
  await eight.getByText('Edit lesson and choose how to save',{exact:true}).click()
  await eight.getByLabel('Expected answer · private').fill('Fictional example answer')
  await shot('lesson-editor')
  const seven=page.locator('#prepare-7th'),select=seven.getByLabel('Instructional day')
  const choice=await select.inputValue()
  if(!choice)throw Error('No fictional seventh-grade lesson selected')
  await select.selectOption('')
  await page.getByRole('button',{name:'Confirm All Lessons'}).click()
  await page.getByText('Choose a valid lesson before confirming.').waitFor()
  const confirmation=page.getByRole('region',{name:'Morning lesson confirmation'})
  await confirmation.locator('p').filter({hasText:'6th: Confirmed.'}).waitFor()
  await confirmation.locator('p').filter({hasText:'8th: Confirmed.'}).waitFor()
  await shot('partial-failure')
  await select.selectOption(choice)
  await page.getByRole('button',{name:'Confirm All Lessons'}).click()
  await confirmation.locator('p').filter({hasText:'6th: Already confirmed.'}).waitFor()
  await confirmation.locator('p').filter({hasText:'7th: Confirmed.'}).waitFor()
  await confirmation.locator('p').filter({hasText:'8th: Already confirmed.'}).waitFor()
  await shot('confirmed')
  await page.locator('details.school-day select').selectOption('none')
  await shot('closure-controls')
  await ctx.close()
 }
} finally {await browser.close()}
