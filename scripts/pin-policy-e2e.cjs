// P2-H runtime verification in a real browser (local only, fictional data):
//   1 a teacher adds a student with a six-digit PIN that starts with 0 through the Add student form; a 5-digit PIN is
//     refused by the SERVER (the browser's own pattern check is removed first, so the request really reaches it)
//   2 that account is made a REAL (non-demo) account in the database, as on a classroom deployment
//   3 the student signs in through the actual sign-in page by first name + last initial: the PIN without its leading
//     zero is refused, the full PIN signs in; the crawler-name path works too; the demo PIN 4040 never works for it
//   4 Sign-in Security: launch readiness shows the real accounts that still need a six-digit PIN; the teacher selects
//     them, confirms, and receives the new PINs once; database: six digits, sessions ended, records unchanged, audit
//     without PINs; a replacement replayed WITHOUT the confirmation is refused; the old PIN fails, the new PIN signs in
//
// Usage (throwaway PostgreSQL from scripts/throwaway-postgres.sh, port 55432):
//   psql postgres://d404test@localhost:55432/postgres -c "create database d404_p2h"
//   DATABASE_URL=postgres://d404test@localhost:55432/d404_p2h npm run db:setup
//   NEXT_TELEMETRY_DISABLED=1 npx next build --webpack
//   DATABASE_URL=postgres://d404test@localhost:55432/d404_p2h DEMO_MODE=true ADMIN_PASSCODE=fictional-local-passcode-404 npx next start -p 3404 &
//   E2E_DB=d404_p2h E2E_BASE=http://localhost:3404 node scripts/pin-policy-e2e.cjs
const { chromium, devices } = require('playwright')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { execFileSync } = require('child_process')

const B = process.env.E2E_BASE ?? 'http://localhost:3404', DB = process.env.E2E_DB ?? 'd404_p2h'
const PG = process.env.E2E_PG ?? 'postgres://d404test@localhost:55432'
if (!/^d404[a-z0-9_]+$/.test(DB)) throw new Error('E2E_DB must be a local d404* database')
if (!/^postgres:\/\/[^@]+@(localhost|127\.0\.0\.1):\d+$/.test(PG)) throw new Error('E2E_PG must be a local PostgreSQL server')
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(B)) throw new Error('E2E_BASE must be a local server')
const OUT = path.resolve(__dirname, '../docs/pin-policy') + '/'
fs.mkdirSync(OUT, { recursive: true })
const sql = q => execFileSync('psql', [`${PG}/${DB}`, '-tAc', q]).toString().trim()
const log = []
const step = async (name, fn) => { try { const r = await fn(); log.push([name, r ?? 'ok']) } catch (e) { log.push([name, 'FAILED: ' + e.message.split('\n')[0]]); throw e } }
const expect = (cond, msg) => { if (!cond) throw new Error('expectation failed: ' + msg) }
const made = []
function session(userId) {
  const token = `fictional-e2e-${crypto.randomBytes(16).toString('hex')}`, hash = crypto.createHash('sha256').update(token).digest('hex')
  sql(`insert into sessions(token_hash, user_id, expires_at) values ('${hash}', '${userId}', now() + interval '1 hour')`)
  made.push(hash); return token
}
const ADMIN_PASSCODE = process.env.E2E_ADMIN_PASSCODE ?? 'fictional-local-passcode-404'
const cookie = token => [{ name: 'd404_session', value: token, url: B }, { name: 'd404_admin', value: crypto.createHash('sha256').update(`d404-admin:${token}:${ADMIN_PASSCODE}`).digest('base64url'), url: B }]
const PIN = '048213', CRAWLER = 'FictionalOdalys'

