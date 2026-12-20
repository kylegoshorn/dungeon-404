// P2-G runtime verification in a real browser: administrator network recovery on Account Security (/teacher/security).
// Fictional data and documentation-range addresses (RFC 5737) only; local PostgreSQL only; nothing hosted.
//   1 admin sees the masked networks, opens the recovery form, enters a reason, confirms, clears ONE network
//   2 database check: only that network's counted failures removed (other network, pending reservations, an
//     individual student lockout and staff failures unchanged); audit row recorded
//   3 a teacher's Account Security page has no network section
//   4 (P2-H) the request must carry the reviewed failure count; a missing or stale count is refused
//   5 the captured server-action request is replayed DIRECTLY (bypassing the UI) as a teacher, a student and with no
//     session, and as an admin with confirm:false / a forged reference: every one refused, nothing changed or audited
//
// Usage (throwaway PostgreSQL from scripts/throwaway-postgres.sh, port 55432):
//   psql postgres://d404test@localhost:55432/postgres -c "create database d404_p2g"
//   DATABASE_URL=postgres://d404test@localhost:55432/d404_p2g npm run db:setup
//   npx next build --webpack
//   DATABASE_URL=postgres://d404test@localhost:55432/d404_p2g DEMO_MODE=true ADMIN_PASSCODE=fictional-local-passcode-404 npx next start -p 3404 &
//   E2E_DB=d404_p2g E2E_BASE=http://localhost:3404 E2E_ADMIN_PASSCODE=fictional-local-passcode-404 node scripts/network-recovery-e2e.cjs
// (`next start` with DATABASE_URL counts as deployed, so administrator sessions need the ADMIN_PASSCODE binding cookie.)
const { chromium, devices } = require('playwright')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { execFileSync } = require('child_process')

const B = process.env.E2E_BASE ?? 'http://localhost:3404', DB = process.env.E2E_DB ?? 'd404_p2g'
const PG = process.env.E2E_PG ?? 'postgres://d404test@localhost:55432'
if (!/^d404[a-z0-9_]+$/.test(DB)) throw new Error('E2E_DB must be a local d404* database')
if (!/^postgres:\/\/[^@]+@(localhost|127\.0\.0\.1):\d+$/.test(PG)) throw new Error('E2E_PG must be a local PostgreSQL server')
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(B)) throw new Error('E2E_BASE must be a local server')
const OUT = path.resolve(__dirname, '../docs/network-recovery') + '/'
fs.mkdirSync(OUT, { recursive: true })
const sql = q => execFileSync('psql', [`${PG}/${DB}`, '-tAc', q]).toString().trim()
const log = []
const step = async (name, fn) => { try { const r = await fn(); log.push([name, r ?? 'ok']) } catch (e) { log.push([name, 'FAILED: ' + e.message.split('\n')[0]]); throw e } }
const expect = (cond, msg) => { if (!cond) throw new Error('expectation failed: ' + msg) }

const NET = 'student:198.51.100.23', OTHER = 'student:203.0.113.9'
const count = b => Number(sql(`select count(*) from login_attempts where bucket = '${b}'`))
const audits = () => Number(sql(`select count(*) from audit_log where action = 'security.network.clear'`))
const fill = (b, n, minutes) => sql(`insert into login_attempts(bucket, attempted_at) select '${b}', now() - make_interval(secs => (${minutes} * 60 * g / ${n})::int) from generate_series(1, ${n}) g`)
const made = []
function session(userId) {
  const token = `fictional-e2e-${crypto.randomBytes(16).toString('hex')}`, hash = crypto.createHash('sha256').update(token).digest('hex')
  sql(`insert into sessions(token_hash, user_id, expires_at) values ('${hash}', '${userId}', now() + interval '1 hour')`)
  made.push(hash); return token
}
const ADMIN_PASSCODE = process.env.E2E_ADMIN_PASSCODE ?? 'fictional-local-passcode-404'
const binding = token => crypto.createHash('sha256').update(`d404-admin:${token}:${ADMIN_PASSCODE}`).digest('base64url')
const cookie = token => [{ name: 'd404_session', value: token, url: B }, { name: 'd404_admin', value: binding(token), url: B }]

