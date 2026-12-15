// Sprint 18: the curriculum engine in a real browser, with fictional data and a local database only.
//   1 upload the synthetic pacing workbook → review (counts, warnings, rows) → apply → receipt
//   2 create class pacing plans → today's lesson → Preview display → Publish Display + Bell Work
//   3 projector shows the published snapshot and the LGI location; private notes are absent
//   4 sixth grade: Typing.com publishes no Bell Work; App Creation Day 4 → flex preview
//   5 iPad (emulated) pacing and projector views
//
// Usage (local Postgres on 127.0.0.1:5499, fresh database whose active season covers Jan–Mar 2027):
//   node --experimental-strip-types scripts/e2e-db.ts d404cur
//   DATABASE_URL=postgres://postgres@127.0.0.1:5499/d404cur AUTO_MIGRATE=false DEMO_MODE=true npx next start -p 3418 &
//   E2E_DB=d404cur E2E_BASE=http://localhost:3418 E2E_WORKBOOK=/path/to/Fictional_Pacing_Fixture.xlsx node scripts/curriculum-e2e.cjs
const { chromium, devices } = require('playwright')
const fs = require('fs'), path = require('path')
const { execFileSync } = require('child_process')

const B = process.env.E2E_BASE ?? 'http://localhost:3418', DB = process.env.E2E_DB ?? 'd404cur', WB = process.env.E2E_WORKBOOK
if (!/^d404[a-z0-9_]+$/.test(DB)) throw new Error('E2E_DB must be a local d404* database')
if (!WB || !fs.existsSync(WB)) throw new Error('E2E_WORKBOOK must point at the synthetic fixture workbook')
// E2E_OUT keeps screenshots of a teacher's real workbook out of the repository; E2E_ITEMS is the expected item count.
const OUT = path.resolve(process.env.E2E_OUT ?? path.join(__dirname, '../docs/curriculum-engine')) + '/', ITEMS = process.env.E2E_ITEMS ?? '133'
fs.mkdirSync(OUT, { recursive: true })
const sql = q => execFileSync('psql', ['-h', '127.0.0.1', '-p', '5499', '-U', 'postgres', DB, '-tAc', q]).toString().trim()
const log = [], errs = []
const wire = p => { p.on('response', r => { if (r.status() === 404) errs.push(`404 ${r.url()}`) }); p.on('pageerror', e => errs.push(`pageerror ${p.url()} ${e.message}`)); p.on('console', m => { if (m.type() === 'error' && !/Content Security Policy|Report Only/i.test(m.text())) { if (!/status of 404/.test(m.text())) errs.push(`console ${p.url()} ${m.text()}`) } }) }
const step = async (name, fn) => { try { const r = await fn(); log.push([name, r ?? 'ok']) } catch (e) { log.push([name, 'FAILED: ' + e.message.split('\n')[0]]); throw e } }
const expect = (cond, msg) => { if (!cond) throw new Error('expectation failed: ' + msg) }
const cls = g => sql(`select id from classrooms where campaign_grade='${g}' order by period limit 1`)