;(async () => {
  sql(`delete from login_attempts`)
  sql(`delete from sessions where user_id in (select id from app_users where username = '${CRAWLER}'); delete from students where crawler_name = '${CRAWLER}'`)
  sql(`delete from app_users where username = '${CRAWLER}'`)
  const teacherId = sql(`select id from app_users where username = 'demo.teacher'`)
  const cls = sql(`select id from classrooms where teacher_id = '${teacherId}' and active order by campaign_grade desc, period limit 1`)
  const browser = await chromium.launch()
  try {
    // 1 teacher adds a student
    const t = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 })
    await t.addCookies(cookie(session(teacherId)))
    const page = await t.newPage()
    const openAdd = async () => {
      await page.goto(`${B}/teacher/accounts?c=${cls}`, { waitUntil: 'networkidle' })
      const add = page.locator('details', { hasText: 'Add a fictional student' }).last()
      await add.locator('summary').click()
      return add
    }
    await step('teacher: a 5-digit PIN is refused by the server', async () => {
      const add = await openAdd()
      await add.getByPlaceholder('First name + last initial (Ana R.)').fill('Odalys Q.')
      await add.getByPlaceholder('Crawler tag').fill(CRAWLER)
      const pin = add.getByLabel('Six-digit PIN')
      await pin.evaluate(el => { el.removeAttribute('pattern'); el.removeAttribute('minLength'); el.removeAttribute('required') })
      await pin.fill('58213')
      await add.getByRole('button', { name: 'Add' }).click()
      await add.getByRole('status').waitFor()
      const msg = await add.getByRole('status').innerText()
      expect(/exactly 6 digits/.test(msg), msg)
      expect(sql(`select count(*) from app_users where username = '${CRAWLER}'`) === '0', 'nothing created')
      await add.screenshot({ path: OUT + 'teacher-add-student-5-digit-refused.png' })
      return msg
    })
    await step('teacher: adds the student with a leading-zero six-digit PIN', async () => {
      const add = await openAdd()
      await add.getByPlaceholder('First name + last initial (Ana R.)').fill('Odalys Q.')
      await add.getByPlaceholder('Crawler tag').fill(CRAWLER)
      await add.getByLabel('Six-digit PIN').fill(PIN)
      expect(await add.getByLabel('Six-digit PIN').inputValue() === PIN, 'the input keeps the leading zero')
      await add.getByRole('button', { name: 'Add' }).click()
      await add.getByRole('status').waitFor()
      const msg = await add.getByRole('status').innerText()
      expect(/Added FictionalOdalys/.test(msg), msg)
      return msg
    })
    await step('database: real account, six-digit marker, no plaintext anywhere', async () => {
      sql(`update app_users set is_demo = false where username = '${CRAWLER}'`)   // as on a classroom deployment (demo mode off)
      const row = sql(`select is_demo || ' ' || (pin_six_digit_at is not null) || ' ' || (position('${PIN}' in password_hash) > 0) from app_users where username = '${CRAWLER}'`)
      expect(row === 'false true false', row)
      const leaks = sql(`select count(*) from audit_log where metadata::text like '%${PIN}%'`)
      expect(leaks === '0', 'audit holds no PIN')
      return 'is_demo=false, pin_six_digit_at set, hash only, audit clean'
    })
    await t.close()

    // 3 student signs in through the real sign-in page (iPad viewport)
    const signIn = async (ctx, fields, shot) => {
      const p = await ctx.newPage()
      await p.goto(`${B}/`, { waitUntil: 'networkidle' })
      const form = p.locator('form', { has: p.locator('input[name="code"]') }).first()
      if (fields.crawler) { await form.getByRole('button', { name: /Use crawler name/ }).click(); await form.locator('input[name="crawler"]').fill(fields.crawler) }
      else { await form.locator('input[name="first"]').fill(fields.first); await form.locator('input[name="initial"]').fill(fields.initial) }
      await form.locator('input[name="code"]').fill(fields.pin)
      expect(await form.locator('input[name="code"]').inputValue() === fields.pin, 'PIN typed exactly')
      if (shot) await form.screenshot({ path: OUT + shot })
      await Promise.all([p.waitForLoadState('networkidle'), form.getByRole('button', { name: 'Enter the Dungeon' }).click()])
      await p.waitForTimeout(800)
      return p
    }
    const sessions = () => Number(sql(`select count(*) from sessions s join app_users u on u.id = s.user_id where u.username = '${CRAWLER}'`))
    await step('student: PIN without its leading zero is refused', async () => {
      const ctx = await browser.newContext({ ...devices['iPad (gen 7)'] })
      const p = await signIn(ctx, { first: 'Odalys', initial: 'Q', pin: '48213' })
      const err = await p.getByRole('alert').first().innerText().catch(() => '')
      expect(/did not match/.test(err) && sessions() === 0, err)
      await p.screenshot({ path: OUT + 'student-sign-in-without-leading-zero-refused-ipad.png' })
      await ctx.close(); return err
    })
    await step('student: the demo PIN 4040 never works for a real account', async () => {
      const ctx = await browser.newContext({ ...devices['iPad (gen 7)'] })
      const p = await signIn(ctx, { first: 'Odalys', initial: 'Q', pin: '4040' })
      expect(sessions() === 0, 'no session'); await ctx.close()
      return `refused; counted failures for the account: ${sql(`select count(*) from login_attempts where bucket = 'student-name:fictionalodalys'`)}`
    })
    await step('student: the full leading-zero PIN signs in (first name + last initial)', async () => {
      sql(`delete from login_attempts`)
      const ctx = await browser.newContext({ ...devices['iPad (gen 7)'] })
      const p = await signIn(ctx, { first: 'Odalys', initial: 'Q', pin: PIN }, 'student-sign-in-leading-zero-ipad.png')
      expect(!p.url().endsWith(`${B}/`) && sessions() === 1, `landed on ${p.url()}`)
      expect(sql(`select count(*) from login_attempts where bucket like 'student%' or bucket like 'pending:%'`) === '0', 'success leaves no failure or pending sign-in rows')   // act:<id> is the dashboard's action limiter
      await p.screenshot({ path: OUT + 'student-signed-in-ipad.png' })
      await ctx.close(); return `signed in → ${new URL(p.url()).pathname}`
    })
    await step('student: the crawler-name path accepts the same PIN', async () => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
      const p = await signIn(ctx, { crawler: CRAWLER, pin: PIN })
      expect(sessions() === 2, 'second session'); await ctx.close(); return `signed in → ${new URL(p.url()).pathname}`
    })

    // 4 legacy replacement on Sign-in Security
    const legacy = sql(`select string_agg(user_id::text, ',' order by user_id) from (select s.user_id from students s join app_users u on u.id = s.user_id where s.classroom_id = '${cls}' and u.active and u.is_demo order by s.user_id limit 3) x`).split(',')
    // Fictional demo students become "real legacy" accounts: two seen signing in with a 4-digit PIN, one never seen.
    sql(`update app_users set is_demo = false, pin_six_digit_at = null, short_code_seen_at = case when id = '${legacy[2]}' then null else now() end where id in ('${legacy.join("','")}')`)
    for (const id of legacy) session(id)
    const crawlers = legacy.map(id => sql(`select crawler_name from students where user_id = '${id}'`))
    const snapshot = () => sql(`select string_agg(user_id || ':' || xp || ':' || lifetime_xp || ':' || coalesce(race_id,'-') || ':' || classroom_id || ':' || (select count(*) from inventory i where i.student_id = s.user_id) || ':' || (select count(*) from objective_progress o where o.student_id = s.user_id), ',' order by user_id) from students s where user_id in ('${legacy.join("','")}')`)
    const before = snapshot()
    const a = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 })
    await a.addCookies(cookie(session(teacherId)))
    const sec = await a.newPage()
    let captured = null
    sec.on('request', r => { if (r.method() === 'POST' && r.headers()['next-action'] && (r.postData() ?? '').includes('replace-codes')) captured = { url: r.url(), headers: r.headers(), body: r.postData() } })
    await step('teacher: launch readiness and PIN status are shown', async () => {
      await sec.goto(`${B}/teacher/security?c=${cls}`, { waitUntil: 'networkidle' })
      const ready = await sec.getByTestId('pin-launch-readiness').innerText()
      expect(/3 of 4 real student accounts/.test(ready) && /2 legacy 4–5 digit, 1 unknown length/.test(ready), ready)
      expect(/3 PINs need replacing/.test(await sec.getByTestId('pin-readiness').innerText()), 'class chip')
      await sec.screenshot({ path: OUT + 'teacher-security-readiness-desktop.png', fullPage: false })
      return ready
    })
    await step('teacher: selects the PINs needing replacement and confirms', async () => {
      await sec.getByRole('button', { name: /Select PINs needing replacement \(3\)/ }).click()
      let dialog = ''
      sec.once('dialog', d => { dialog = d.message(); d.accept() })
      await sec.screenshot({ path: OUT + 'teacher-security-selected-desktop.png' })
      await sec.getByRole('button', { name: /Replace with new 6-digit PINs \(3\)/ }).click()
      await sec.locator('section.print-codes').waitFor()
      expect(/Replace 3 student PINs/.test(dialog) && /signed out on every device/.test(dialog) && /XP, characters, grades and work are not changed/.test(dialog), dialog)
      const codes = await sec.locator('section.print-codes td.mono strong').allInnerTexts()
      expect(codes.length === 3 && codes.every(c => /^\d{6}$/.test(c)), JSON.stringify(codes))
      await sec.locator('section.print-codes').screenshot({ path: OUT + 'teacher-new-pins-shown-once-desktop.png' })
      fs.writeFileSync(OUT + '.codes.json', JSON.stringify(codes))   // local only, deleted below
      return `confirmation: "${dialog.split('\n')[0]}"; 3 new six-digit PINs shown once`
    })
    const codes = JSON.parse(fs.readFileSync(OUT + '.codes.json', 'utf8')); fs.unlinkSync(OUT + '.codes.json')
    await step('database: replaced, signed out, records unchanged, audit without PINs', async () => {
      const state = sql(`select count(*) filter (where pin_six_digit_at is not null) || ' ' || count(*) filter (where short_code_seen_at is null) from app_users where id in ('${legacy.join("','")}')`)
      expect(state === '3 3', state)
      expect(sql(`select count(*) from sessions where user_id in ('${legacy.join("','")}')`) === '0', 'sessions ended')
      expect(snapshot() === before, 'XP, character, classroom, items and grades unchanged')
      const audit = sql(`select metadata::text from audit_log where action = 'security.code.replace' order by id desc limit 1`)
      expect(codes.every(c => !audit.includes(c)), 'no PIN in the audit row')
      await sec.reload({ waitUntil: 'networkidle' })
      const ready = await sec.getByTestId('pin-launch-readiness').innerText()
      expect(/all 4 real student accounts/.test(ready), ready)
      await sec.screenshot({ path: OUT + 'teacher-security-ready-after-desktop.png' })
      return `${state}; ${audit}; readiness: ${ready}`
    })
    await step('direct server-action replay WITHOUT confirmation is refused', async () => {
      expect(captured, 'captured the replace request')
      const body = captured.body.replace('"confirm":true', '"confirm":false')
      expect(body !== captured.body, 'confirmation removed from the replayed body')
      const hashes = sql(`select string_agg(password_hash, ',' order by id) from app_users where id in ('${legacy.join("','")}')`)
      const ctx = await browser.newContext(); await ctx.addCookies(cookie(session(teacherId)))
      const headers = Object.fromEntries(Object.entries(captured.headers).filter(([k]) => !['cookie', 'content-length', 'host'].includes(k)))
      const text = await (await ctx.request.post(captured.url, { headers, data: body })).text(); await ctx.close()
      expect(/Confirm the replacement/.test(text), text.slice(-200))
      expect(sql(`select string_agg(password_hash, ',' order by id) from app_users where id in ('${legacy.join("','")}')`) === hashes, 'nothing changed')
      return 'refused: "Confirm the replacement of every selected student’s PIN"; hashes unchanged'
    })
    await step('a replaced student: old PIN 4040 fails, new PIN signs in (crawler path)', async () => {
      sql(`delete from login_attempts`)
      const i = 0, own = sql(`select crawler_name from students where user_id = '${legacy[i]}'`)
      const order = sql(`select string_agg(crawler_name, ',' order by real_name) from students where user_id in ('${legacy.join("','")}')`).split(',')
      const code = codes[order.indexOf(own)]                                   // the panel lists students by name
      const ctx = await browser.newContext({ ...devices['iPad (gen 7)'] })
      await signIn(ctx, { crawler: own, pin: '4040' })
      expect(sql(`select count(*) from sessions where user_id = '${legacy[i]}'`) === '0', 'old PIN refused')
      await signIn(ctx, { crawler: own, pin: code })
      expect(sql(`select count(*) from sessions where user_id = '${legacy[i]}'`) === '1', 'new PIN signs in')
      await ctx.close(); return `${crawlers.length} replaced; ${own}: 4040 refused, new PIN accepted`
    })
    await a.close()
  } finally {
    await browser.close()
    if (made.length) sql(`delete from sessions where token_hash in (${made.map(h => `'${h}'`).join(',')})`)
    const md = ['# P2-H six-digit PINs and legacy replacement: browser verification', '', `Local only (${B}, database ${DB}); fictional data; Chromium (Playwright), desktop and iPad (gen 7) emulation; ${new Date().toISOString()}.`, 'Not a physical iPad and not Safari.', '', '| Step | Result |', '|---|---|', ...log.map(([x, y]) => `| ${x} | ${String(y).replace(/\|/g, '\\|').replace(/\n/g, ' ')} |`), '']
    fs.writeFileSync(OUT + 'E2E_RESULTS.md', md.join('\n'))
    console.log(md.join('\n'))
  }
})().catch(e => { console.error(e); process.exit(1) })
