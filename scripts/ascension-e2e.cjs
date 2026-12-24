// Ascension classroom acceptance in a real browser (fictional data, LOCAL server and database only).
// Stat points are spent under Character Attributes on /crawler/identity; the evolution panel stays on /crawler/character.
// Usage:
//   1. A local d404* database with all migrations + the demo seed (the script prepares its two fictional students).
//   2. DATABASE_URL=<that db> DEMO_MODE=true npx next start -p 3415
//   3. E2E_DATABASE_URL=<that db> E2E_BROWSER=chromium|webkit node scripts/ascension-e2e.cjs
// WebKit refuses the production session cookie (Secure) over plain http://localhost, so for WebKit put a
// local TLS proxy in front (scripts/ascension-e2e-tls.cjs) and set E2E_BASE=https://localhost:3416.
// XP awards, corrections and the season reset go through the real engine (scripts/ascension-e2e-ops.ts).
const pw = require('playwright')
const fs = require('fs'), path = require('path')
const { execFileSync } = require('child_process')
const B = process.env.E2E_BASE ?? 'http://localhost:3415', DBURL = process.env.E2E_DATABASE_URL ?? ''
if (!/^postgres:\/\/[^@]+@(localhost|127\.0\.0\.1):\d+\/d404[a-z0-9_]+$/.test(DBURL)) throw new Error('E2E_DATABASE_URL must be a local d404* database')
const ENGINE = process.env.E2E_BROWSER ?? 'chromium'
const OUT = path.resolve(__dirname, '../docs/ascension') + '/'
fs.mkdirSync(OUT, { recursive: true })
const sql = q => execFileSync('psql', [DBURL, '-tAc', q]).toString().trim()
const ops = (...a) => execFileSync(process.execPath, ['--experimental-strip-types', path.resolve(__dirname, 'ascension-e2e-ops.ts'), ...a], { env: { ...process.env, E2E_DATABASE_URL: DBURL } }).toString().trim()
const log = [], errs = []
let current = 'sign-in'
const step = async (name, fn) => { current = name; try { const r = await fn(); log.push([name, r ?? 'ok']) } catch (e) { log.push([name, 'FAILED: ' + e.message.split('\n')[0]]); throw e } }
const check = (cond, msg) => { if (!cond) throw new Error(msg) }
// In-flight request count per page, so a step never navigates away while the page's own fetches are pending
// (WebKit reports a cancelled fetch as a page error "... due to access control checks").
const inflight = new WeakMap()
const quiet = async p => { for (let idle = 0, t = 0; idle < 5 && t < 150; t++) { await new Promise(r => setTimeout(r, 100)); idle = (inflight.get(p) ?? 0) === 0 ? idle + 1 : 0 } }
const wire = p => { inflight.set(p, 0); const d = n => inflight.set(p, Math.max(0, inflight.get(p) + n)); p.on('request', () => d(1)); p.on('requestfinished', () => d(-1)); p.on('requestfailed', () => d(-1)); p.on('pageerror', e => errs.push(`[${current}] pageerror ${e.message}`)); p.on('console', m => { if (m.type() === 'error' && !/Content Security Policy|Report Only|Failed to fetch|net::ERR_FAILED|Failed to load resource/i.test(m.text())) errs.push(`[${current}] console ${m.text().slice(0, 160)}`) }) }
const overflow = p => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const panel = p => p.locator('section[aria-labelledby="ascension-title"]')
const status = p => panel(p).locator('[role=status]')
const progress = id => JSON.parse(sql(`select coalesce((select json_build_object('h',highest_level,'v',version,'a',allocated,'st',selected_stage) from ascension_progress where student_id='${id}'),'null'::json)`))
const events = (id, kind) => Number(sql(`select count(*) from ascension_events where student_id='${id}' and kind='${kind}'`))

