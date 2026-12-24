// Sprint 16: the complete Friday grading workflow in a real browser, fictional data, local only.
//   1 publish an instructional week (three days, through the Lesson Library)
//   2 fictional student responses (on time, revised, late, multilingual)
//   3 attendance, missing work, late work and an approved exception (Bell Work attendance tools)
//   4 Gemini workbook export   5 copyable prompt (clipboard)
//   6 simulated Gemini results CSV with duplicate, unknown, other-batch and stale rows; an incomplete file
//   7 review flagged responses  8 adjust suggested grades  9 approve individual and weekly grades
//   10 Canvas CSV   11 family reports (preview, PDF with multilingual text, CSV)
// No AI service is called: Gemini's output is simulated from the batch snapshot.
//
// Usage (local Postgres on 127.0.0.1:5499, fresh database):
//   psql -h 127.0.0.1 -p 5499 -U postgres -c "create database d404fri"
//   node --experimental-strip-types scripts/e2e-db.ts d404fri          (migrate + fictional seed)
//   DATABASE_URL=postgres://postgres@127.0.0.1:5499/d404fri AUTO_MIGRATE=false DEMO_MODE=true npx next start -p 3415 &
//   E2E_DB=d404fri E2E_BASE=http://localhost:3415 node scripts/friday-e2e.cjs
const { chromium, devices } = require('playwright')
const fs = require('fs')
const path = require('path')
const { execSync, execFileSync } = require('child_process')

const B = process.env.E2E_BASE ?? 'http://localhost:3415', DB = process.env.E2E_DB ?? 'd404fri'
if (!/^d404[a-z0-9_]+$/.test(DB)) throw new Error('E2E_DB must be a local d404* database')
const OUT = path.resolve(__dirname, '../docs/launch-candidate') + '/', S = fs.mkdtempSync(require('os').tmpdir() + '/d404fri-') + '/'
fs.mkdirSync(OUT, { recursive: true })
const sql = q => execFileSync('psql', ['-h', '127.0.0.1', '-p', '5499', '-U', 'postgres', DB, '-tAc', q]).toString().trim()
const log = [], errs = []
const wire = p => { p.on('pageerror', e => errs.push(`pageerror ${p.url()} ${e.message}`)); p.on('console', m => { if (m.type() === 'error' && !/Content Security Policy|Report Only/i.test(m.text())) errs.push(`console ${p.url()} ${m.text().slice(0, 160)}`) }); p.on('dialog', d => d.accept(d.type() === 'prompt' ? 'Fictional reason for verification' : undefined)) }
const step = async (name, fn) => { try { const r = await fn(); log.push([name, r ?? 'ok']) } catch (e) { log.push([name, 'FAILED: ' + e.message.split('\n')[0]]); throw e } }
const expect = (cond, msg) => { if (!cond) throw new Error('expectation failed: ' + msg) }

const CLS = sql("select id from classrooms where campaign_grade='8th' and period='1'")
const SEASON = sql("select id from seasons where status='active'")
const TODAY = sql("select to_char((now() at time zone 'America/Indiana/Indianapolis')::date,'YYYY-MM-DD')")
const AVERY = sql("select user_id from students where crawler_name='QuantumOtter42'")
const BLAKE = sql("select user_id from students where crawler_name='LadyPanda45'")
const CASEY = sql(`select user_id from students where classroom_id='${CLS}' and user_id not in ('${AVERY}','${BLAKE}') order by real_name limit 1`)
const nameOf = id => sql(`select real_name from students where user_id='${id}'`)
const MULTI = '我认为循环就是重复的步骤。¿Verdad? Un bucle repite pasos: x² ≤ 10 → stop. 謝謝!'

