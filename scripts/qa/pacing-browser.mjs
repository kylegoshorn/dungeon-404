/** Curriculum Pacing Calendar (Stage B) in a real browser on a local fictional database. Seed and serve at the same pinned time:
 *  seed-pacing-fixtures.ts with FAKE_NOW=2027-01-21T11:20:00Z (Thursday, 6:20 in the morning).
 *  QA_ENGINE=chromium|webkit, QA_VIEWPORT=desktop|landscape|portrait, WebKit: QA_BASE=https://127.0.0.1:3443. QA_SCALE for people. */
import { chromium, webkit } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
const engine = process.env.QA_ENGINE ?? 'chromium', viewport = process.env.QA_VIEWPORT ?? 'desktop', base = process.env.QA_BASE ?? 'http://127.0.0.1:3097'
if (!/^https?:\/\/127\.0\.0\.1:\d+$/.test(base)) throw Error('QA_BASE must be a loopback address')
const out = `qa-artifacts/pacing/${engine}-${viewport}`; mkdirSync(out, { recursive: true })
const size = { desktop: { width: 1440, height: 900 }, portrait: { width: 820, height: 1180 }, landscape: { width: 1180, height: 820 } }[viewport], touch = viewport !== 'desktop'
const steps = [], ok = s => { steps.push(s); console.log('✓', s) }, pageErrors = [], must = (x, m) => { if (!x) throw Error(m) }
const browser = await (engine === 'webkit' ? webkit : chromium).launch({ headless: true, ...(engine === 'webkit' && process.env.QA_WEBKIT ? { executablePath: process.env.QA_WEBKIT } : {}) })
try {
  const ctx = await browser.newContext({ viewport: size, ignoreHTTPSErrors: base.startsWith('https://'), reducedMotion: 'reduce', hasTouch: touch, deviceScaleFactor: Number(process.env.QA_SCALE ?? 1) })
  const t = await ctx.newPage(); t.setDefaultTimeout(12000); t.on('pageerror', e => { if (!/^Fetch API cannot load .* due to access control checks\.$/.test(String(e))) pageErrors.push(String(e)) })
  let shots = 0; const shot = async (name, full = true) => { const y = await t.evaluate(() => { const y = scrollY; if (y) scrollTo(0, 0); return y }); await t.screenshot({ path: `${out}/${String(++shots).padStart(2, '0')}-${name}.png`, fullPage: full }); if (y) await t.evaluate(v => scrollTo(0, v), y) }
  await t.goto(base, { waitUntil: 'domcontentloaded' }); await t.getByRole('button', { name: 'Enter as Teacher' }).click(); await t.waitForURL('**/teacher**')
  // Leaving while a saved page still refreshes itself: WebKit then reloads that page and cancels the first goto.
  const go = async url => { const visit = () => t.goto(url, { waitUntil: 'networkidle' }); await visit().catch(async e => { if (!/interrupted by another navigation/.test(String(e))) throw e; await t.waitForLoadState('networkidle'); await visit() }) }
  const open = async (g = '8th', name = 'Curriculum Pacing Calendar') => { await go(`${base}/teacher/curriculum/calendar?g=${g}`); await t.getByRole('heading', { name, level: 1 }).waitFor() }
  const panel = t.locator('.pp-panel'), press = l => (touch ? l.tap() : l.click()), cell = d => t.locator(`td[data-day="2027-${d}"]`), sum = t.locator('.pp-sum')
  const lesson = n => t.getByRole('button', { name: new RegExp(`^Lesson ${n}:`) }), act = n => panel.getByRole('button', { name: n, exact: true }), status = () => t.locator('.pp-msg')
  const on = async (d, n) => { const has = await cell(d).locator('.pp-line b').allTextContents(); must(n === null ? !has.length : has.includes(String(n)), `${d}: expected lesson ${n}, found ${has}`) }
  const saved = async text => { await press(t.getByRole('button', { name: 'Save this change' })); await status().filter({ hasText: text }).waitFor(); await t.waitForLoadState('networkidle') }
  const until = (d, n) => t.waitForFunction(([d, n]) => [...document.querySelectorAll(`td[data-day="2027-${d}"] .pp-line b`)].some(b => b.textContent === String(n)), [d, n])
  /** The way this device moves a lesson: drag with a mouse, tap Move and then the day on an iPad. */
  const move = async (n, from, to) => {
    if (!touch) { await cell(from).locator('.pp-card').first().dragTo(cell(to), { targetPosition: { x: 60, y: 20 } }); await panel.getByText('New day:').waitFor(); return }
    await press(lesson(n)); await press(act('Move')); await t.getByText('Choose a new day for').waitFor(); const b = cell(to).getByRole('button', { name: /^Move to/ }), box = await b.boundingBox(); must(box.height >= 44, 'tap target ' + box.height); await press(b); await panel.getByText('New day:').waitFor()
  }

  // Three grades, one calendar each: taught, expected, left, ahead or behind.
  await open('6th'); must(/1 lesson ahead/.test(await sum.textContent()), '6th: ' + await sum.textContent()); await shot('grade-6-ahead')
  await press(t.getByRole('link', { name: '7th', exact: true })); await t.waitForURL('**g=7th**'); await sum.getByText('2 lessons behind').waitFor(); must(await cell('01-19').getByText('Not marked').count() === 1, 'a past lesson that is not marked is not completed'); await shot('grade-7-behind')
  await press(t.getByRole('link', { name: '8th', exact: true })); await t.waitForURL('**g=8th**'); await sum.getByText('On pace').waitFor(); must(/1 planned day lost to the school calendar\. This is not counted as behind/.test(await sum.textContent()), await sum.textContent())
  must(/Planned40Taught10Left30/.test((await sum.locator('dl').textContent()).replace(/\s/g, '')), await sum.locator('dl').textContent()); await on('01-14', 7); must(await cell('01-13').getByText('Off').count() === 1, 'closed day'); await shot('grade-8-on-pace'); ok('6th is ahead, 7th behind, 8th on pace although a closed day moved its plan')
  await press(t.getByRole('button', { name: 'Quarter', exact: true })); must(await t.locator('td.pp-cell .pp-card').count() >= 39, 'whole quarter'); must(await t.locator('.pp-bound').count() === 2, 'quarter boundaries'); await shot('quarter-overview'); await press(t.getByRole('button', { name: 'Month', exact: true })); ok('quarter overview shows every lesson, both boundaries and days off')

  // Taught lessons are history.
  await press(lesson(9)); must(await act('Move').count() === 0 && await act('Skip').count() === 0 && await act('Teach again (whole grade)').count() === 1, 'a taught lesson has no Move or Skip'); must(await cell('01-19').locator('.pp-card').getAttribute('draggable') === 'false', 'not draggable'); await shot('taught-protected'); ok('a taught lesson cannot be moved or skipped, only taught again')

  // Move onto an occupied day: ask, preview, save, undo.
  await move(13, '01-25', '01-27'); await panel.getByText('is on this day. What should happen?').waitFor(); must(await t.getByRole('button', { name: 'Save this change' }).count() === 0, 'nothing may be previewed before a choice')
  await press(panel.getByRole('button', { name: /^Put it here/ })); await t.getByRole('button', { name: 'Save this change' }).waitFor(); await on('01-25', 13); must(/14: Networks/.test(await cell('01-25').locator('.pp-gets').textContent()), 'the preview shows the new day in the calendar'); await shot('move-preview'); ok(`${touch ? 'tap to move' : 'drag and drop'} onto a planned day asks what should happen; the preview changes nothing`)
  await saved('Lesson 13: Encryption moved to Wed, Jan 27'); await until('01-27', 13); await on('01-25', 14); await on('01-26', 15); await shot('move-result'); ok('saved: the lessons in between move up, no lesson is lost')
  await press(status().getByRole('button', { name: 'Undo' })); await status().filter({ hasText: 'Undone' }).waitFor(); await until('01-25', 13); await on('01-27', 15); ok('Undo restores every date')
  await move(16, '01-28', '01-29'); await press(panel.getByRole('button', { name: /^Swap/ })); await saved('swapped'); await until('01-28', 17); await on('01-29', 16); ok('swap')

  // Days off never accept a lesson; weekends are not on the calendar.
  await press(lesson(12)); await press(act('Move')); must(await cell('01-18').getByRole('button').count() === 0 && await cell('01-20').getByRole('button', { name: /^Move to/ }).count() === 0, 'closed and past days are no targets'); await t.keyboard.press('Escape'); await press(t.getByRole('button', { name: 'Cancel', exact: true }).first()).catch(() => {})
  await press(lesson(12)); await panel.getByLabel('Move to a date').fill('2027-01-24'); await panel.getByText('There is no school for this grade on that day').waitFor(); await press(act('Cancel the move')); ok('weekends, days off and past days are refused')

  // Postpone, makeup, teach again, skip.
  await press(lesson(14)); await press(act('One day later')); await saved('Lesson 14: Networks moved to Wed, Jan 27'); await until('01-27', 14); await on('01-26', null); await shot('postponed'); ok('postpone keeps the order and leaves an open day')
  await press(cell('01-26').getByRole('button', { name: /open day/ })); await press(panel.getByRole('button', { name: 'Add makeup day' })); await saved('Makeup'); await cell('01-26').getByText('Makeup').first().waitFor(); ok('a makeup day fills the open day')
  await press(lesson(10)); await press(act('Teach again (whole grade)')); await panel.getByLabel('Teach it again on').fill('2027-01-29'); await saved('again on Fri, Jan 29'); await cell('01-29').getByText('Parameters').waitFor(); await on('01-20', 10); ok('teach again adds a second day; the taught lesson keeps its own')
  await press(t.getByRole('button', { name: 'Next month' })); await press(lesson(20)); await press(act('Skip')); await press(panel.getByRole('button', { name: /leave the day open/ })); await saved('skipped'); await t.getByText('Skipped lessons (1)').waitFor(); ok('a skipped lesson stays in the plan'); await press(t.getByRole('button', { name: 'Previous month' }))

  // A lesson that lost its day takes the flex day.
  await press(t.locator('.pp-tray').getByRole('button', { name: /^Lesson 40:/ })); await press(act('Move')); await press(t.getByRole('button', { name: 'Quarter', exact: true })); await press(t.locator('td.pp-cell').filter({ has: t.locator('.k-flex') }).first().getByRole('button', { name: /^Move to/ }))
  await press(panel.getByRole('button', { name: 'Use the flex day' })); await saved('Lesson 40: Boss Battle 3 moved'); await t.locator('.pp-tray').getByRole('button', { name: /^Lesson 40:/ }).waitFor({ state: 'detached' }); ok('a lesson without a day can use a flex day'); await press(t.getByRole('button', { name: 'Month', exact: true })); while (await t.getByRole('button', { name: 'Previous month' }).isEnabled()) await press(t.getByRole('button', { name: 'Previous month' }))

  // One class behind the other.
  const cls = t.locator('.pp-classes'); await cls.getByText('still needs').waitFor(); await press(cls.getByRole('button', { name: 'Plan a makeup' })); await cls.getByLabel(/Makeup day, only for/).fill('2027-01-26'); await cls.getByText(/other classes get no extra work/).waitFor(); await shot('class-makeup'); await saved('makeup of Lesson 7'); await cell('01-26').getByRole('button', { name: /makeup: Lesson 7/ }).waitFor(); ok('one class gets its own makeup day; the grade plan stays shared')
  await press(cls.getByRole('button', { name: 'Mark taught' })); await saved('Lesson 7'); await cls.waitFor({ state: 'detached' }); ok('marking it taught for that class clears the notice')

  // Keyboard: arrow keys, Enter, the date field and Save without a mouse.
  await cell('01-22').getByRole('button').first().focus(); await t.keyboard.press('ArrowLeft'); await t.waitForFunction(() => document.activeElement?.closest('td')?.dataset.day === '2027-01-21'); await t.keyboard.press('Enter'); await panel.getByRole('heading', { name: 'Lesson 11: Debugging' }).waitFor(); await act('Move').focus(); await t.keyboard.press('Enter')
  await cell('01-22').getByRole('button', { name: /^Move to/ }).focus(); await t.keyboard.press('Enter'); await panel.getByRole('button', { name: /^Swap/ }).focus(); await t.keyboard.press('Enter'); await t.getByRole('button', { name: 'Save this change' }).waitFor()
  // A second window changes the plan first: the older preview is refused.
  const o = await ctx.newPage(); o.setDefaultTimeout(12000); await o.goto(`${base}/teacher/curriculum/calendar?g=8th`, { waitUntil: 'networkidle' }); await o.getByRole('button', { name: /^Lesson 15:/ }).click(); await o.locator('.pp-panel').getByRole('button', { name: 'One day later' }).click(); await o.getByRole('button', { name: 'Save this change' }).click(); await o.locator('.pp-msg').filter({ hasText: 'Saved' }).waitFor() /* stays open: WebKit 18.4 quits when a window closes */
  await t.getByRole('button', { name: 'Save this change' }).focus(); await t.keyboard.press('Enter'); await t.locator('.pp-msg.err').filter({ hasText: 'changed since your preview' }).waitFor(); await on('01-21', 11); await shot('stale-window'); ok('a preview from before another window’s change is refused in words')

  // Morning Setup follows the calendar.
  await open(); await press(lesson(11)); await press(act('Move')); await press(cell('01-22').getByRole('button', { name: /^Move to/ })); await press(panel.getByRole('button', { name: /^Swap/ })); await saved('swapped'); await until('01-21', 12); await shot('today-swapped')
  await go(base + '/teacher/display'); await t.waitForFunction(() => [...document.querySelectorAll('select')].some(x => /Test Cases/.test(x.selectedOptions[0]?.textContent ?? ''))); must(await t.getByRole('button', { name: 'Lock in today' }).count() === 3, 'three grade cards'); await shot('morning-setup'); ok('Morning Setup shows the lesson that is now planned for today, on three grade cards')
  t.once('dialog', d => d.accept()); await press(t.getByRole('button', { name: 'Confirm All Lessons' })); await t.locator('p').filter({ hasText: '8th: Confirmed.' }).waitFor({ timeout: 30000 }); await t.waitForLoadState('networkidle'); await open(); await cell('01-21').getByText('Prepared').waitFor(); await press(lesson(12)); must(await act('Move').count() === 0, 'a prepared lesson stays'); await panel.getByText('it stays on this day').waitFor(); await shot('prepared-protected'); ok('after Confirm All Lessons today’s lesson is marked prepared and cannot be moved')

  // A day off set on the Academic Calendar moves the lessons here.
  await go(base + '/teacher/calendar'); await press(t.locator('[data-day="2027-01-25"]').first()); await press(t.locator('.ac-panel').getByRole('button', { name: /^Off/ })); await press(t.locator('.ac-panel').getByRole('button', { name: 'Save this change' })); await t.locator('.ac-panel').getByRole('status').filter({ hasText: 'Saved' }).waitFor()
  await open(); must(await cell('01-25').getByText('Off').count() === 1, 'off'); await on('01-25', null); await on('01-26', 13); must(/On pace/.test(await sum.textContent()) && /2 planned days lost/.test(await sum.textContent()), await sum.textContent()); await shot('after-day-off'); ok('a new day off moves the lessons and does not count as falling behind')

  const wide = await t.evaluate(() => document.documentElement.scrollWidth - innerWidth); must(wide <= 0, `horizontal overflow ${wide}px`)
  const small = await t.evaluate(() => [...document.querySelectorAll('.pp button, .pp select, .pp-seg a, .pp input')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5 && !e.matches('.pp-linkish')).map(e => e.className + e.textContent.slice(0, 20))); must(!small.length, 'small targets: ' + small)
  must(!pageErrors.length, pageErrors.join('\n')); ok('no horizontal overflow, no small targets, no page errors')
  writeFileSync(`${out}/result.json`, JSON.stringify({ engine, version: browser.version(), viewport, touch, passed: steps.length, steps }, null, 1)); console.log(`${steps.length} checks passed (${engine} ${browser.version()}, ${viewport})`)
} catch (e) {
  writeFileSync(`${out}/result.json`, JSON.stringify({ engine, viewport, passed: false, steps, error: String(e), pageErrors }, null, 1)); console.error('FAIL', e.message.slice(0, 900), (e.stack.match(/browser\.mjs:\d+/g) ?? []).slice(-1)[0]); process.exitCode = 1
  await browser.contexts()[0]?.pages()[0]?.screenshot({ path: `${out}/failure.png`, fullPage: true }).catch(() => {})
} finally { await browser.close() }