async function signIn(browser, ctxOpts, userId) {
  const c = await browser.newContext({ ignoreHTTPSErrors: B.startsWith('https://localhost'), ...ctxOpts }); const p = await c.newPage(); wire(p)
  for (let i = 0; i < 40; i++) { try { await p.goto(B); break } catch { await new Promise(r => setTimeout(r, 1000)) } }
  await p.locator('details.ld-all summary').click()
  await p.locator('select[aria-label="Demonstration crawler"]').selectOption(userId)
  await p.locator('details.ld-all form button').click(); await p.waitForURL('**/crawler**')
  // Let the home page's own fetches finish: leaving mid-load cancels them, which WebKit reports as
  // "... due to access control checks" page errors (verified: 3 errors when leaving at once, 0 after idle).
  await p.waitForLoadState('networkidle'); await quiet(p)
  return { c, p }
}
// WebKit can still be finishing the panel's own router.refresh() when the next step navigates; Playwright then
// reports the goto as interrupted by a navigation to the same URL. Retry that case only.
const open = async (p, path = '/crawler/character') => {
  await quiet(p)
  for (let i = 0; ; i++) { try { await p.goto(B + path); break } catch (e) { if (i > 2 || !/interrupted by another navigation/.test(e.message)) throw e } }
  await p.waitForLoadState('networkidle')
}
const stats = p => p.locator('section[aria-labelledby="attributes-title"]')
const openStats = p => open(p, '/crawler/identity')
async function add(p, attr, n) { for (let i = 0; i < n; i++) await stats(p).locator(`button[aria-label="Add one ${attr} point"]`).click() }
const confirm = p => stats(p).locator('button:has-text("Confirm allocation")').click()
const waitStatus = (p, re) => p.waitForFunction(r => new RegExp(r).test([...document.querySelectorAll('section[aria-labelledby="ascension-title"] [role=status], section[aria-labelledby="attributes-title"] [role=status]')].map(e => e.textContent).join(' ')), re.source, { timeout: 15000 })