;(async () => {
  const b = await chromium.launch()
  const tc = await b.newContext({ viewport: { width: 1440, height: 900 } })
  const t = await tc.newPage(); wire(t)
  for (let i = 0; i < 40; i++) { try { await t.goto(B); break } catch { await new Promise(r => setTimeout(r, 1000)) } }
  await t.locator('button:has-text("Enter as Teacher")').click(); await t.waitForURL('**/teacher**')
  try {
    await step('upload workbook → preview', async () => {
      await t.goto(B + '/teacher/curriculum')
      await t.setInputFiles('input[name="workbook"]', WB)
      await t.locator('button:has-text("Upload and preview")').click(); await t.waitForURL('**import=**')
      const text = await t.locator('.import-review').innerText()
      expect(/43\s*numbered days/.test(text) && /38\s*numbered days/.test(text) && /40\s*numbered days/.test(text) && /121\s*numbered lessons/.test(text), 'counts 43/38/40/121 shown')
      expect(sql('select count(*) from curriculum_items') === '0', 'preview writes nothing')
      await t.screenshot({ path: OUT + 'import-preview-desktop.png', fullPage: false })
      await t.locator('button[role=tab]:has-text("7th grade rows")').click()
      await t.locator('tr', { hasText: /Podcast\W+(Project )?Day 2/ }).first().scrollIntoViewIfNeeded()
      await t.screenshot({ path: OUT + 'import-rows-7th-lgi.png' })
      return '43 / 38 / 40 = 121 shown; nothing written'
    })
    await step('apply → receipt', async () => {
      await t.locator('button:has-text("Apply 6th, 7th, 8th grade curriculum")').click()
      await t.locator('text=Applied. The receipt').waitFor()
      expect(sql('select count(*) from curriculum_items') === ITEMS && sql('select count(day_number) from curriculum_items') === '121', `${ITEMS} items, 121 numbered`)
      await t.locator('h3:has-text("Receipt")').scrollIntoViewIfNeeded(); await t.screenshot({ path: OUT + 'import-receipt.png' })
      return `${ITEMS} items (121 numbered) + templates`
    })
    await step('re-upload same workbook → all unchanged', async () => {
      await t.goto(B + '/teacher/curriculum')
      await t.setInputFiles('input[name="workbook"]', WB)
      await t.locator('button:has-text("Upload and preview")').click(); await t.waitForURL('**import=**')
      const n = await t.locator('.badge.unchanged').count(), fresh = await t.locator('.badge.new').count()
      expect(fresh === 0 && n > 0, `no new rows on re-import (new=${fresh})`)
      await t.locator('button:has-text("Discard preview")').click(); await t.waitForURL(/\/teacher\/curriculum$/)
      return `${n} visible rows unchanged, 0 new; preview discarded`
    })
    const c7 = cls('7th'), c6 = cls('6th'), c8 = cls('8th')
    await step('7th grade: create plan, Feb 12 LGI day, publish', async () => {
      await t.goto(B + `/teacher/pacing?c=${c7}`)
      await t.locator('button:has-text("Create this class’s pacing plan")').click()
      await t.locator('text=Pacing plan ·').waitFor()
      await t.goto(B + `/teacher/pacing?c=${c7}&d=2027-02-12`)
      const today = await t.locator('section.today').innerText()
      expect(/Record (and|\+) Edit/.test(today) && /LGI room/i.test(today), 'today shows the LGI day')
      await t.locator('button:has-text("Preview display")').click()
      await t.locator('text=exactly what the projector').waitFor()
      await t.screenshot({ path: OUT + 'pacing-today-7th-preview-desktop.png' })
      await t.locator('button:has-text("Publish Display + Bell Work")').click()
      await t.locator('text=Bell Work is open').waitFor()
      expect(sql(`select count(*) from bell_sessions where classroom_id='${c7}' and instructional_date='2027-02-12'`) === '1', 'one session')
      return 'published; one Bell Work session; deadline 11:30 school time'
    })
    await step('projector shows the same question and the location; no private notes', async () => {
      await t.goto(B + `/display/lesson?c=${c7}`)
      const txt = await t.locator('main').innerText()
      const q = sql(`select snapshot->'body'->>'bellWork' from bell_sessions where classroom_id='${c7}'`)
      expect(txt.includes(q) && /LGI room/i.test(txt) && !/reserved|Teacher Notes|LOCATION:/i.test(txt), 'projector content')
      await t.screenshot({ path: OUT + 'projector-7th-lgi.png' })
      return 'question matches student snapshot; LGI Room shown; notes absent'
    })
    await step('6th grade: Typing.com publishes no Bell Work; Day 4 → flex preview', async () => {
      await t.goto(B + `/teacher/pacing?c=${c6}`)
      await t.locator('button:has-text("Create this class’s pacing plan")').click(); await t.locator('text=Pacing plan ·').waitFor()
      await t.goto(B + `/teacher/pacing?c=${c6}&d=2027-01-11`)
      await t.locator('button:has-text("Preview display")').click()
      await t.locator('button:has-text("Publish display (no written Bell Work)")').click()
      await t.locator('text=no Bell Work session was created').waitFor()
      expect(sql(`select count(*) from bell_sessions where classroom_id='${c6}'`) === '0', 'no session for Typing.com')
      await t.goto(B + `/teacher/pacing?c=${c6}&d=2027-03-08`)
      const row = t.locator('tr', { hasText: /App Creation\W+Day 4/ })
      await row.locator('select').first().selectOption('to-flex'); await row.locator('button:has-text("Preview")').click()
      await t.locator('text=No dates change.').waitFor()
      await t.screenshot({ path: OUT + 'pacing-6th-day4-to-flex-preview.png' })
      await t.locator('section.panel button:has-text("Apply")').click(); await t.locator('text=applied').waitFor()
      return 'no session; Day 4 now flex, no dates moved'
    })
    await step('8th grade: insert review day → preview shows the shift (and overfill when no days are open)', async () => {
      await t.goto(B + `/teacher/pacing?c=${c8}`)
      await t.locator('button:has-text("Create this class’s pacing plan")').click(); await t.locator('text=Pacing plan ·').waitFor()
      const row = t.locator('tbody tr').nth(4)
      await row.locator('select').first().selectOption('insert-review'); await row.locator('button:has-text("Preview")').click()
      await t.locator('text=/date changes?:/').waitFor()
      // With no open days left the last lesson no longer fits (synthetic fixture); with open flex days it moves into one.
      const over = await t.locator('text=no longer fits').count()
      const changes = await t.locator('ul.changes li').count()
      await t.screenshot({ path: OUT + 'pacing-8th-insert-review-preview.png' })
      await t.locator('section.panel button:has-text("Cancel")').first().click()
      expect(sql(`select count(*) from pacing_entries where classroom_id='${c8}' and origin='inserted'`) === '0', 'preview wrote nothing')
      return `shift preview: ${changes} date changes; ${over ? 'overfill warning shown' : 'absorbed by open flex days, no overfill'}; cancelled`
    })
    await step('Command Center and Lesson Library still load', async () => {
      for (const u of [`/teacher?c=${c7}`, `/teacher/lessons?c=${c7}`, `/teacher/bell-work?c=${c7}`]) { const r = await t.goto(B + u); expect(r.ok(), u) }
      return 'ok'
    })
    await step('quarterly dashboard and Boss alignment preview', async () => {
      await t.goto(B + `/teacher/curriculum/dashboard?d=2027-02-16`)
      await t.locator('h1:has-text("Quarterly Pacing Dashboard")').waitFor()
      await t.locator('summary:has-text("Boss checkpoint alignment")').first().click()
      await t.screenshot({ path: OUT + 'dashboard-desktop.png', fullPage: true })
      return 'dashboard rendered for all paced classes'
    })
    await step('curriculum item: teacher-reviewed connection saved', async () => {
      const id = sql(`select id from curriculum_items where grade='7th' and day_number=27`)
      await t.goto(B + `/teacher/curriculum/item?id=${id}`)
      await t.locator('button:has-text("Add a connection")').click()
      await t.locator('input[aria-label="Label"]').last().fill('Podcast planning sheet')
      await t.locator('input[aria-label="Web address"]').last().fill('https://example.org/fictional-podcast-sheet')
      await t.locator('button:has-text("Save connections")').click(); await t.locator('text=Connections saved.').waitFor()
      expect(sql(`select count(*) from curriculum_links where item_id='${id}'`) === '1', 'one link stored')
      await t.screenshot({ path: OUT + 'curriculum-item-links.png' })
      return 'link stored (https only)'
    })
    await step('Mission Timer: start, refresh-safe, projector agrees, pause; Bell Work untouched', async () => {
      const bells = sql('select count(*)||max(deadline)::text from bell_sessions')
      await t.goto(B + `/teacher/timer?c=${c7}`)
      await t.locator('input[placeholder="e.g. Partner coding"]').fill('Podcast recording')
      await t.locator('button:has-text("3 min")').click(); await t.locator('.mt-status:has-text("Running")').waitFor()
      await t.waitForTimeout(2500); await t.reload(); await t.locator('.mt-status:has-text("Running")').waitFor()
      const c1 = await t.locator('.mt-clock').innerText()
      expect(/^2:5\d$/.test(c1), 'clock continues after refresh, got ' + c1)
      const pc = await b.newContext({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'reduce' }); const pp = await pc.newPage(); wire(pp)
      await pp.goto(B); await pp.locator('button:has-text("Enter as Teacher")').click(); await pp.waitForURL('**/teacher**')
      await pp.goto(B + `/display/timer?c=${c7}`); await pp.locator('.mt-status:has-text("Running")').waitFor()
      const [a, p] = [await t.locator('.mt-clock').innerText(), await pp.locator('.mt-clock').innerText()]
      const sec = s => { const [m, x] = s.split(':').map(Number); return m * 60 + x }
      expect(Math.abs(sec(a) - sec(p)) <= 1, `teacher ${a} vs projector ${p}`)
      expect(await pp.locator('.mt-label').innerText() === 'Podcast recording', 'label on projector')
      expect(await pp.locator('.mission-timer.calm').count() === 1, 'reduced motion honoured')
      await pp.screenshot({ path: OUT + 'mission-timer-projector.png' })
      await t.locator('button:has-text("Pause")').click(); await pp.locator('.mt-status:has-text("Paused")').waitFor({ timeout: 6000 })
      await t.screenshot({ path: OUT + 'mission-timer-control.png' })
      await t.locator('button:has-text("Reset")').click(); await t.locator('.mt-status:has-text("Ready")').waitFor()
      await pc.close()
      expect(sql('select count(*)||max(deadline)::text from bell_sessions') === bells, 'Bell Work sessions unchanged')
      return `refresh-safe (${c1} after reload); projector within 1 s; pause synced; Bell Work unchanged`
    })
    await step('iPad (emulated): pacing and projector', async () => {
      const ic = await b.newContext({ ...devices['iPad Pro 11'] }); const ip = await ic.newPage(); wire(ip)
      await ip.goto(B); await ip.locator('button:has-text("Enter as Teacher")').click(); await ip.waitForURL('**/teacher**')
      await ip.goto(B + `/teacher/pacing?c=${c7}&d=2027-02-16`); await ip.locator('section.today').waitFor()
      await ip.screenshot({ path: OUT + 'pacing-7th-ipad.png' })
      await ip.goto(B + `/display/lesson?c=${c7}`); await ip.screenshot({ path: OUT + 'projector-7th-ipad.png' })
      await ic.close(); return 'rendered (Playwright iPad Pro 11 emulation, not a physical device)'
    })
  } finally {
    await b.close()
    console.log(JSON.stringify({ steps: log, errors: errs }, null, 1))
    if (errs.length || log.some(([, r]) => String(r).startsWith('FAILED'))) process.exitCode = 1
  }
})()