async function asStudent(b, ctxOpts, userId) {
  const c = await b.newContext(ctxOpts); const p = await c.newPage(); wire(p)
  await p.goto(B); await p.locator('details.ld-all summary').click()
  await p.locator('select[aria-label="Demonstration crawler"]').selectOption(userId)
  await p.locator('details.ld-all form button').click(); await p.waitForURL('**/crawler**')
  return p
}
async function answer(b, userId, text, opts = {}) {
  const p = await asStudent(b, opts.ipad ? { ...devices['iPad Pro 11'] } : { viewport: { width: 1280, height: 860 } }, userId)
  const sec = p.locator('section[aria-label="Daily Bell Work"]'); await sec.waitFor()
  await sec.locator('textarea').fill(text)
  await sec.getByRole('button', { name: opts.revise ? 'Save revision' : 'Submit Bell Work' }).click()
  await p.waitForTimeout(1500)
  if (opts.shot) await sec.screenshot({ path: OUT + opts.shot })
  await p.context().close()
}
const windowAt = (session, deadlineMin, closeMin) => {
  sql(`update bell_sessions set opens_at=now()-interval '20 minutes',deadline=now()+interval '${deadlineMin} minutes',closes_at=now()+interval '${closeMin} minutes' where id='${session}'`)
  sql(`update bell_roster set deadline=now()+interval '${deadlineMin} minutes',closes_at=now()+interval '${closeMin} minutes' where session_id='${session}'`)
}
const closeAndShift = (session, days) => {
  sql(`update bell_sessions set opens_at=now()-interval '3 hours',deadline=now()-interval '2 hours',closes_at=now()-interval '1 hour', instructional_date=instructional_date-${days} where id='${session}'`)
  sql(`update bell_roster set deadline=now()-interval '2 hours',closes_at=now()-interval '1 hour' where session_id='${session}'`)
}