;(async () => {
  // Fictional state: one locked network, one near the limit, in-flight reservations, an individual lockout, staff failures.
  sql(`delete from login_attempts; delete from audit_log where action = 'security.network.clear'`)
  fill(NET, 120, 6); fill(OTHER, 47, 4)
  sql(`insert into login_attempts(bucket) values ('pending:${NET}'), ('pending:${NET}')`)
  const student = sql(`select s.user_id || '|' || s.crawler_name from students s join app_users u on u.id = s.user_id where u.active order by s.crawler_name limit 1`).split('|')
  const STUDENT_BUCKET = `student-name:${student[1].toLowerCase().slice(0, 20)}`
  fill(STUDENT_BUCKET, 8, 3); fill('staff-name:fictional.staff', 5, 3); fill('staff:198.51.100.23', 4, 3)
  const adminId = sql(`select id from app_users where username = 'demo.overseer'`), teacherId = sql(`select id from app_users where username = 'demo.teacher'`)

  const browser = await chromium.launch()
  let captured = null
  try {
    // 1 administrator, desktop
    const admin = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 })
    await admin.addCookies(cookie(session(adminId)))
    const page = await admin.newPage()
    page.on('request', r => { if (r.method() === 'POST' && r.headers()['next-action'] && (r.postData() ?? '').includes('"confirm":true')) captured = { url: r.url(), headers: r.headers(), body: r.postData() } })
    const section = page.locator('section.net-recovery')
    await step('admin sees the network recovery section', async () => {
      await page.goto(`${B}/teacher/security`, { waitUntil: 'networkidle' })
      await section.waitFor()
      const text = await section.innerText()
      expect(text.includes('198.51.x.x') && text.includes('203.0.x.x'), 'masked networks listed')
      expect(!(await page.content()).includes('198.51.100.23') && !(await page.content()).includes('203.0.113.9'), 'no full address in the page')
      expect(/120 \/ 120/.test(text) && /Locked/.test(text) && /About \d+ min/.test(text) && /47 \/ 120/.test(text) && /Near limit/.test(text), 'counts, state and recovery estimate')
      await section.scrollIntoViewIfNeeded(); await section.screenshot({ path: OUT + 'admin-network-list-desktop.png' })
      return 'masked 198.51.x.x (120/120, Locked) and 203.0.x.x (47/120, Near limit)'
    })
    await step('admin opens the form: reason and confirmation required', async () => {
      await section.locator('tr', { hasText: '198.51.x.x' }).getByRole('button', { name: 'Clear…' }).click()
      const submit = section.getByRole('button', { name: 'Clear this network' })
      expect(await submit.isDisabled(), 'disabled with no reason')
      await section.locator('textarea').fill('Fictional verification: Period 3 shares one school network')
      expect(await submit.isDisabled(), 'still disabled until confirmed')
      await section.getByRole('checkbox').check()
      expect(await submit.isEnabled(), 'enabled with reason + confirmation')
      await section.screenshot({ path: OUT + 'admin-network-confirm-desktop.png' })
    })
    await step('admin clears one network', async () => {
      await section.getByRole('button', { name: 'Clear this network' }).click()
      await section.getByRole('status').waitFor()
      const msg = await section.getByRole('status').innerText()
      expect(/Cleared 120 counted failures for network 198\.51\.x\.x/.test(msg), msg)
      await page.waitForLoadState('networkidle')
      await section.screenshot({ path: OUT + 'admin-network-result-desktop.png' })
      return msg
    })
    await step('database: only that network changed; audit recorded', async () => {
      const state = { net: count(NET), other: count(OTHER), pending: count('pending:' + NET), student: count(STUDENT_BUCKET), staffName: count('staff-name:fictional.staff'), staffIp: count('staff:198.51.100.23') }
      expect(JSON.stringify(state) === JSON.stringify({ net: 0, other: 47, pending: 2, student: 8, staffName: 5, staffIp: 4 }), JSON.stringify(state))
      const a = sql(`select (select username from app_users where id = actor_id) || ' ' || entity_id || ' ' || (metadata->>'attempts') || ' ' || (metadata->>'result') || ' ' || (metadata->>'reason') from audit_log where action = 'security.network.clear' order by id desc limit 1`)
      expect(a === 'demo.overseer 198.51.x.x 120 cleared Fictional verification: Period 3 shares one school network', a)
      return `${JSON.stringify(state)}; audit: ${a}`
    })
    await step('admin, iPad viewport', async () => {
      const ipad = await browser.newContext({ ...devices['iPad (gen 7)'] })
      await ipad.addCookies(cookie(session(adminId)))
      const p = await ipad.newPage(); await p.goto(`${B}/teacher/security`, { waitUntil: 'networkidle' })
      const s = p.locator('section.net-recovery'); await s.scrollIntoViewIfNeeded()
      await s.screenshot({ path: OUT + 'admin-network-list-ipad.png' })
      // P2-H: every visible control in the recovery section is a touch target of at least 48 x 48 CSS px
      const boxes = await s.locator('button:visible, .btn:visible').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return [e.textContent.trim().slice(0, 24), Math.round(r.width), Math.round(r.height)] }))
      expect(boxes.length > 0, 'controls present')
      const small = boxes.filter(([, w, h]) => w < 48 || h < 48)
      expect(small.length === 0, 'touch targets under 48 px: ' + JSON.stringify(small))
      await ipad.close()
      return `${boxes.length} controls, smallest ${Math.min(...boxes.map(b => Math.min(b[1], b[2])))} px`
    })

    // 3 teacher: no network section
    await step('teacher page has no network recovery section', async () => {
      const t = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 })
      await t.addCookies(cookie(session(teacherId)))
      const p = await t.newPage(); await p.goto(`${B}/teacher/security`, { waitUntil: 'networkidle' })
      expect(await p.locator('section.net-recovery').count() === 0, 'no section for teachers')
      expect(!(await p.content()).includes('Network sign-in recovery'), 'no network UI for teachers')
      await p.screenshot({ path: OUT + 'teacher-security-no-network-section-desktop.png' }); await t.close()
    })

    // 4 direct server-action invocation, bypassing the UI
    expect(captured, 'captured the administrator\'s server-action request')
    fill(NET, 120, 6)
    const ref = sql(`select max(id) from login_attempts where bucket = '${NET}'`)
    const replay = async (token, args) => {
      const ctx = await browser.newContext()
      if (token) await ctx.addCookies(cookie(token))
      const headers = Object.fromEntries(Object.entries(captured.headers).filter(([k]) => !['cookie', 'content-length', 'host'].includes(k)))
      const res = await ctx.request.post(captured.url, { headers, data: JSON.stringify([args]) })
      const text = await res.text(); await ctx.close(); return text
    }
    const studentToken = session(student[0])
    for (const [who, token, args, refusal] of [
      ['teacher', session(teacherId), { ref, reason: 'Teacher attempting a direct call', confirm: true, expected: 120 }, /Not authorized/],
      ['student', studentToken, { ref, reason: 'Student attempting a direct call', confirm: true, expected: 120 }, /Not authorized/],
      ['no session', null, { ref, reason: 'Anonymous direct call', confirm: true, expected: 120 }, /Not authorized/],
      ['admin, confirm:false', session(adminId), { ref, reason: 'Admin without confirmation', confirm: false, expected: 120 }, /Confirm the network recovery/],
      ['admin, confirm:"true" (string)', session(adminId), { ref, reason: 'Admin with a string confirmation', confirm: 'true', expected: 120 }, /Confirm the network recovery/],
      ['admin, no reason', session(adminId), { ref, reason: '', confirm: true, expected: 120 }, /reason of 5 to 200/],
      ['admin, forged reference (pending row)', session(adminId), { ref: sql(`select min(id) from login_attempts where bucket = 'pending:${NET}'`), reason: 'Forged reference test', confirm: true, expected: 120 }, /no counted sign-in failures/],
      ['admin, forged reference (student account row)', session(adminId), { ref: sql(`select min(id) from login_attempts where bucket = '${STUDENT_BUCKET}'`), reason: 'Forged reference test', confirm: true, expected: 120 }, /no counted sign-in failures/],
      ['admin, no reviewed count (P2-H)', session(adminId), { ref, reason: 'Admin without the reviewed count', confirm: true }, /Refresh the page and choose the network again/],
      ['admin, stale reviewed count (P2-H)', session(adminId), { ref, reason: 'Admin with an outdated count', confirm: true, expected: 119 }, /changed since the page loaded/],
      ['admin, raw address as reference', session(adminId), { ref: NET, reason: 'Forged reference test', confirm: true, expected: 120 }, /Choose a network/],
    ]) {
      await step(`direct server-action call refused: ${who}`, async () => {
        const before = [count(NET), count('pending:' + NET), count(STUDENT_BUCKET), audits()]
        const text = await replay(token, args)
        expect(refusal.test(text), `${who}: ${text.slice(-200)}`)
        const after = [count(NET), count('pending:' + NET), count(STUDENT_BUCKET), audits()]
        expect(JSON.stringify(before) === JSON.stringify(after), `${who} changed nothing: ${before} → ${after}`)
        return `refused (${text.match(refusal)[0]}); network ${after[0]}, pending ${after[1]}, audit rows ${after[3]}`
      })
    }
    await step('the same direct call as the administrator succeeds (control)', async () => {
      const text = await replay(session(adminId), { ref, reason: 'Fictional direct-call control', confirm: true, expected: 120 })
      expect(/"cleared":120/.test(text) && count(NET) === 0 && count('pending:' + NET) === 2, text.slice(-200))
      return 'cleared 120; pending reservations still 2'
    })
    await admin.close()
  } finally {
    await browser.close()
    if (made.length) sql(`delete from sessions where token_hash in (${made.map(h => `'${h}'`).join(',')})`)
    const md = ['# P2-G network recovery: browser verification', '', `Local only (${B}, database ${DB}); fictional data; ${new Date().toISOString()}.`, '', '| Step | Result |', '|---|---|', ...log.map(([a, b]) => `| ${a} | ${String(b).replace(/\|/g, '\\|')} |`), '']
    fs.writeFileSync(OUT + 'E2E_RESULTS.md', md.join('\n'))
    console.log(md.join('\n'))
  }
})().catch(e => { console.error(e); process.exit(1) })
