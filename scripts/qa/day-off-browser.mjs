/** A snow day after Morning Setup, and one class's makeup, seen by the teacher and by a student of each 8th grade class
 *  (seed: seed-pacing-fixtures.ts, clock 2027-01-21T11:20:00Z, SEED_APART=1; fictional data; all writes are local).
 *  QA_ENGINE=chromium|webkit, QA_VIEWPORT=desktop|landscape|portrait, WebKit: QA_BASE=https://127.0.0.1:3443. */
import { chromium, webkit } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
const engine = process.env.QA_ENGINE ?? 'chromium', viewport = process.env.QA_VIEWPORT ?? 'desktop', base = process.env.QA_BASE ?? 'http://127.0.0.1:3097'
if (!/^https?:\/\/127\.0\.0\.1:\d+$/.test(base)) throw Error('QA_BASE must be a loopback address')
const out = `qa-artifacts/day-off/${engine}-${viewport}`; mkdirSync(out, { recursive: true })
const size = { desktop: { width: 1440, height: 1000 }, landscape: { width: 1180, height: 820 }, portrait: { width: 820, height: 1180 } }[viewport], touch = viewport !== 'desktop'
const steps = [], ok = s => { steps.push(s); console.log('✓', s) }, pageErrors = [], must = (x, m) => { if (!x) throw Error(m) }
const browser = await (engine === 'webkit' ? webkit : chromium).launch({ headless: true, ...(engine === 'webkit' && process.env.QA_WEBKIT ? { executablePath: process.env.QA_WEBKIT } : {}) })
const pages = []
try {
  const person = async who => {
    const ctx = await browser.newContext({ viewport: size, ignoreHTTPSErrors: base.startsWith('https://'), reducedMotion: 'reduce', hasTouch: touch }), p = await ctx.newPage(); pages.push(p)
    p.setDefaultTimeout(15000); p.on('pageerror', e => { if (!/^Fetch API cannot load .* due to access control checks\.$/.test(String(e))) pageErrors.push(who + ': ' + e) }); await p.goto(base, { waitUntil: 'networkidle' }); return p
  }
  const student = async period => {
    const p = await person('student'), d = p.locator('details.ld-all'); await d.locator('summary').click(); const s = d.getByLabel('Demonstration crawler')
    const id = await s.locator('option').evaluateAll((o, period) => o.find(x => /8th/.test(x.textContent) && new RegExp(period).test(x.textContent.split('—')[0]))?.value, period); must(id, `no fictional student in ${period}`)
    await s.selectOption(id); await d.getByRole('button', { name: 'Enter', exact: true }).click(); await p.waitForURL(/\/crawler/); return p
  }
  const t = await person('teacher'); await t.getByRole('button', { name: 'Enter as Teacher' }).click(); await t.waitForURL('**/teacher**')
  const press = l => (touch ? l.tap() : l.click()), go = async (p, url) => { const visit = () => p.goto(base + url, { waitUntil: 'networkidle' }); await visit().catch(async e => { if (!/interrupted by another navigation/.test(String(e))) throw e; await p.waitForLoadState('networkidle'); await visit() }) }
  const one = await student('Period 1'), two = await student('Period 2'), bell = p => p.getByRole('region', { name: 'Daily Bell Work' }), shot = (p, n) => p.screenshot({ path: `${out}/${n}.png`, fullPage: true })
  const calendar = async (choice, save = true) => {
    await go(t, '/teacher/calendar'); const panel = t.locator('.ac-panel'); await press(t.getByRole('button', { name: /^Thursday, January 21, 2027:/ })); await press(panel.getByRole('button', { name: new RegExp('^' + choice) }))
    if (save) { const b = panel.getByRole('button', { name: 'Save this change' }); await b.waitFor(); const text = await panel.locator('.ac-effects').innerText(); await shot(t, `calendar-${choice.toLowerCase()}`); await press(b); await panel.getByRole('status').filter({ hasText: 'Saved' }).waitFor(); return text }
    return panel
  }
  const links = {}, work = async period => { // the page remembers the class, so both addresses are read once
    if (!links[period]) { await go(t, '/teacher/bell-work'); for (const a of await t.locator('main .choose-class a').all()) links[(await a.innerText()).trim()] = await a.getAttribute('href') }
    must(links[period], 'no link for ' + period); await go(t, links[period]); return t.locator('main').innerText() }
  const clock = async time => { await go(t, '/teacher/rehearsal'); await t.getByLabel('Exact time').fill(time); await press(t.getByRole('button', { name: 'Set time' })); await t.waitForFunction(x => document.querySelector('.rc-time')?.textContent.startsWith(x), String(Number(time.slice(0, 2))) + time.slice(2)) }

  // One makeup for Period 2, then the whole morning is confirmed.
  await go(t, '/teacher/curriculum/calendar?g=8th'); const cls = t.getByRole('region', { name: 'Classes that need attention' }), item = cls.locator('ul > li').filter({ hasText: 'still needs Lesson 7' })
  must(/Period 2/.test(await item.innerText()), 'Period 2 missed lesson 7'); await press(item.getByRole('button', { name: 'Plan a makeup' })); await item.getByLabel(/Makeup day, only for/).fill('2027-01-21'); await press(t.getByRole('button', { name: 'Save this change' })); await t.locator('.pp-msg').filter({ hasText: 'only: makeup of Lesson 7' }).waitFor()
  await go(t, '/teacher/display'); t.once('dialog', d => d.accept()); await press(t.getByRole('button', { name: 'Confirm All Lessons' })); await t.locator('p').filter({ hasText: '8th: Confirmed.' }).waitFor({ timeout: 30000 }); ok('Period 2 has a makeup today; all three grades are confirmed')

  // The snow day, before anything opened.
  const text = await calendar('Off'); must(/Bell Work/.test(text), 'the preview names the prepared Bell Work'); ok('today is set to Off after Morning Setup; the preview names the prepared Bell Work')
  await clock('09:30'); for (const [p, n] of [[one, 'period-1'], [two, 'period-2']]) { await go(p, '/crawler'); must(!/Submit Bell Work/.test(await p.locator('body').innerText()), 'no Bell Work on a day off'); await shot(p, `off-${n}`) }
  for (const n of ['Period 1', 'Period 2']) { const x = await work(n); await shot(t, 'off-bell-work-' + n.replace(' ', '-')); must(!/Fixture question|Fixture 8th lesson/.test(x), 'no Bell Work may be open for ' + n) } ok('at 9:30 on the day off neither student has Bell Work, and the teacher sees nobody who owes any')

  // School opens after all, early enough: the clock goes back to before the first bell.
  await clock('06:30'); await calendar('Automatic'); ok('the day is opened again')
  await clock('08:58'); for (const [n, l] of [['Period 1', 11], ['Period 2', 7]]) { const x = await work(n); await shot(t, 'open-bell-work-' + n.replace(' ', '-')); must(new RegExp(`lesson ${l}|8-${l}\\b`).test(x), `${n} must have lesson ${l} again`) } ok('the prepared Bell Work of both classes is back')
  await clock('09:16'); await go(one, '/crawler'); await bell(one).waitFor(); await shot(one, 'open-period-1'); must(/8-11/.test(await bell(one).innerText()), 'Period 1 has the grade lesson 11'); ok('Period 1 has the Bell Work of the grade’s lesson again')
  await bell(one).locator('textarea:not([readonly])').fill('Fictional answer after the snow day'); await press(bell(one).getByRole('button', { name: 'Submit Bell Work' })); await bell(one).getByRole('status').filter({ hasText: /Response saved/ }).waitFor(); ok('the student submits an answer')
  const panel = await calendar('Off', false); await panel.getByText(/teaching history and cannot be closed/).first().waitFor(); must(!(await panel.getByRole('button', { name: 'Save this change' }).count()), 'Off must not be offered'); await shot(t, 'off-refused'); ok('with an answer the day can no longer be set to Off, and the page says why')
  await t.goto(base + '/teacher/rehearsal', { waitUntil: 'networkidle' }); const sel = t.locator('#clock select'), v = await sel.locator('option').evaluateAll(o => o.find(x => /8th/.test(x.textContent) && /Period 2/.test(x.textContent))?.value); await sel.selectOption(v); await press(t.getByRole('button', { name: 'Class start' })); await t.waitForLoadState('networkidle'); await t.waitForTimeout(1500)
  await go(two, '/crawler'); await bell(two).waitFor(); await shot(two, 'open-period-2'); must(/8-7\b/.test(await bell(two).innerText()), 'Period 2 has its makeup, lesson 7'); ok('Period 2 has the Bell Work of its makeup, not of the grade’s lesson')
  must(!pageErrors.length, pageErrors.join('\n')); ok('no page errors')
  writeFileSync(`${out}/result.json`, JSON.stringify({ engine, version: browser.version(), viewport, touch, passed: steps.length, steps }, null, 1)); console.log(`${steps.length} checks passed (${engine} ${browser.version()}, ${viewport})`)
} catch (e) { for (const [i, p] of pages.entries()) await p.screenshot({ path: `${out}/failure-${i}.png`, fullPage: true }).catch(() => {}); throw e } finally { await browser.close() }
