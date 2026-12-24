/** Friday grading in one real browser session (seed: seed-morning-fixtures.ts; fictional data only):
 *  policy -> choose week -> download workbook -> (Gemini's answer is written here by hand) -> validate -> import -> approve -> approve week.
 *  Also proves that the workbook and prompt carry no student name and that the browser contacts no other site.
 *  QA_ENGINE=chromium|webkit, QA_VIEWPORT=portrait|landscape|desktop. WebKit needs QA_BASE=https://127.0.0.1:3443. */
import {chromium,webkit} from 'playwright'
import {execFileSync} from 'node:child_process'
import {mkdirSync,readFileSync} from 'node:fs'
const engine=process.env.QA_ENGINE??'chromium',viewport=process.env.QA_VIEWPORT??'desktop',base=process.env.QA_BASE??'http://127.0.0.1:3097'
if(!/^https?:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base))throw Error('Local servers only')
const [studentId,realName]=JSON.parse(readFileSync('qa-artifacts/morning-setup/private-sentinels.json','utf8')),out='qa-artifacts/weekly-grading';mkdirSync(out,{recursive:true})
const size={portrait:{width:768,height:1024},landscape:{width:1024,height:768},desktop:{width:1440,height:900}}[viewport]
const browser=await({chromium,webkit})[engine].launch(),steps=[],ok=s=>{steps.push(s);console.log('✓',s)}
try{
 const ctx=await browser.newContext({viewport:size,ignoreHTTPSErrors:base.startsWith('https://'),acceptDownloads:true}),t=await ctx.newPage(),outside=[]
 t.setDefaultTimeout(30000);t.on('request',r=>{const u=r.url();if(/^https?:/.test(u)&&!u.startsWith(base))outside.push(u)})
 await t.goto(base,{waitUntil:'domcontentloaded'});await t.getByRole('button',{name:'Enter as Teacher'}).click();await t.waitForURL('**/teacher**')
 await t.goto(base+'/teacher/grading',{waitUntil:'domcontentloaded'})
 await t.waitForLoadState('networkidle',{timeout:10000}).catch(()=>{});const p=t.locator('section[aria-labelledby=policy-h]');await p.getByLabel('Name',{exact:true}).fill('Fictional Bell Work policy');await p.getByLabel('Daily points').fill('5')
 await p.getByLabel('Late work').selectOption({index:1});await p.getByLabel('Makeup work').selectOption({index:1});await p.getByLabel('Excused activities').selectOption('exclude from denominator')
 await p.getByLabel(/^Rubric \(shared/).fill('5: complete steps. 3: partly complete. 0: no answer.');await p.getByRole('button',{name:'Save policy'}).click();await t.getByText(/Fictional Bell Work policy · v1/).first().waitFor({state:'attached'}).catch(async()=>{throw Error('Policy not saved. Page says: '+(await t.getByRole('status').allInnerTexts()).join(' | ')+' name='+await p.getByLabel('Name',{exact:true}).inputValue())});ok('grading policy saved')
 await t.goto(base+'/teacher/grading/batches?grade=8th',{waitUntil:'domcontentloaded'})
 const make=t.getByRole('button',{name:'Create batch and download workbook'});await make.waitFor();if(!await make.isEnabled())throw Error('Cannot export: '+(await t.locator('.grading').innerText()).slice(0,900))
 const [file]=await Promise.all([t.waitForEvent('download'),make.click()]);const path=`${out}/workbook.xlsx`;await file.saveAs(path)
 const xml=execFileSync('python3',['-I','-c','import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);print("\\n".join(z.read(n).decode("utf8","ignore") for n in z.namelist()))',path],{encoding:'utf8',maxBuffer:5e7})
 const prompt=await t.getByLabel(/Paste it into your school-approved Gemini account/).inputValue()
 for(const [w,text] of [['workbook',xml],['prompt',prompt]])for(const secret of [studentId,realName])if(text.includes(secret))throw Error(`The ${w} contains student identity`)
 const ids=[...new Set(xml.match(/S\d{3}-\d{4}-\d\d-\d\d/g)??[])];if(!ids.length)throw Error('The workbook has no responses');ok(`workbook downloaded: ${ids.length} response(s), no student name or account ID`)
 await t.screenshot({path:`${out}/${engine}-${viewport}-downloaded.png`,fullPage:true})
 const batch=prompt.match(/export_batch_id (\S+?),/)[1],version=prompt.match(/grading_policy_version (\d+)/)[1],header=prompt.split('\n').find(l=>l.startsWith('export_batch_id,')).split(',')
 const row=(id,score)=>{const v={export_batch_id:batch,student_ref_id:id.slice(0,4),daily_response_id:id,response_revision:'1',grading_policy_version:version,maximum_points:'5',suggested_score:String(score),suggested_weekly_total:String(score)};return header.map(h=>v[h]??'').join(',')}
 const box=t.getByLabel(/^Paste Gemini's response/),validate=t.getByRole('button',{name:'Validate (nothing is saved)'})
 await box.fill([header.join(','),row(ids[0],9)].join('\n'));await validate.click();await t.getByText('Rejected rows').waitFor();if(await t.getByRole('button',{name:/^Import 0 provisional/}).isEnabled())throw Error('An impossible score can be imported');ok('a score above the maximum is rejected')
 await box.fill('RED-FLAG REPORT: nothing flagged.\n```csv\n'+[header.join(','),...ids.map(i=>row(i,4))].join('\n')+'\n```');await validate.click()
 const imp=t.getByRole('button',{name:`Import ${ids.length} provisional suggestions`});await imp.waitFor();await imp.click();await t.getByRole('status').filter({hasText:/suggest|import/i}).waitFor();ok('Gemini suggestions validated and imported as provisional')
 const approve=t.getByRole('button',{name:'Approve unflagged suggestions'});if(await approve.isEnabled())throw Error('Suggestions can be approved without confirming the review')
 await t.getByLabel(/I reviewed the unflagged suggestions/).check();await approve.click();await t.getByRole('status').filter({hasText:/approved/i}).waitFor();ok('approval needs the review checkbox')
 await t.screenshot({path:`${out}/${engine}-${viewport}-approved.png`,fullPage:true})
 await t.getByRole('link',{name:'7 · Review and approve Grade 8'}).click();await t.waitForURL(/\/teacher\/grading\?/);const name=t.getByRole('button',{name:realName}).first();await name.waitFor();await name.click()
 await t.getByRole('button',{name:'Approve week'}).first().click();await t.getByRole('status').filter({hasText:/week/i}).first().waitFor();ok('weekly grade approved by the teacher')
 await t.waitForLoadState('networkidle',{timeout:10000}).catch(()=>{});const canvas=()=>t.goto(base+'/teacher/grading/canvas',{waitUntil:'domcontentloaded'});await canvas().catch(e=>{if(!/interrupted by another navigation/.test(String(e)))throw e;return canvas()});await t.getByLabel('Canvas gradebook CSV').waitFor({state:'attached'});ok('Canvas export opens')
 const wide=await t.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(wide>1)throw Error('Sideways overflow '+wide)
 if(outside.length)throw Error('The browser contacted another site: '+[...new Set(outside)].join(', '));ok('no request left this server')
 console.log(`PASS ${engine} ${viewport}: ${steps.length} checks`)
}finally{await browser.close()}
