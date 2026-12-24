// Convergence end-to-end: a full fictional week, enrollment → Bell Work → grading → Gemini → Canvas → report. Local server, fictional data.
const { chromium, devices } = require('playwright')
const fs = require('fs')
const { execSync } = require('child_process')
// Usage: start a local server on :3414 against a fresh local database (d404conv: migrate + seed), then: node scripts/convergence-e2e.cjs
const B = process.env.E2E_BASE ?? 'http://localhost:3414', OUT = require('path').resolve(__dirname, '../docs/convergence') + '/', S = require('os').tmpdir() + '/'
fs.mkdirSync(OUT, { recursive: true })
const sql = q => execSync(`psql -h 127.0.0.1 -p 5499 -U postgres d404conv -tAc "${q.replace(/"/g, '\\"')}"`).toString().trim()
const log = [], errs = []
const wire = p => { p.on('pageerror', e => errs.push(`pageerror ${p.url()} ${e.message}`)); p.on('console', m => { if (m.type() === 'error' && !/Content Security Policy|Report Only/i.test(m.text())) errs.push(`console ${p.url()} ${m.text().slice(0, 160)}`) }); p.on('dialog', d => d.accept(d.type() === 'prompt' ? 'Fictional reason for verification' : undefined)) }
const overflow = p => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const CLS = sql("select id from classrooms where campaign_grade='8th' and period='1'")
const SEASON = sql("select id from seasons where status='active'")
const TODAY = sql("select to_char((now() at time zone 'America/Indiana/Indianapolis')::date,'YYYY-MM-DD')")
const step = async (name, fn) => { try { const r = await fn(); log.push([name, r ?? 'ok']) } catch (e) { log.push([name, 'FAILED: ' + e.message.split('\n')[0]]); throw e } }

async function asStudent(b, ctxOpts, userId) {
  const c = await b.newContext(ctxOpts); const p = await c.newPage(); wire(p)
  await p.goto(B); await p.locator('details.ld-all summary').click()
  await p.locator('select[aria-label="Demonstration crawler"]').selectOption(userId)
  await p.locator('details.ld-all form button').click(); await p.waitForURL('**/crawler**')
  return p
}

