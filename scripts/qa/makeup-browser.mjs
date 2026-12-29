/** Makeup lessons for one class, catch-up decisions and a class with its own plan, in a real browser on a local fictional database.
 *  Seed and serve with FAKE_NOW=2027-01-21T11:20:00Z (Thursday, 6:20 in the morning): SEED_APART=1 seed-pacing-fixtures.ts.
 *  QA_ENGINE=chromium|webkit, QA_VIEWPORT=desktop|landscape|portrait, WebKit: QA_BASE=https://127.0.0.1:3443. QA_SCALE for people. */
import { chromium, webkit } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
const engine = process.env.QA_ENGINE ?? 'chromium', viewport = process.env.QA_VIEWPORT ?? 'desktop', base = process.env.QA_BASE ?? 'http://127.0.0.1:3097'
if (!/^https?:\/\/127\.0\.0\.1:\d+$/.test(base)) throw Error('QA_BASE must be a loopback address')
const out = `qa-artifacts/makeup/${engine}-${viewport}`; mkdirSync(out, { recursive: true })
const size = { desktop: { width: 1440, height: 900 }, portrait: { width: 820, height: 1180 }, landscape: { width: 1180, height: 820 } }[viewport], touch = viewport !== 'desktop'
const steps = [], ok = s => { steps.push(s); console.log('✓', s) }, pageErrors = [], must = (x, m) => { if (!x) throw Error(m) }
const browser = await (engine === 'webkit' ? webkit : chromium).launch({ headless: true, ...(engine === 'webkit' && process.env.QA_WEBKIT ? { executablePath: process.env.QA_WEBKIT } : {}) })
try {
  const ctx = await browser.newContext({ viewport: size, ignoreHTTPSErrors: base.startsWith('https://'), reducedMotion: 'reduce', hasTouch: touch, deviceScaleFactor: Number(process.env.QA_SCALE ?? 1) })
  const t = await ctx.newPage(); t.setDefaultTimeout(12000); t.on('pageerror', e => { if (!/^Fetch API cannot load .* due to access control checks\.$/.test(String(e))) pageErrors.push(String(e)) })
  let shots = 0; const shot = async name => { const y = await t.evaluate(() => { const y = scrollY; if (y) scrollTo(0, 0); return y }); await t.screenshot({ path: `${out}/${String(++shots).padStart(2, '0')}-${name}.png`, fullPage: true }); if (y) await t.evaluate(v => scrollTo(0, v), y) }
  await t.goto(base, { waitUntil: 'domcontentloaded' }); await t.getByRole('button', { name: 'Enter as Teacher' }).click(); await t.waitForURL('**/teacher**')
  const go = async url => { const visit = () => t.goto(url, { waitUntil: 'networkidle' }); await visit().catch(async e => { if (!/interrupted by another navigation/.test(String(e))) throw e; await t.waitForLoadState('networkidle'); await visit() }) }
  const open = async g => { await go(`${base}/teacher/curriculum/calendar?g=${g}`); await t.getByRole('heading', { name: 'Curriculum Pacing Calendar', level: 1 }).waitFor() }
  const press = l => (touch ? l.tap() : l.click()), cell = d => t.locator(`td[data-day="2027-${d}"]`), cls = t.getByRole('region', { name: 'Classes that need attention' }), status = t.locator('.pp-msg'), item = text => cls.locator('ul > li').filter({ hasText: /^Lesson/.test(text) ? 'still needs ' + text : text })
  const saved = async text => { await press(t.getByRole('button', { name: 'Save this change' })); await status.filter({ hasText: text }).waitFor(); await t.waitForLoadState('networkidle') }
  const fits = async () => { const wide = await t.evaluate(() => document.documentElement.scrollWidth - innerWidth); must(wide <= 0, `horizontal overflow ${wide}px`) }

  // One 8th grade class missed lesson 7. Its makeup goes on today, where the grade has lesson 11.
  await open('8th'); await item('Lesson 7: For Loops').getByText('No makeup is planned.').waitFor(); const who = (await item('Lesson 7').locator('strong').first().textContent()).trim(); await shot('needs'); ok(`${who} still needs lesson 7, with the reason`)
  await press(item('Lesson 7').getByRole('button', { name: 'Plan a makeup' })); await item('Lesson 7').getByLabel(/Makeup day, only for/).fill('2027-01-21')
  await cls.getByText(/instead of Lesson 11: Debugging, with its own display and Bell Work, and then still needs that lesson/).waitFor(); await cls.getByText('The other classes get no extra work and keep their lessons.').waitFor(); await fits(); await shot('plan-makeup')
  await saved(`${who} only: makeup of Lesson 7`); await cell('01-21').getByRole('button', { name: new RegExp(`${who} makeup: Lesson 7`) }).waitFor(); await item('Lesson 11: Debugging').getByText('it has the makeup of').waitFor(); await shot('makeup-planned'); ok('the makeup is planned for that class only; the lesson it replaces is listed as still needed')

  // Morning Setup: the grade's lesson for the grade, the makeup for this class.
  await go(base + '/teacher/display'); const card = g => t.locator(`#prepare-${g}`); await card('8th').getByText(`${who} only: makeup of`).waitFor(); await card('8th').getByText(/It still needs .*lesson 11 afterwards/).waitFor()
  must(/Debugging/.test(await card('8th').locator('select').first().evaluate(x => x.selectedOptions[0].textContent)), 'the grade keeps lesson 11')
  await card('7th').getByText('has another lesson in its own plan today').waitFor(); must(await card('7th').getByLabel(/Keep its own lesson/).isChecked(), 'its own lesson is the default'); await card('7th').getByText('Earlier lessons need a decision.').waitFor(); await fits(); await shot('morning-setup'); ok('Morning Setup names the makeup, the class with its own plan and earlier open lessons')
  t.once('dialog', d => d.accept()); await press(t.getByRole('button', { name: 'Confirm All Lessons' })); await t.locator('p').filter({ hasText: '8th: Confirmed.' }).waitFor({ timeout: 30000 }); await t.locator('p').filter({ hasText: '7th: Confirmed.' }).waitFor(); await t.waitForLoadState('networkidle'); await go(base + '/teacher/display')
  const show = card('8th').getByRole('button', { name: `Show ${who} on projector` }); await press(show); await card('8th').getByRole('button', { name: `Showing ${who} on projector` }).waitFor(); await shot('morning-confirmed')
  const p = await ctx.newPage(); p.setDefaultTimeout(12000); await p.goto(base + '/display/remote', { waitUntil: 'networkidle' }); const frame = p.frameLocator('iframe').first(); await frame.getByText('Fixture 8th lesson 7').first().waitFor(); await p.screenshot({ path: `${out}/projector-one-class.png` })
  await press(card('8th').getByRole('button', { name: 'Show 8th Grade on projector' })); await frame.getByText('Fixture 8th lesson 11').first().waitFor(); await p.screenshot({ path: `${out}/projector-grade.png` }); await p.close(); ok('the projector shows the makeup for this class and the grade’s lesson for the grade')

  // Afterwards: mark each class for what it had; the replaced lesson gets its own decision.
  await open('8th'); await item('Lesson 7').getByText('Its makeup is prepared for').waitFor(); await press(item('Lesson 7').getByRole('button', { name: 'Mark taught' })); await saved('Lesson 7'); await item('Lesson 7').waitFor({ state: 'detached' }); ok('the makeup is marked taught for this class')
  await press(item('Lesson 11').getByRole('button', { name: 'Not needed' })); await cls.getByText(`${who} does not need Lesson 11`).waitFor(); await cls.getByText('is not taught this lesson. The other classes keep it.').waitFor(); await shot('not-needed'); await saved('does not need Lesson 11'); await cls.waitFor({ state: 'detached' })
  await press(status.getByRole('button', { name: 'Undo' })); await status.filter({ hasText: 'Undone' }).waitFor(); await item('Lesson 11').waitFor(); ok('“not needed” is recorded for this class and can be undone')

  // 7th grade: one class has a plan of its own. Every difference is a decision.
  await open('7th'); const apart = item('has its own lesson plan'); await apart.waitFor(); await t.getByRole('region', { name: 'Lessons nobody has marked' }).waitFor(); await press(apart.getByRole('button', { name: 'Match the grade’s plan' })); await apart.getByText('decisions left').waitFor(); must(await t.getByRole('button', { name: 'Save this change' }).count() === 0, 'nothing can be saved before every decision'); await shot('own-plan')
  const decide = apart.locator('.pp-align > ul > li'); const n = await decide.count(); must(n === 2, `expected 2 decisions, found ${n}`); for (let i = 0; i < n; i++) { const b = decide.nth(i).getByRole('button').first(), box = await b.boundingBox(); must(box.height >= 43.5, 'tap target ' + box.height); await press(b) }
  await t.getByRole('button', { name: 'Save this change' }).waitFor(); await fits(); await shot('own-plan-decided'); await saved('follows the grade’s plan again'); await apart.waitFor({ state: 'detached' }); await shot('own-plan-after'); ok(`${n} differences decided one by one; the class follows the grade again`)

  await go(base + '/teacher/curriculum/dashboard?g=8th'); must(!(await t.getByText('Plan setup or alignment needed').count()), 'the dashboard still counts the grade together'); await shot('dashboard'); ok('the dashboard keeps counting the grade as one plan')
  must(!pageErrors.length, pageErrors.join('\n')); ok('no horizontal overflow, no page errors')
  writeFileSync(`${out}/result.json`, JSON.stringify({ engine, version: browser.version(), viewport, touch, passed: steps.length, steps }, null, 1)); console.log(`${steps.length} checks passed (${engine} ${browser.version()}, ${viewport})`)
} catch (e) {
  writeFileSync(`${out}/result.json`, JSON.stringify({ engine, viewport, passed: false, steps, error: String(e), pageErrors }, null, 1)); console.error('FAIL', e.message.slice(0, 900), (e.stack.match(/browser\.mjs:\d+/g) ?? []).slice(-1)[0]); process.exitCode = 1
  await browser.contexts()[0]?.pages()[0]?.screenshot({ path: `${out}/failure.png`, fullPage: true }).catch(() => {})
} finally { await browser.close() }