;(async () => {
  const browser = await pw[ENGINE].launch()
  const tag = ENGINE
  // The demo seed's names are generated, so the two fictional students are chosen by level and prepared here (local database only).
  const pick = (where, race, look) => { const id = sql(`select user_id from students where ${where} order by level desc, crawler_name limit 1`); check(id, 'fictional student ' + where)
    sql(`update students set race_id='${race}', prefs=(prefs - 'raceLock')||'{"avatarAppearance":"${look}"}' where user_id='${id}'`); sql(`delete from ascension_events where student_id='${id}'`); sql(`delete from ascension_progress where student_id='${id}'`); return id }
  const SLIME = pick('level between 8 and 10', 'race-slime', 'boy')
  const DINO = pick(`level between 5 and 9 and user_id<>'${SLIME}'`, 'race-tiny-dinosaur', 'girl')
  const desktop = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }
  const { p } = await signIn(browser, desktop, SLIME)

  await step('A1 character page shows Ascension (desktop)', async () => {
    await open(p); await panel(p).waitFor()
    const pr = progress(SLIME)
    check(await panel(p).getByText(`Lifetime highest level: ${pr.h}`).count() === 1, 'lifetime level shown')
    await panel(p).screenshot({ path: OUT + `${tag}-desktop-panel.png` })
    check(await panel(p).getByRole('link', { name: /stat points|character attributes/i }).count() === 1, 'link to Character Attributes')
    return `lifetime ${pr.h}; overflow ${await overflow(p)} px`
  })

  await step('S2 live level-up then allocation', async () => {
    const before = progress(SLIME)
    const r = JSON.parse(ops('award', SLIME, '300'))
    await openStats(p)
    const after = progress(SLIME)
    check(after.h === r.level && r.level > before.h, `lifetime ${before.h} → ${after.h}, engine level ${r.level}`)
    const legend = `${await stats(p).locator('.ca-points b').innerText()} points`
    check(legend === `${3 * (after.h - 1)} points`, `points: ${legend}`)
    await add(p, 'Strength', 2); await confirm(p); await waitStatus(p, /Attribute points saved/)
    check(progress(SLIME).a.str === 2, 'saved STR 2')
    return `level ${before.h} → ${after.h}; ${legend}; STR +2 saved`
  })

  await step('L-1 lost response retried in the browser applies once', async () => {
    const before = progress(SLIME), evBefore = events(SLIME, 'allocate')
    let dropped = 0
    await p.route('**/crawler/identity', async route => {
      if (route.request().method() === 'POST' && dropped === 0) { dropped++; await route.fetch(); return route.abort('failed') }   // server commits; the answer is lost
      return route.continue()
    })
    await add(p, 'Dexterity', 1); await confirm(p); await waitStatus(p, /connection dropped/)
    check(progress(SLIME).a.dex === 1 && events(SLIME, 'allocate') === evBefore + 1, 'the lost request was committed once')
    await stats(p).screenshot({ path: OUT + `${tag}-lost-response.png` })
    check(await stats(p).locator('button:has-text("Confirm allocation")').isEnabled(), 'controls not wedged')
    await confirm(p); await waitStatus(p, /Attribute points saved/)
    await p.unroute('**/crawler/identity')
    const after = progress(SLIME)
    check(after.a.dex === 1 && after.v === before.v + 1 && events(SLIME, 'allocate') === evBefore + 1, `applied once: dex ${after.a.dex}, version ${before.v}→${after.v}`)
    return `dropped ${dropped}; retry replayed; DEX 1, one event, version +1`
  })

  await step('L-1 stale tab refused, then recovers without a manual reload', async () => {
    const p2 = await p.context().newPage(); wire(p2); await openStats(p2)
    await add(p2, 'Wisdom', 1); await confirm(p2); await waitStatus(p2, /Attribute points saved/)
    await add(p, 'Charisma', 1); await confirm(p); await waitStatus(p, /progress changed in another tab/)
    await p.waitForFunction(() => /points 1/.test(document.querySelector('[data-attribute=wis] .ca-break')?.textContent ?? ''), null, { timeout: 15000 })
    if (!(await stats(p).locator('button:has-text("Confirm allocation")').isEnabled())) await add(p, 'Charisma', 1)
    await confirm(p); await waitStatus(p, /Attribute points saved/)
    const a = progress(SLIME).a; await p2.close()
    check(a.wis === 1 && a.cha === 1, `wis ${a.wis} cha ${a.cha}`)
    return 'stale allocation refused; fresh values loaded; next allocation saved'
  })

  await step('evolution selection uses the unlocked artwork', async () => {
    await open(p)
    await panel(p).locator('button:has-text("vanguard · Lv 10")').click(); await waitStatus(p, /Evolution selection saved/)
    await open(p)
    const src = await panel(p).locator('img').getAttribute('src')
    check(/vanguard/.test(src) && progress(SLIME).st === 'vanguard', `portrait ${src}`)
    check(await panel(p).locator('button:has-text("ascended · Lv 20")').isDisabled(), 'locked stage disabled')
    await panel(p).screenshot({ path: OUT + `${tag}-evolution-vanguard.png` })
    return src
  })

  await step('S3 level-lowering correction keeps progress', async () => {
    const before = progress(SLIME); ops('undo-last', SLIME); await open(p)
    const lvl = Number(sql(`select level from students where user_id='${SLIME}'`)), after = progress(SLIME)
    check(lvl < before.h && after.h === before.h && JSON.stringify(after.a) === JSON.stringify(before.a) && after.st === 'vanguard', 'kept')
    check(await panel(p).getByText(`Lifetime highest level: ${before.h}`).count() === 1, 'page shows lifetime level')
    return `XP level now ${lvl}; lifetime ${after.h}, allocations and vanguard kept`
  })

  await step('S4 season reset preserves lifetime progression', async () => {
    const before = progress(SLIME); ops('season'); await open(p)
    const s = sql(`select xp||'/'||level||'/'||current_floor from students where user_id='${SLIME}'`), after = progress(SLIME)
    check(s === '0/1/1' && after.h === before.h && after.st === 'vanguard', `student ${s}`)
    await panel(p).screenshot({ path: OUT + `${tag}-after-season-reset.png` })
    return `xp/level/floor ${s}; lifetime ${after.h}; vanguard kept`
  })

  await step('S5 / L-2 either Ascension table missing: page renders without the panel; restored: panel returns', async () => {
    const out = []
    for (const t of ['ascension_events', 'ascension_progress']) {
      sql(`alter table ${t} rename to ${t}_e2e_hold`)
      try {
        await open(p)
        check(await panel(p).count() === 0, 'panel hidden'); check(await p.locator('text=Choose').count() > 0 || (await p.content()).includes('Character'), 'character page still renders')
        const r = JSON.parse(ops('award', SLIME, '10')); out.push(`${t} missing: page ok, panel hidden, XP award ok (xp ${r.xp})`)
      } finally { sql(`alter table ${t}_e2e_hold rename to ${t}`) }
    }
    await open(p); await panel(p).waitFor()
    return out.join('; ') + '; restored: panel shown'
  })

  await step('S7 portrait fallback for a race without evolution art', async () => {
    const { p: d } = await signIn(browser, desktop, DINO); await open(d)
    await panel(d).locator('button:has-text("adventurer · Lv 5")').click(); await waitStatus(d, /Evolution selection saved/)
    await open(d)
    check(await panel(d).getByText('The selected stage has no artwork yet').count() === 1, 'fallback notice')
    const src = await panel(d).locator('img').getAttribute('src')
    check(!/adventurer/.test(src), `fallback portrait ${src}`)
    await panel(d).screenshot({ path: OUT + `${tag}-portrait-fallback.png` })
    return `portrait ${src} with notice`
  })

  await step('tablet layout (iPad Pro 11 emulation)', async () => {
    const dev = ENGINE === 'webkit' ? pw.devices['iPad Pro 11'] : { ...pw.devices['iPad Pro 11'], defaultBrowserType: undefined }
    const { p: t } = await signIn(browser, dev, SLIME); await open(t); await panel(t).waitFor()
    const ov = await overflow(t)
    const small = await panel(t).locator('button').evaluateAll(bs => bs.map(b => b.getBoundingClientRect()).filter(r => r.width && r.height).map(r => Math.round(Math.min(r.width, r.height))))
    await t.screenshot({ path: OUT + `${tag}-tablet-character.png`, fullPage: false })
    await panel(t).screenshot({ path: OUT + `${tag}-tablet-panel.png` })
    await openStats(t); check(await overflow(t) <= 0, 'attributes overflow'); small.push(...await stats(t).locator('button').evaluateAll(bs => bs.map(b => b.getBoundingClientRect()).filter(r => r.width && r.height).map(r => Math.round(Math.min(r.width, r.height)))))
    check(ov <= 0, `horizontal overflow ${ov} px`)
    check(Math.min(...small) >= 48, `touch target ${Math.min(...small)} px < 48`)
    return `overflow ${ov} px; smallest button side ${Math.min(...small)} px (${small.length} buttons)`
  })

  await browser.close()
  fs.writeFileSync(OUT + `${tag}-results.json`, JSON.stringify({ engine: ENGINE, version: browser.version?.() ?? null, log, errs }, null, 2))
  for (const [n, r] of log) console.log(`${String(r).startsWith('FAILED') ? '✘' : '✔'} ${n}: ${r}`)
  console.log(errs.length ? `browser errors:\n${errs.join('\n')}` : 'no browser errors')
  process.exit(log.some(([, r]) => String(r).startsWith('FAILED')) || errs.length ? 1 : 0)
})().catch(e => { console.error(e); for (const [n, r] of log) console.log(`${n}: ${r}`); process.exit(1) })