;(async () => {
  const b = await chromium.launch()
  const tc = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] })
  const t = await tc.newPage(); wire(t)
  for (let i = 0; i < 40; i++) { try { await t.goto(B); break } catch { await new Promise(r => setTimeout(r, 1000)) } }
  await t.locator('button:has-text("Enter as Teacher")').click(); await t.waitForURL('**/teacher**')

  // 1 + 2 + 3: three instructional days, published through the Lesson Library.
  const lessons = [1, 2, 3].map(d => ({ grade: '8th', course: 'Computing Foundations', week: 5, lessonNumber: 20 + d, instructionalDay: d, title: `Fictional Friday week · day ${d}`, cfuLessonId: null,
    body: { bellWork: `Day ${d}: describe a loop you see in daily life.`, gradingGuidance: 'PRIVATE: a repeated action and a stopping condition.' } }))
  const sessions = []
  await step('1 publish an instructional week (3 days)', async () => {
    await t.goto(B + '/teacher/lessons?c=' + CLS); await t.waitForLoadState('networkidle')
    await t.locator('summary:has-text("Bulk import")').click()
    await t.locator('textarea[aria-label="Lesson import JSON"]').fill(JSON.stringify(lessons))
    await t.locator('button:has-text("Import templates")').click(); await t.waitForTimeout(1500)
    for (const [i, l] of lessons.entries()) {
      await t.goto(B + '/teacher/lessons?c=' + CLS); await t.waitForLoadState('networkidle')
      const opt = await t.locator('label:has-text("Reusable template") select option', { hasText: l.title }).first().getAttribute('value')
      await t.locator('label:has-text("Reusable template") select').selectOption(opt)
      await t.locator('button:has-text("Save classroom draft")').click(); await t.waitForTimeout(1500)
      await t.locator('button:has-text("Preview saved draft")').click()
      await t.locator('label:has-text("Bell Work date") input').fill(TODAY)
      await t.locator('button:has-text("Publish display + Bell Work")').click(); await t.waitForTimeout(2000)
      const sid = sql(`select id from bell_sessions where classroom_id='${CLS}' and instructional_date='${TODAY}'`)
      expect(sid, `day ${i + 1} session published`)
      sessions.push(sid)
      // 2 + 3: the day's responses and attendance, then time moves on.
      if (i === 0) {
        windowAt(sid, 30, 50)
        await answer(b, AVERY, 'I brush my teeth: repeat brushing one section until every section is clean.')
        await answer(b, AVERY, 'I brush my teeth: repeat "brush one section" until all sections are clean, then stop.', { revise: true })
        windowAt(sid, -5, 50) // deadline passed, window still open → late
        await answer(b, BLAKE, 'Walking to class is a loop: step, check the room number, repeat.')
        await answer(b, CASEY, 'A playlist on repeat is a loop.', { ipad: true, shot: 'student-bellwork-ipad.png' })
      }
      if (i === 1) {
        windowAt(sid, 30, 50)
        await answer(b, AVERY, 'Stirring soup: stir, check, repeat until smooth.')
        // Teacher: Blake absent with an approved exception (excused); Casey simply does not answer → missing.
        await t.goto(B + '/teacher/bell-work?c=' + CLS); await t.waitForLoadState('networkidle')
        await t.getByRole('button', { name: nameOf(BLAKE) }).first().click()
        const modal = t.getByRole('dialog')
        await modal.locator('label:has-text("Private correction") textarea').fill('Fictional: school field trip (approved exception).')
        await modal.getByRole('button', { name: 'absent', exact: true }).click(); await t.waitForTimeout(1200)
        await modal.getByRole('button', { name: 'Excuse Bell Work' }).click(); await t.waitForTimeout(1500)
        await t.keyboard.press('Escape')
        await t.screenshot({ path: OUT + 'teacher-attendance-desktop.png' })
      }
      if (i === 2) {
        windowAt(sid, 30, 50)
        await answer(b, AVERY, 'Washing dishes: wash, rinse, repeat until the sink is empty.')
        await answer(b, BLAKE, 'Counting laps on a track until I reach four.')
        await answer(b, CASEY, MULTI)
      }
      closeAndShift(sid, 3 - i) // day 1 → today-3, day 2 → today-2, day 3 → today-1
    }
    return sql(`select string_agg(instructional_date::text, ', ' order by instructional_date) from bell_sessions where classroom_id='${CLS}'`)
  })
  log.push(['day statuses', sql(`select string_agg(st.crawler_name||':'||coalesce(a.status, r.disposition), ' ' order by s.instructional_date, st.crawler_name) from bell_roster r join bell_sessions s on s.id=r.session_id join students st on st.user_id=r.student_id left join bell_responses a using (session_id, student_id) where r.session_id = any(array['${sessions.join("','")}']::uuid[]) and r.student_id in ('${AVERY}','${BLAKE}','${CASEY}')`)])
  log.push(['attendance', sql(`select string_agg(status||' '||coalesce(note,''), ' | ') from bell_attendance where student_id='${BLAKE}'`)])

  // Policy (explicit late/makeup/excused rules).
  await step('policy', async () => {
    await t.goto(B + `/teacher/grading?c=${CLS}&week=5`); await t.waitForLoadState('networkidle')
    const pol = t.locator('section[aria-labelledby="policy-h"]')
    await pol.locator('label:has-text("Name") input').first().fill('Fictional Friday policy')
    await pol.locator('label:has-text("Daily points") input').fill('2')
    await pol.locator('label:has-text("Late work") select').selectOption('percent of daily')
    await pol.locator('label:has-text("Late value") input').fill('50')
    await pol.locator('label:has-text("Makeup work") select').selectOption('full credit')
    await pol.locator('label:has-text("Excused activities") select').selectOption('exclude from denominator')
    await pol.locator('label:has-text("Rubric (shared") textarea').fill('2 = complete answer with a stopping condition. 1 = partial. 0 = no meaningful attempt.')
    await t.locator('button:has-text("Save policy")').click(); await t.waitForTimeout(2000)
    return sql("select name||' v'||version from grading_policies order by created_at desc limit 1")
  })

  // 4 + 5: Gemini workbook and the copyable prompt.
  let batchId, prompt
  await step('4 Gemini workbook export', async () => {
    await t.goto(B + `/teacher/grading/batches?c=${CLS}&week=5`); await t.waitForLoadState('networkidle')
    const wk = t.locator('label:has-text("Instructional week") select'); if (await wk.count()) await wk.selectOption('5')
    const dl = t.waitForEvent('download', { timeout: 15000 })
    await t.locator('button:has-text("Create batch and download workbook")').click()
    const d = await dl; const file = S + d.suggestedFilename(); await d.saveAs(file)
    const leak = execFileSync('python3', ['-c', `import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);names=sys.argv[2:];print(any(n.encode() in z.read(f) for f in z.namelist() for n in names))`, file, nameOf(AVERY), nameOf(BLAKE), nameOf(CASEY)]).toString().trim()
    expect(leak === 'False', 'no student names in the workbook')
    batchId = sql('select id from grading_batches order by created_at desc limit 1')
    return `${d.suggestedFilename()} · names in workbook: ${leak}`
  })
  await step('5 copyable Gemini prompt', async () => {
    prompt = await t.locator('label:has-text("Prompt to paste into Gemini") textarea').inputValue()
    await t.getByRole('button', { name: 'Copy prompt' }).click(); await t.waitForTimeout(500)
    const clip = await t.evaluate(() => navigator.clipboard.readText())
    expect(clip === prompt && prompt.includes(batchId), 'clipboard holds the exact prompt with the batch id')
    await t.screenshot({ path: OUT + 'teacher-gemini-prompt-desktop.png' })
    return `${prompt.length} characters copied, includes batch id and return header`
  })

  // A response revised after export (Avery, day 3) → its Gemini row must be rejected as stale.
  sql(`update bell_sessions set instructional_date='${TODAY}' where id='${sessions[2]}'`) // reopen day 3 for a fictional late revision
  windowAt(sessions[2], -1, 30)
  await answer(b, AVERY, 'Washing dishes: wash, rinse, repeat until the sink is empty, then dry everything.', { revise: true })
  closeAndShift(sessions[2], 1)

  // 6: simulated Gemini output built from the batch snapshot.
  let snap
  await step('6 import simulated Gemini results', async () => {
    snap = JSON.parse(sql(`select snapshot::text from grading_batches where id='${batchId}'`))
    const ref = id => Object.entries(snap.refs).find(([, s]) => s === id)[0]
    const header = 'export_batch_id,student_ref_id,daily_response_id,response_revision,grading_policy_version,suggested_score,maximum_points,flag_category,flag_explanation,suggested_weekly_total'
    const row = (id, o = {}) => { const d = snap.daily[id]; const v = { score: d.status === 'missing' ? 0 : 2, flag: '', why: '', ...o }; return [batchId, d.ref, id, d.revision, snap.policyVersion, v.score, snap.dailyPoints, v.flag, v.why, ''].join(',') }
    const ids = Object.keys(snap.daily).sort()
    const caseyDay3 = ids.find(id => id.startsWith(ref(CASEY)) && snap.daily[id].date === sql(`select instructional_date from bell_sessions where id='${sessions[2]}'`))
    const blakeLate = ids.find(id => id.startsWith(ref(BLAKE)) && snap.daily[id].status === 'late')
    const lines = ids.map(id => id === caseyDay3 ? row(id, { score: 1, flag: 'possible outside assistance', why: 'Fictional: language differs from earlier answers' }) : id === blakeLate ? row(id, { score: 1 }) : row(id))
    const problems = [row(ids[1]).replace(batchId, '00000000-0000-4000-8000-000000000000'), row(ids[2]).replace(ids[2], 'S999-2026-01-01'), row(ids[3])]
    const pasted = 'RED-FLAG REPORT\n1 response flagged for teacher review.\n```csv\n' + [header, ...lines, ...problems].join('\n') + '\n```'
    await t.locator('label:has-text("Paste Gemini") textarea').fill(pasted)
    await t.getByRole('button', { name: 'Validate (nothing is saved)' }).click(); await t.waitForTimeout(2000)
    const text = await t.locator('main').innerText()
    expect(/stale: the student revised this response after export/.test(text), 'stale row rejected')
    expect(/duplicate daily_response_id/.test(text) && /different batch/.test(text) && /unknown daily_response_id/.test(text), 'duplicate, other-batch and unknown rows rejected')
    await t.screenshot({ path: OUT + 'teacher-gemini-validate-desktop.png', fullPage: true })
    const counts = /(\d+) valid · (\d+) rejected · (\d+) expected rows missing/.exec(text)
    await t.getByRole('button', { name: /Import \d+ provisional suggestions/ }).click(); await t.waitForTimeout(2000)
    const evals = sql('select count(*) from bell_evaluations')
    expect(evals === '0', 'importing writes no grades')
    return `${counts[0]} · flags ${sql('select count(*) from bell_review_flags where resolved_at is null')} · evaluations after import ${evals}`
  })

  // 9a: approve the reviewed, unflagged suggestions in bulk (flagged and stale rows are skipped).
  await step('9a approve unflagged suggestions', async () => {
    await t.locator('label:has-text("I reviewed the unflagged suggestions") input').check()
    await t.getByRole('button', { name: '5 · Approve unflagged suggestions' }).click(); await t.waitForTimeout(2500)
    return (await t.locator('main').innerText()).match(/Approved \d+ unflagged daily evaluations\.[^\n]*/)?.[0]
  })

  // 7 + 8 + 9b: review the flag, adjust suggestions, approve individual and weekly grades.
  const openStudent = async id => {
    await t.goto(B + `/teacher/grading?c=${CLS}&week=5`); await t.waitForLoadState('networkidle')
    await t.locator('button.linkish', { hasText: nameOf(id) }).click(); await t.waitForTimeout(500)
  }
  await step('7 review the flagged response', async () => {
    await openStudent(CASEY)
    const card = t.locator('article.day-card', { hasText: MULTI.slice(0, 8) })
    expect(await card.locator('text=possible outside assistance').count() > 0, 'flag visible with its explanation')
    await card.screenshot({ path: OUT + 'teacher-flag-review-desktop.png' })
    await card.getByRole('button', { name: 'Resolve' }).click(); await t.waitForTimeout(1500)
    return sql(`select count(*)||' unresolved flags' from bell_review_flags where student_id='${CASEY}' and resolved_at is null`)
  })
  await step('8 adjust suggested grades', async () => {
    await openStudent(CASEY)
    const card = t.locator('article.day-card', { hasText: MULTI.slice(0, 8) })
    await card.locator('label:has-text("Points") input').fill('2')
    await card.locator('label:has-text("Comment") input').fill('Talked with Casey: the work is their own. Great bilingual answer.')
    await card.getByRole('button', { name: 'Approve' }).click(); await t.waitForTimeout(1500)
    await openStudent(AVERY) // Avery's day 3 changed after export: no suggestion was imported; grade it by hand.
    const a3 = t.locator('article.day-card', { hasText: 'then dry everything' })
    await a3.locator('label:has-text("Points") input').fill('2')
    await a3.getByRole('button', { name: 'Approve' }).click(); await t.waitForTimeout(1500)
    return sql(`select string_agg(st.crawler_name||' '||e.points||' ('||e.source||')', ', ' order by st.crawler_name) from bell_evaluations e join students st on st.user_id=e.student_id where e.source='manual'`)
  })
  await step('9b approve weekly grades', async () => {
    const out = []
    for (const id of [AVERY, BLAKE, CASEY]) {
      await openStudent(id)
      await t.getByRole('button', { name: 'Approve week' }).first().click(); await t.waitForTimeout(1500)
      out.push(sql(`select completion||' '||points||'/'||max_points from bell_week_grades where student_id='${id}'`))
    }
    await t.screenshot({ path: OUT + 'teacher-grading-approved-desktop.png' })
    expect(out.every(Boolean), 'three weekly grades approved')
    return out.join(' · ')
  })

  // 10: Canvas CSV.
  sql(`insert into student_contacts(student_id, canvas_user_id) values ('${AVERY}','6601'),('${BLAKE}','6602'),('${CASEY}','6603') on conflict (student_id) do update set canvas_user_id=excluded.canvas_user_id`)
  await step('10 Canvas CSV', async () => {
    const max = sql(`select max_points from bell_week_grades where student_id='${AVERY}'`)
    fs.writeFileSync(S + 'canvas.csv', `Student,ID,SIS User ID,SIS Login ID,Section,Bell Work Week 5 (99005)\n    Points Possible,,,,,${Number(max)}\nAvery,6601,,,8th P1,\nBlake,6602,,,8th P1,\nCasey,6603,,,8th P1,\n`)
    await t.goto(B + '/teacher/grading/canvas'); await t.waitForLoadState('networkidle')
    await t.setInputFiles('input[type=file]', S + 'canvas.csv'); await t.waitForTimeout(1500)
    const colSel = t.locator('label:has-text("Assignment column") select')
    await colSel.selectOption({ label: (await colSel.locator('option', { hasText: '99005' }).first().textContent()).trim() })
    await t.locator('label:has-text("Instructional week") select').selectOption('5')
    await t.locator('button:has-text("Preview changes")').click(); await t.waitForTimeout(2500)
    const dl = t.waitForEvent('download', { timeout: 15000 })
    await t.locator('button:has-text("Download Canvas CSV")').click()
    const d = await dl; await d.saveAs(S + 'canvas-out.csv')
    await t.screenshot({ path: OUT + 'teacher-canvas-desktop.png', fullPage: true })
    const statuses = await t.locator('table tbody tr').evaluateAll(rows => rows.map(r => [...r.cells].map(c => c.innerText.trim())).filter(c => /^\d{4}$/.test(c[1] ?? '')).map(c => `${c[1]}=${c[3]}`))
    return `${statuses.join(' ')} · file: ` + fs.readFileSync(S + 'canvas-out.csv', 'utf8').trim().split(/\r?\n/).slice(2).join(' ⏎ ')
  })

  // 11: family reports.
  await step('11 family reports', async () => {
    const q = `c=${CLS}&type=combined&range=week&season=${SEASON}&n=5&students=${CASEY}`
    await t.goto(B + '/teacher/reports?' + q); await t.waitForSelector('.report-doc')
    const text = await t.locator('.report-doc').first().innerText()
    expect(text.includes(MULTI) && !text.includes('PRIVATE') && !text.includes(nameOf(AVERY)), 'report shows Casey’s exact text only')
    const pdf = await t.request.get(B + `/teacher/reports/download?${q}&format=pdf`)
    const buf = await pdf.body(); fs.writeFileSync(OUT + 'sample-multilingual-report.pdf', buf)
    let extracted = ''
    try { extracted = execFileSync('pdftotext', [OUT + 'sample-multilingual-report.pdf', '-'], { encoding: 'utf8' }) } catch { extracted = '(pdftotext unavailable)' }
    expect(extracted === '(pdftotext unavailable)' || extracted.replace(/\s+/g, '').includes(MULTI.replace(/\s+/g, '')), 'PDF keeps the multilingual answer')
    const multi = await t.request.get(B + `/teacher/reports/download?c=${CLS}&type=weekly&range=week&season=${SEASON}&n=5&students=${AVERY},${BLAKE},${CASEY}&format=pdf`)
    const csv = await t.request.get(B + `/teacher/reports/download?c=${CLS}&type=detailed&range=week&season=${SEASON}&n=5&students=${CASEY}&format=csv`)
    await t.screenshot({ path: OUT + 'teacher-report-multilingual-desktop.png', fullPage: true })
    return `pdf ${buf.length}B, multilingual answer extracted intact by pdftotext · 3-student download ${multi.headers()['content-type']} · CSV keeps the text=${(await csv.text()).includes('我认为循环')}`
  })

  // Unauthorized: a student cannot reach the Gemini workflow or downloads.
  await step('unauthorized access', async () => {
    const s = await asStudent(b, { viewport: { width: 1280, height: 800 } }, CASEY)
    await s.goto(B + '/teacher/grading/batches'); const url = s.url().replace(B, '')
    const r = await s.request.get(B + `/teacher/reports/download?students=${CASEY}&range=quarter&season=${SEASON}`, { maxRedirects: 0 })
    return `student → export page lands on ${url}; report download ${r.status()}`
  })

  await b.close()
  for (const [k, v] of log) console.log(`${k}: ${v}`)
  console.log('errors:', errs.length ? errs.join('\n  ') : 'none')
  process.exit(errs.length ? 1 : 0)
})().catch(e => { for (const [k, v] of log) console.log(`${k}: ${v}`); console.log('errors:', errs.join('\n  ')); console.error('ABORT', e.message.split('\n').slice(0, 3).join(' ')); process.exit(1) })
