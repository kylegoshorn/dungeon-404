/** Full-class rehearsal, browser step: one fictional student on an iPad-sized browser against the rehearsal database.
 *   looks    every race as boy, girl and "not chosen yet", wearing something in every slot, with fitted equipment off and on
 *   session  what a school day costs an iPad: downloads, decoded pictures, memory over repeated navigation
 *   outage   the database goes away during class and comes back
 *  A browser on a computer, not a physical iPad. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import postgres from 'postgres'
import { hashSecret } from '../../src/lib/seed.ts'
import { EQUIP_SLOTS } from '../../src/lib/game/engine.ts'
const { chromium, webkit } = createRequire(import.meta.url)('playwright')

const engine = process.env.QA_ENGINE ?? 'chromium', step = process.env.FULL_CLASS_STEP!, base = process.env.QA_BASE ?? process.env.FULL_CLASS_BASES!.split(',')[0], out = process.env.FULL_CLASS_OUT!
mkdirSync(out, { recursive: true })
const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} })
const cls = (JSON.parse(readFileSync(process.env.FULL_CLASS_SEED!, 'utf8')) as { classes: { id: string; grade: string; period: string }[] }).classes[0]
const [user] = await sql`insert into app_users(role, username, display_name, password_hash, is_demo) values ('student', ${'fictional-' + engine + step}, 'Fern A.', ${hashSecret('402917')}, false) returning id`
const name = { first: engine === 'webkit' ? 'Wanda' : 'Cora', initial: step === 'looks' ? 'A' : 'B' }
await sql`insert into students(user_id, classroom_id, crawler_name, real_name, first_name, last_initial) values (${user.id}, ${cls.id}, ${'Lantern_' + engine + step.length}, ${name.first + ' ' + name.initial + '.'}, ${name.first}, ${name.initial})`
const browser = await (engine === 'webkit' ? webkit : chromium).launch()
const page = await (await browser.newContext({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true, ignoreHTTPSErrors: base.startsWith('https') })).newPage()
const errors: string[] = [], failures: string[] = []
page.on('pageerror', (e: Error) => { if (!/Load failed|access control/.test(String(e))) errors.push(`${e} at ${page.url()}`) })
const trail: string[] = []
page.on('console', (m: { type(): string; text(): string }) => { if (m.type() === 'error') trail.push(m.text().slice(0, 1200)) })
page.on('pageerror', (e: Error) => trail.push('uncaught ' + e + ' ' + String(e.stack).slice(0, 600)))
page.on('response', (r: { status(): number; url(): string }) => { if (r.status() >= 400) failures.push(`${r.status()} ${r.url().replace(base, '')}`) })
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
let bad = 0
const check = (label: string, pass: boolean, detail = '') => { if (!pass) bad++; console.log(`${pass ? '✓' : '✗'} ${label}${detail ? ': ' + detail : ''}`) }

try {
  await page.goto(base + '/'); await page.waitForLoadState('networkidle')
  await page.getByLabel('First name').fill(name.first); await page.getByLabel('Last initial').fill(name.initial)
  await page.locator('input[name=code]').first().fill('402917'); await page.locator('input[name=code]').first().press('Enter'); await page.waitForURL(/\/crawler/)

  if (step === 'looks') {
    const races = await sql`select id, name from content where kind='race' and status='published' order by id`
    const gear = Object.fromEntries(await Promise.all(EQUIP_SLOTS.map(async slot => [slot, (await sql`select id from content where status='published' and (slot=${slot} or kind=${slot}) order by id`).map(r => r.id as string)]))) as Record<string, string[]>
    console.log(`${races.length} races; pieces per slot: ${Object.entries(gear).map(([k, v]) => `${k} ${v.length}`).join(', ')}`)
    check('30 races, and something for every slot', races.length === 30 && Object.values(gear).every(v => v.length > 0))
    const worn = new Set<string>(), problems: string[] = []; let n = 0
    for (const fitted of [false, true]) {
      const [on] = await sql`update settings set config = jsonb_set(config, '{premium}', coalesce(config->'premium','{}') || ${sql.json({ fitted })}) returning config->'premium' as p`; if (on?.p?.fitted !== fitted) throw Error('switch not set')
      for (const race of races) for (const look of ['boy', 'girl', null]) {
        const outfit = Object.fromEntries(EQUIP_SLOTS.map(s => [s, gear[s][n % gear[s].length]])); n++; Object.values(outfit).forEach(id => worn.add(id))
        await sql`update students set race_id=${race.id}, equipped=${sql.json(outfit)}, prefs = ${sql.json(look ? { appearance: look } : {})} where user_id=${user.id}`
        await page.goto(base + '/crawler/inventory', { waitUntil: 'load' }); await page.locator('#equipment .spotlight').waitFor()
        const r = await page.evaluate(async () => {
          const box = document.querySelector('#equipment .spotlight'); if (!box) return { box: false, broken: [] as string[], pictures: 0, drawn: 0, size: 0 }
          const pics = [...box.querySelectorAll('img')]; await Promise.all(pics.map(i => i.decode().catch(() => {})))
          const r = box.getBoundingClientRect()
          return { box: true, broken: pics.filter(i => !i.naturalWidth).map(i => i.src), pictures: pics.length, drawn: box.querySelectorAll('svg').length, size: Math.round(Math.min(r.width, r.height)) }
        })
        if (!r.box || r.broken.length || r.pictures + r.drawn === 0 || r.size < 120) problems.push(`${race.id} ${look} ${JSON.stringify(r)}`)
        if (n % 36 === 1) await page.locator('#equipment .spotlight').screenshot({ path: `${out}/look-${engine}-${fitted ? 'fitted' : 'classic'}-${race.id}-${look}.png` })
      }
    }
    check(`${n} looks drawn, none blank or broken`, !problems.length, problems.slice(0, 5).join(' | '))
    check('every piece of equipment was worn at least once', worn.size === new Set(Object.values(gear).flat()).size, `${worn.size} pieces`)
  } else if (step === 'outage') {
    // The database goes away in the middle of class and comes back. Nothing private or unreadable is shown, and Try again works.
    const admin = postgres(process.env.DATABASE_URL!.replace(/\/[^/]*$/, '/postgres'), { max: 1, onnotice: () => {} })
    const down = async () => { await admin`alter database d404_full_class with allow_connections false`; await admin`select pg_terminate_backend(pid) from pg_stat_activity where datname='d404_full_class'` }
    const up = async () => { await admin`alter database d404_full_class with allow_connections true` }
    const readable = () => page.evaluate(() => { const h = document.querySelector('h1, h2')!, rgb = (c: string) => c.match(/[\d.]+/g)!.slice(0, 3).map(Number), lum = (c: number[]) => { const [r, g, b] = c.map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b }
      let e: Element | null = h, bg = ''; while (e && (!bg || /, 0\)|transparent/.test(bg))) { bg = getComputedStyle(e).backgroundColor; e = e.parentElement }
      const [a, b] = [lum(rgb(getComputedStyle(h).color)), lum(rgb(bg))].sort((x, y) => y - x); return { heading: h.textContent, contrast: +((a + .05) / (b + .05)).toFixed(1), text: document.body.innerText.slice(0, 400) } })
    for (const [how, go] of [['tapping a link', () => page.locator('nav a[href="/crawler/inventory"]').first().click()], ['reloading', () => page.reload()]] as const) {
      await page.goto(base + '/crawler', { waitUntil: 'networkidle' }); await down()
      await go(); await page.waitForTimeout(2500)
      const r = await readable(); await page.screenshot({ path: `${out}/outage-${engine}-${how.replace(' ', '-')}.png` })
      check(`${how} while the database is away: a readable page that says what to do`, r.heading === 'This page did not load' && r.contrast >= 4.5, `"${r.heading}", contrast ${r.contrast}`)
      check(`${how}: no technical details`, !/postgres|sql|digest|stack|connection|127\.0/i.test(r.text))
      await up(); await page.waitForTimeout(500)
      const again = page.getByRole('button', { name: 'Try again' }); if (await again.count()) { await again.click(); await page.waitForLoadState('networkidle') } else await page.reload({ waitUntil: 'networkidle' })
      check(`${how}: Try again brings the page back, still signed in`, await page.locator('nav a[href="/crawler/inventory"]').count() > 0)
    }
    await admin.end(); errors.length = failures.length = 0 // the failures above were made on purpose
  } else {
    const paths = ['/crawler', '/crawler/identity', '/crawler/inventory', '/crawler/collection', '/crawler/loot', '/crawler/map', '/crawler/leaderboards', '/crawler/character', '/crawler/codex']
    const [race] = await sql`select id from content where kind='race' order by id limit 1`
    await sql`update students set race_id=${race.id}, xp=900, level=5, prefs=${sql.json({ appearance: 'girl' })} where user_id=${user.id}`
    await sql`insert into inventory(student_id, content_id) select ${user.id}, id from content where status='published' and kind in ('item','companion','title','frame','background') on conflict do nothing`
    const rows: Record<string, unknown>[] = [], slow: Record<string, unknown>[] = []
    let bytes = 0, requests = 0, images = 0, ahead = 0; const links = new Set<string>()
    const work = async () => Number((await sql`select xact_commit + xact_rollback as n from pg_stat_database where datname = current_database()`)[0].n)
    const cdp = engine === 'chromium' ? await page.context().newCDPSession(page) : null
    if (cdp) { await cdp.send('Network.enable'); const img = new Set<string>()
      cdp.on('Network.responseReceived', (e: { type: string; requestId: string; response: { url: string } }) => { requests++; if (e.response.url.includes('_rsc=')) { ahead++; links.add(new URL(e.response.url).pathname) } if (e.type === 'Image') img.add(e.requestId) })
      cdp.on('Network.loadingFinished', (e: { requestId: string; encodedDataLength: number }) => { bytes += e.encodedDataLength; if (img.has(e.requestId)) images += e.encodedDataLength }) }
    if (process.env.NO_AHEAD) await page.route(/_rsc=/, (r: { request(): { headers(): Record<string, string> }; abort(): unknown; continue(): unknown }) => r.request().headers()['next-router-prefetch'] ? r.abort() : r.continue())
    for (const visit of [1, 2]) for (const p of paths) {
      bytes = requests = images = ahead = 0; links.clear(); const t = Date.now(), before = await work()
      await page.goto(base + p, { waitUntil: 'networkidle' })
      const d = await page.evaluate(() => { const pics = [...document.images].filter(i => i.naturalWidth), seen = new Map(pics.map(i => [i.currentSrc, i.naturalWidth * i.naturalHeight * 4])); return { pictures: pics.length, decodedMB: +([...seen.values()].reduce((a, b) => a + b, 0) / 1048576).toFixed(1), offscreen: pics.filter(i => i.getBoundingClientRect().top > innerHeight * 3).length, oversize: pics.filter(i => i.clientWidth && i.naturalWidth > i.clientWidth * devicePixelRatio * 1.9 && i.naturalWidth > 400).map(i => `${i.currentSrc.split('/').pop()} ${i.naturalWidth}→${i.clientWidth}`).slice(0, 4), nodes: document.querySelectorAll('*').length } })
      rows.push({ visit, page: p, ms: Date.now() - t, requests, ahead, aheadOf: [...links].join(' '), database: await sleep(700).then(work) - before, kB: Math.round(bytes / 1024), imagekB: Math.round(images / 1024), ...d })
    }
    console.table(rows)
    // A slow start: nothing saved, weak shared Wi-Fi (3 Mbit/s, 100 ms away) and a processor four times slower than this computer.
    if (cdp) for (const p of ['/', '/crawler', '/crawler/inventory']) {
      const cold = await browser.newContext({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true, storageState: await page.context().storageState() }), q = await cold.newPage(), c = await cold.newCDPSession(q)
      if (p === '/') await cold.clearCookies()
      let down = 0; await c.send('Network.enable'); c.on('Network.loadingFinished', (e: { encodedDataLength: number }) => { down += e.encodedDataLength })
      await c.send('Network.emulateNetworkConditions', { offline: false, latency: 100, downloadThroughput: 375000, uploadThroughput: 125000 }); await c.send('Emulation.setCPUThrottlingRate', { rate: 4 })
      const t = Date.now(); await q.goto(base + p, { waitUntil: 'commit' }); await q.locator('main, h1').first().waitFor(); const seen = Date.now() - t
      await q.waitForFunction(() => { const e = document.querySelector('main button, main input, main a'); return e && Object.keys(e).some(k => k.startsWith('__reactProps$')) }, undefined, { timeout: 30000 }); const ready = Date.now() - t
      await q.waitForLoadState('networkidle'); slow.push({ page: p, seen, ready, everything: Date.now() - t, kB: Math.round(down / 1024) }); await cold.close()
    }
    if (slow.length) console.table(slow)
    // Tap around inside the app, as a student does, and see whether memory settles.
    const heap: number[] = [], nodes: number[] = []
    const nav = await page.evaluate(() => [...document.querySelectorAll('nav a[href^="/crawler"]')].map(a => a.getAttribute('href')!)), tour = [...new Set(nav)] as string[]
    for (let lap = 0; lap < 12; lap++) {
      for (const href of tour) { await page.locator(`nav a[href="${href}"]`).first().evaluate((a: HTMLElement) => a.click()); await page.waitForURL(base + href, { timeout: 10000 }).catch(() => failures.push('navigation to ' + href)); await page.waitForTimeout(150) } // Safari itself stops a page that changes address 100 times in 10 seconds; no person does

      if (cdp) { await cdp.send('HeapProfiler.collectGarbage'); const m = await cdp.send('Memory.getDOMCounters'), h = await cdp.send('Runtime.getHeapUsage'); heap.push(+(h.usedSize / 1048576).toFixed(1)); nodes.push(m.nodes) }
    }
    console.log(`${tour.length * 12} taps through ${tour.join(' ')}`)
    if (cdp) { console.log('memory after each lap, MB:', heap.join(' ')); console.log('page elements kept:', nodes.join(' ')); check('memory settles: the last four laps are within 10% of the four before', Math.max(...heap.slice(8)) <= Math.max(...heap.slice(4, 8)) * 1.1) }
    writeFileSync(`${out}/session-${engine}.json`, JSON.stringify({ rows, slow, heap, nodes }, null, 1))
  }
  check('no page errors', !errors.length, errors.slice(0, 3).join(' | ')); check('no failed downloads', !failures.length, [...new Set(failures)].slice(0, 6).join(' | '))
} catch (e) { bad++; console.error('✗', e, page.url(), trail.slice(-6)); await page.screenshot({ path: `${out}/stopped-${engine}-${step}.png` }).catch(() => {}) } finally { await browser.close(); await sql.end(); process.exitCode = bad ? 1 : 0 }