;(async () => {
  const b = await chromium.launch()
  const tc = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); const t = await tc.newPage(); wire(t)
  for (let i = 0; i < 40; i++) { try { await t.goto(B); break } catch { await new Promise(r => setTimeout(r, 1000)) } }
  await t.locator('button:has-text("Enter as Teacher")').click(); await t.waitForURL('**/teacher**')

  // 1. Enrollment: roster import of one new fictional student into 8th Grade Period 1.
  await step('1 roster import', async () => {
    fs.writeFileSync(S + 'conv-roster.csv', 'student_id,first_name,last_name,grade,period,school_email,canvas_user_id\n70011,Robin,Fictionale,8,1,,5500011\n')
    await t.goto(B + '/teacher/roster-import'); await t.waitForLoadState('networkidle')
    await t.setInputFiles('input[type=file]', S + 'conv-roster.csv')
    await t.locator('button:has-text("Preview import")').click(); await t.waitForSelector('[aria-label="Filter preview rows"]')
    await t.locator('label:has-text("I reviewed every row") input').check()
    await t.locator('button:has-text("Approve and import")').click(); await t.waitForSelector('.notice.ok')
    return sql("select s.real_name||' '||s.student_code||' canvas='||coalesce(sc.canvas_user_id,'-') from students s left join student_contacts sc on sc.student_id=s.user_id where s.student_code='NEMS-70011'")
  })
  const ROBIN = sql("select user_id from students where student_code='NEMS-70011'")
  const AVERY = sql("select user_id from students where crawler_name='QuantumOtter42'")
  const BLAKE = sql("select user_id from students where crawler_name='LadyPanda45'")
  sql(`update students set student_code='NEMS-4401' where user_id='${AVERY}'`)
  sql(`insert into student_contacts(student_id, canvas_user_id) values ('${AVERY}','5504401') on conflict (student_id) do update set canvas_user_id=excluded.canvas_user_id`)

  // 2. Daily operations: import a template, save a draft, preview, publish display + Bell Work together.
  await step('2 publish display + Bell Work', async () => {
    const tpl = [{ grade: '8th', course: 'Computing Foundations', week: 5, lessonNumber: 14, instructionalDay: 1, title: 'Fictional: Loops in everyday life', cfuLessonId: null,
      body: { bellWork: 'Describe one thing you repeat every day and how a loop could describe it.', gradingGuidance: 'PRIVATE: look for a repeated action and a stopping condition.' } }]
    await t.goto(B + '/teacher/lessons?c=' + CLS); await t.waitForLoadState('networkidle')
    await t.locator('summary:has-text("Bulk import")').click()
    await t.locator('textarea[aria-label="Lesson import JSON"]').fill(JSON.stringify(tpl))
    await t.locator('button:has-text("Import templates")').click(); await t.waitForTimeout(1500); await t.reload(); await t.waitForLoadState('networkidle')
    const opt = await t.locator('label:has-text("Reusable template") select option', { hasText: 'Fictional: Loops' }).first().getAttribute('value')
    await t.locator('label:has-text("Reusable template") select').selectOption(opt)
    await t.locator('button:has-text("Save classroom draft")').click(); await t.waitForTimeout(1500)
    await t.locator('button:has-text("Preview saved draft")').click()
    await t.locator('label:has-text("Bell Work date") input').fill(TODAY)
    await t.locator('button:has-text("Publish display + Bell Work")').click(); await t.waitForTimeout(2000)
    await t.screenshot({ path: OUT + 'teacher-lessons-publish-desktop.png', fullPage: false })
    return sql(`select count(*)||' session(s), roster '||(select count(*) from bell_roster r join bell_sessions s on s.id=r.session_id where s.classroom_id='${CLS}') from bell_sessions where classroom_id='${CLS}'`)
  })
  const SESSION = sql(`select id from bell_sessions where classroom_id='${CLS}' order by created_at desc limit 1`)
  // Open the window around "now" (the real period-1 bell may be hours away from this test run).
  sql(`update bell_sessions set opens_at=now()-interval '5 minutes',deadline=now()+interval '30 minutes',closes_at=now()+interval '50 minutes' where id='${SESSION}'`)
  sql(`update bell_roster set deadline=now()+interval '30 minutes',closes_at=now()+interval '50 minutes' where session_id='${SESSION}'`)
  log.push(['robin on roster (late-enrolled before publish)', sql(`select count(*) from bell_roster where session_id='${SESSION}' and student_id='${ROBIN}'`)])

  // 3. Students submit on desktop and iPad; one revises.
  await step('3 student submissions', async () => {
    const a = await asStudent(b, { viewport: { width: 1440, height: 900 } }, AVERY)
    await a.waitForSelector('section[aria-label="Daily Bell Work"]')
    await a.locator('section[aria-label="Daily Bell Work"] textarea').fill('I brush my teeth every morning. A loop would repeat "brush one tooth" until every tooth is clean.')
    await a.locator('button:has-text("Submit Bell Work")').click(); await a.waitForSelector('text=Response saved.')
    await a.locator('section[aria-label="Daily Bell Work"] textarea').fill('I brush my teeth every morning. A loop repeats "brush one section" until all sections are clean, then stops.')
    await a.locator('button:has-text("Save revision")').click(); await a.waitForTimeout(1500)
    await a.locator('section[aria-label="Daily Bell Work"]').screenshot({ path: OUT + 'student-bellwork-desktop.png' })
    const r = await asStudent(b, { ...devices['iPad Pro 11'] }, ROBIN)
    await r.waitForSelector('section[aria-label="Daily Bell Work"]')
    await r.locator('section[aria-label="Daily Bell Work"] textarea').fill('Every school day I walk the same hallway. Walk, check the room number, repeat until I reach class.')
    await r.locator('button:has-text("Submit Bell Work")').click(); await r.waitForSelector('text=Response saved.')
    log.push(['ipad student overflow', String(await overflow(r))])
    await r.screenshot({ path: OUT + 'student-bellwork-ipad.png' })
    return sql(`select string_agg(status||' rev'||revision, ', ') from bell_responses where session_id='${SESSION}'`)
  })

  // 4. Live view, then the window closes (Blake never submitted → missing).
  await step('4 live Bell Work + close', async () => {
    await t.goto(B + '/teacher/bell-work?c=' + CLS); await t.waitForLoadState('networkidle')
    await t.screenshot({ path: OUT + 'teacher-bellwork-live-desktop.png' })
    sql(`update bell_sessions set opens_at=now()-interval '3 hours',deadline=now()-interval '2 hours',closes_at=now()-interval '1 hour' where id='${SESSION}'`)
    sql(`update bell_roster set deadline=now()-interval '2 hours',closes_at=now()-interval '1 hour' where session_id='${SESSION}'`)
    return 'closed'
  })

  // 5. Weekly Grading Center: create a policy, approve daily + weekly for Avery.
  await step('5 grading center', async () => {
    await t.goto(B + `/teacher/grading?c=${CLS}&week=5`); await t.waitForLoadState('networkidle')
    const pol = t.locator('section[aria-labelledby="policy-h"]')
    await pol.locator('label:has-text("Name") input').first().fill('Fictional Bell Work policy')
    await pol.locator('label:has-text("Daily points") input').fill('2')
    await pol.locator('label:has-text("Late work") select').selectOption('percent of daily')
    await pol.locator('label:has-text("Late value") input').fill('50')
    await pol.locator('label:has-text("Makeup work") select').selectOption('full credit')
    await pol.locator('label:has-text("Excused activities") select').selectOption('exclude from denominator')
    await pol.locator('label:has-text("Rubric (shared") textarea').fill('2 = complete, on-topic answer with an example. 1 = partial. 0 = no meaningful attempt.')
    await t.locator('button:has-text("Save policy")').click(); await t.waitForTimeout(2000)
    await t.goto(B + `/teacher/grading?c=${CLS}&week=5`); await t.waitForLoadState('networkidle')
    await t.screenshot({ path: OUT + 'teacher-grading-desktop.png', fullPage: false })
    await t.locator('button.linkish', { hasText: 'Avery Yarrowby' }).click()
    await t.locator('label:has-text("Points (0–2)") input').first().fill('2')
    await t.locator('button:has-text("Approve")').first().click(); await t.waitForTimeout(1500)
    await t.locator('label:has-text("Weekly points") input').first().fill('2')
    await t.locator('button:has-text("Approve week")').first().click(); await t.waitForTimeout(1500)
    await t.screenshot({ path: OUT + 'teacher-grading-approved-desktop.png', fullPage: false })
    return sql(`select 'daily='||(select count(*) from bell_evaluations)||' weekly='||(select string_agg(completion||' '||points||'/'||max_points, ',') from bell_week_grades)`)
  })

  // 6. Gemini workbook export.
  await step('6 gemini export', async () => {
    await t.goto(B + `/teacher/grading/batches?c=${CLS}&week=5`); await t.waitForLoadState('networkidle')
    const wk = t.locator('label:has-text("Instructional week") select'); if (await wk.count()) await wk.selectOption('5')
    const btn = t.locator('button:has-text("Create batch and download workbook")')
    log.push(['export button disabled', String(await btn.isDisabled())])
    const dl = t.waitForEvent('download', { timeout: 15000 }).catch(e => null)
    await btn.click()
    const d = await dl
    if (!d) { await t.screenshot({ path: S + 'export-debug.png', fullPage: true }); throw new Error('no download; notices: ' + (await t.locator('.notice, [role=status], [role=alert]').allInnerTexts()).join(' | ')) } const path = S + 'conv-' + d.suggestedFilename(); await d.saveAs(path)
    const buf = fs.readFileSync(path)
    const names = execSync(`python3 -c "import zipfile,sys;z=zipfile.ZipFile('${path}');print(','.join(n for n in z.namelist() if 'sheet' in n and n.endswith('.xml')))"`).toString().trim()
    const leak = execSync(`python3 -c "import zipfile;z=zipfile.ZipFile('${path}');print(any(b'Avery' in z.read(n) or b'Yarrowby' in z.read(n) for n in z.namelist()))"`).toString().trim()
    await t.screenshot({ path: OUT + 'teacher-gemini-export-desktop.png' })
    return `${d.suggestedFilename()} ${buf.length}B zip=${buf.subarray(0, 2).toString() === 'PK'} sheets=${names.split(',').length} student-name-in-workbook=${leak}`
  })

  // 7. Canvas export preview from a fictional gradebook template.
  await step('7 canvas preview', async () => {
    fs.writeFileSync(S + 'conv-canvas.csv', 'Student,ID,SIS User ID,SIS Login ID,Section,Bell Work Week 5 (88001)\n    Points Possible,,,,,2\n"Yarrowby, Avery",5504401,NEMS-4401,,8th P1,\n"Fictionale, Robin",5500011,NEMS-70011,,8th P1,\n"Unknown, Person",999,NEMS-9999,,8th P1,\n')
    await t.goto(B + '/teacher/grading/canvas'); await t.waitForLoadState('networkidle')
    await t.setInputFiles('input[type=file]', S + 'conv-canvas.csv'); await t.waitForTimeout(1500)
    const colSel = t.locator('label:has-text("Assignment column") select')
    await t.waitForFunction(() => [...document.querySelectorAll('option')].some(o => o.textContent.includes('88001')))
    const label = (await colSel.locator('option', { hasText: '88001' }).first().textContent()).trim()
    await colSel.selectOption({ label })
    await t.locator('label:has-text("Instructional week") select').selectOption('5')
    await t.locator('button:has-text("Preview changes")').click(); await t.waitForTimeout(2500)
    const dl = t.waitForEvent('download', { timeout: 15000 }).catch(() => null)
    await t.locator('button:has-text("Download Canvas CSV")').click()
    const d = await dl
    if (d) { await d.saveAs(S + 'conv-canvas-out.csv'); log.push(['canvas output', fs.readFileSync(S + 'conv-canvas-out.csv', 'utf8').trim().split('\n').join(' ⏎ ')]) }
    log.push(['canvas published to Canvas?', 'no (download only)'])
    await t.screenshot({ path: OUT + 'teacher-canvas-preview-desktop.png', fullPage: true })
    return (await t.locator('main').innerText()).match(/(update|unmatched|no approved grade)[^\n]{0,40}/gi)?.slice(0, 6).join(' | ') ?? 'no status text'
  })

  // 8. Student history + family report (preview, PDF, CSV).
  await step('8 history + family report', async () => {
    await t.goto(B + '/teacher/student/' + AVERY); await t.waitForSelector('h2:has-text("Bell Work history")')
    await t.locator('section:has(h2:has-text("Bell Work history"))').screenshot({ path: OUT + 'teacher-student-bellwork-history.png' })
    const q = `c=${CLS}&type=combined&range=week&season=${SEASON}&n=5&students=${AVERY},${ROBIN}`
    await t.goto(B + '/teacher/reports?' + q); await t.waitForSelector('.report-doc')
    await t.screenshot({ path: OUT + 'teacher-report-preview-desktop.png', fullPage: true })
    const text = await t.locator('.report-doc').first().innerText()
    const leaks = ['PRIVATE', 'Blake', 'Wobblesworth', 'Fictionale'].filter(w => text.includes(w))
    await t.emulateMedia({ media: 'print' }); await t.screenshot({ path: OUT + 'teacher-report-print.png' }); await t.emulateMedia({ media: 'screen' })
    const pdf = await t.request.get(B + `/teacher/reports/download?${q}&format=pdf`)
    const one = await t.request.get(B + `/teacher/reports/download?c=${CLS}&type=combined&range=week&season=${SEASON}&n=5&students=${AVERY}&format=pdf`)
    const csv = await t.request.get(B + `/teacher/reports/download?c=${CLS}&type=detailed&range=week&season=${SEASON}&n=5&students=${AVERY}&format=csv`)
    const ob = await one.body(); fs.writeFileSync(OUT + 'sample-family-report.pdf', ob)
    return `report1 leaks=[${leaks}] revised=${text.includes('until all sections are clean')} · multi ${pdf.headers()['content-type']} · single ${one.headers()['content-type']} ${ob.subarray(0, 5)} ${ob.length}B · csv ${(await csv.text()).split('\n').length - 1} rows · audit ${sql("select count(*) from audit_log where action='report.export'")}`
  })

  // 9. Authorization spot checks: a student cannot reach teacher reports or downloads.
  await step('9 authorization', async () => {
    const a = await asStudent(b, { viewport: { width: 1280, height: 800 } }, AVERY)
    const r1 = await a.request.get(B + `/teacher/reports/download?students=${AVERY}&range=quarter&season=${SEASON}`, { maxRedirects: 0 })
    await a.goto(B + '/teacher/grading'); const url = a.url()
    return `student download=${r1.status()} grading page → ${url.replace(B, '')}`
  })

  // 10. Security page + iPad teacher overflow.
  await step('10 security + iPad teacher', async () => {
    await t.goto(B + '/teacher/security?c=' + CLS); await t.waitForLoadState('networkidle')
    await t.screenshot({ path: OUT + 'teacher-security-desktop.png' })
    const ic = await b.newContext({ ...devices['iPad Pro 11'] }); const ip = await ic.newPage(); wire(ip)
    await ip.goto(B); await ip.locator('button:has-text("Enter as Teacher")').click(); await ip.waitForURL('**/teacher**')
    const o = []
    for (const [n, path] of [['grading', `/teacher/grading?c=${CLS}&week=5`], ['reports', `/teacher/reports?c=${CLS}&type=weekly&range=week&season=${SEASON}&n=5&students=${AVERY}`], ['bellwork', '/teacher/bell-work?c=' + CLS], ['security', '/teacher/security'], ['export', '/teacher/grading/batches'], ['canvas', '/teacher/grading/canvas']]) {
      await ip.goto(B + path); await ip.waitForLoadState('networkidle'); o.push(`${n}:${await overflow(ip)}`)
      if (['grading', 'reports'].includes(n)) await ip.screenshot({ path: OUT + `teacher-${n}-ipad.png` })
    }
    return o.join(' ')
  })

  await b.close()
  for (const [k, v] of log) console.log(`${k}: ${v}`)
  console.log('errors:', errs.length ? errs.join('\n  ') : 'none')
})().catch(async e => { for (const [k, v] of log) console.log(`${k}: ${v}`); console.log('errors:', errs.join('\n  ')); console.error('ABORT', e.message.split('\n').slice(0, 3).join(' ')); process.exit(1) })
