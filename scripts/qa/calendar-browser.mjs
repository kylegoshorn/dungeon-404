/** Academic Calendar (Stage A) in a real browser on a local fictional database. Seed and serve at the same pinned time:
 *  seed-calendar-fixtures.ts with FAKE_NOW=2027-01-21T11:20:00Z (Thursday, 6:20 in the morning).
 *  QA_ENGINE=chromium|webkit, QA_VIEWPORT=desktop|landscape|portrait, WebKit: QA_BASE=https://127.0.0.1:3443. QA_SCALE for people. */
import { chromium, webkit } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
const engine = process.env.QA_ENGINE ?? 'chromium', viewport = process.env.QA_VIEWPORT ?? 'desktop', base = process.env.QA_BASE ?? 'http://127.0.0.1:3097'
if (!/^https?:\/\/127\.0\.0\.1:\d+$/.test(base)) throw Error('QA_BASE must be a loopback address')
const out = `qa-artifacts/calendar/${engine}-${viewport}`; mkdirSync(out, { recursive: true })
const size = { desktop: { width: 1440, height: 900 }, portrait: { width: 820, height: 1180 }, landscape: { width: 1180, height: 820 } }[viewport], touch = viewport !== 'desktop'
const steps = [], ok = s => { steps.push(s); console.log('✓', s) }, pageErrors = [], must = (x, m) => { if (!x) throw Error(m) }
const browser = await (engine === 'webkit' ? webkit : chromium).launch({ headless: true, ...(engine === 'webkit' && process.env.QA_WEBKIT ? { executablePath: process.env.QA_WEBKIT } : {}) })
try {
  const ctx = await browser.newContext({ viewport: size, ignoreHTTPSErrors: base.startsWith('https://'), reducedMotion: 'reduce', hasTouch: touch, deviceScaleFactor: Number(process.env.QA_SCALE ?? 1) })
  const t = await ctx.newPage(); t.setDefaultTimeout(12000); t.on('pageerror', e => { if (!/^Fetch API cannot load .* due to access control checks\.$/.test(String(e))) pageErrors.push(String(e)) })
  let shots = 0; const shot = async (name, full = true) => { const y = await t.evaluate(() => { const y = scrollY; if (y) scrollTo(0, 0); return y }); await t.screenshot({ path: `${out}/${String(++shots).padStart(2, '0')}-${name}.png`, fullPage: full }); if (y) await t.evaluate(v => scrollTo(0, v), y) }
  await t.goto(base, { waitUntil: 'domcontentloaded' }); await t.getByRole('button', { name: 'Enter as Teacher' }).click(); await t.waitForURL('**/teacher**')
  await t.goto(base + '/teacher/calendar', { waitUntil: 'networkidle' }); await t.getByRole('heading', { name: 'Academic Calendar', level: 1 }).waitFor()
  await t.getByRole('heading', { name: 'January 2027' }).waitFor()
  const day = (n, m = 'January') => t.getByRole('button', { name: new RegExp(`^\\w+day, ${m} ${n}, 2027:`) }), panel = t.locator('.ac-panel'), press = l => (touch ? l.tap() : l.click())
  const option = n => panel.getByRole('button', { name: new RegExp(`^${n}`) }), label = async (n, m) => day(n, m).getAttribute('aria-label')
  must(/Wednesday late start \(automatic\)/.test(await label(20)), 'Wednesday must show the late start'); must(/Off/.test(await label(18)), 'imported day off'); must(await day(21).getAttribute('aria-current') === 'date', 'today')
  await shot('month'); ok('month view: today, automatic Wednesday late start, imported day off and weekends in words')
  await day(23).dispatchEvent('click'); must(!(await panel.getByRole('heading', { name: 'Choose a day' }).isHidden()), 'a weekend is not selectable')
  await press(day(12)); await panel.getByText('It is teaching history and cannot be changed').waitFor(); must(await option('Off').isDisabled(), 'past day must be read-only'); ok('past days can be read, not changed; weekends cannot be selected')

  // One date, four options, all grades.
  await press(day(26)); await panel.getByRole('heading', { name: 'Tuesday, January 26, 2027' }).waitFor()
  for (const n of ['Off', 'Two-hour delay', 'Normal', 'Automatic']) { const b = await option(n).boundingBox(); must(b.height >= 100 && b.width >= 130, `${n} is not a prominent target`) }
  must(await panel.getByRole('button', { name: 'All grades' }).getAttribute('aria-pressed') === 'true', 'all grades is the default')
  await shot('four-options'); ok('one date shows four large options; All grades is the default')
  await press(option('Off')); await panel.getByRole('button', { name: 'Save this change' }).waitFor()
  must(/lessons? get/.test(await panel.locator('.ac-effects').textContent()), 'lessons in the preview'); must(/No school/.test(await panel.locator('.ac-effects').textContent()), 'bell times in the preview')
  must(/Normal schedule \(automatic\)/.test(await label(26)), 'a preview must not change the calendar')
  await panel.locator('.ac-effects details').first().locator('summary').click(); await shot('off-preview'); ok('choosing Off previews lessons and Bell Work; nothing is saved yet')
  await press(panel.getByRole('button', { name: 'Save this change' })); await panel.getByRole('status').filter({ hasText: 'Saved: Off for All grades' }).waitFor()
  await t.waitForFunction(() => /: Off/.test(document.querySelector('[data-day="2027-01-26"]').getAttribute('aria-label'))); ok('saved: the day is Off for everyone')

  // One grade; then one class with a different setting on the same day.
  await press(day(28)); await press(panel.getByRole('button', { name: '7th', exact: true })); await press(option('Two-hour delay')); await press(panel.getByRole('button', { name: 'Save this change' }))
  await panel.getByRole('status').filter({ hasText: 'Two-hour delay for 7th grade' }).waitFor(); await t.waitForFunction(() => /Two-hour delay/.test(document.querySelector('[data-day="2027-01-28"]').getAttribute('aria-label')))
  must(/8th[^;]*: Normal schedule \(automatic\)/.test(await label(28)), '8th grade is unchanged: ' + await label(28)); ok('a delay for 7th grade only; the other grades keep their day')
  await press(day(29)); const one = panel.getByLabel('One class only'), value = await one.locator('option', { hasText: '8th' }).first().getAttribute('value'); await one.selectOption(value)
  await press(option('Off')); await panel.getByText('still needs').waitFor(); await shot('one-class-preview'); await press(panel.getByRole('button', { name: 'Save this change' })); await panel.getByRole('status').filter({ hasText: 'Saved: Off' }).waitFor(); ok('one class off: the preview names the lesson it still needs')

  // Normal on a Wednesday.
  await press(day(27)); await press(panel.getByRole('button', { name: 'All grades' })); await press(option('Normal')); await press(panel.getByRole('button', { name: 'Save this change' })); await panel.getByRole('status').filter({ hasText: 'Saved: Normal' }).waitFor()
  await t.waitForFunction(() => /: Normal schedule/.test(document.querySelector('[data-day="2027-01-27"]').getAttribute('aria-label'))); ok('Normal replaces the late start on a Wednesday')

  // A break: range by dates, with a note.
  await panel.getByText('Select several days').click(); await panel.getByLabel('From').fill('2027-02-08'); await panel.getByLabel('To', { exact: true }).fill('2027-02-12'); await press(panel.getByRole('button', { name: 'Select these days' }))
  await panel.getByRole('heading', { name: '5 days selected' }).waitFor(); await panel.getByText('Note, reason and other schedules').click(); await panel.getByLabel('Note (optional)').fill('Fictional break'); await press(option('Off')); await press(panel.getByRole('button', { name: 'Save this change' }))
  await panel.getByRole('status').filter({ hasText: 'Saved: Off for All grades, 5 days' }).waitFor(); await t.waitForFunction(() => /Off\. Fictional break/.test(document.querySelector('[data-day="2027-02-10"]')?.getAttribute('aria-label') ?? '')); await shot('break'); ok('a five-day break is one selection and one save')
  // Change and Automatic from the list.
  await press(t.getByRole('button', { name: 'Today', exact: true })); await shot('exceptions')
  await press(t.getByRole('button', { name: /^Change Tue, Jan 26, All grades/ })); await press(option('Automatic')); await press(panel.getByRole('button', { name: 'Save this change' })); await panel.getByRole('status').filter({ hasText: 'Saved: Automatic' }).waitFor()
  await t.waitForFunction(() => /Normal schedule \(automatic\)/.test(document.querySelector('[data-day="2027-01-26"]').getAttribute('aria-label'))); ok('Automatic restores the weekly schedule; the earlier setting is kept as history')
  must(await t.getByText(/Earlier changes \(\d+\)/).count() === 1, 'history')

  // Keyboard: arrows move, Enter selects, Shift+click selects a range.
  await day(20).focus(); await t.keyboard.press('ArrowDown'); await t.waitForFunction(() => document.activeElement?.dataset.day === '2027-01-27'); await t.keyboard.press('Enter'); await panel.getByRole('heading', { name: 'Wednesday, January 27, 2027' }).waitFor()
  if (!touch) { await day(25).click(); await day(29).click({ modifiers: ['Shift'] }); await panel.getByRole('heading', { name: '5 days selected' }).waitFor() } ok('keyboard: arrow keys, Enter and Shift selection')

  // School year and quarters.
  const years = t.locator('.ac-years'); await years.getByRole('heading', { name: '2026–2027 School Year' }).waitFor(); must(await years.locator('li').count() === 4, 'four quarters'); must(await years.getByText('Dates needed').count() === 4, 'no dates are invented')
  const card = n => years.locator('li').nth(n - 1); await card(3).getByLabel('Curriculum').selectOption({ index: 1 }); await card(4).getByLabel('Starts').fill('2027-03-01'); await press(years.getByRole('button', { name: 'Check and save dates' }))
  await years.getByRole('alert').filter({ hasText: /without overlapping/ }).waitFor(); ok('overlapping quarters are refused with a clear reason')
  await card(4).getByLabel('Starts').fill('2027-03-15'); await press(years.getByRole('button', { name: 'Check and save dates' })); await years.getByRole('button', { name: 'Save quarter dates' }).waitFor(); await years.scrollIntoViewIfNeeded(); await shot('quarter-editor')
  await press(years.getByRole('button', { name: 'Save quarter dates' })); await t.waitForFunction(() => document.querySelectorAll('.ac-quarters .q-now').length === 1); must(await card(4).getByLabel('Ends').inputValue() === '', 'an unknown date may stay empty')
  await t.reload({ waitUntil: 'networkidle' }); await t.getByText('Q3').first().waitFor({ state: 'attached' }); must(/Quarter 3 starts/.test(await label(5)), 'quarter boundary on the month'); await shot('saved'); ok('four quarters saved with a missing end date; boundaries appear in the month')
  const wide = await t.evaluate(() => document.documentElement.scrollWidth - innerWidth); must(wide <= 0, `horizontal overflow of ${wide}px`)
  const small = await t.evaluate(() => [...document.querySelectorAll('.ac button, .ac select, .ac input:not([type=checkbox]), .ac summary')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5).map(e => e.textContent.slice(0, 30) || e.type)); must(!small.length, 'targets under 44px: ' + small.join(', ')); ok('no horizontal overflow; every control is at least 44 px high')
  must(!pageErrors.length, 'Page errors: ' + pageErrors.join(' | '))
  writeFileSync(`${out}/result.json`, JSON.stringify({ engine, viewport, steps, passed: true }, null, 1)); console.log(`PASS ${engine} ${viewport}: ${steps.length} checks`)
} catch (e) {
  writeFileSync(`${out}/result.json`, JSON.stringify({ engine, viewport, steps, passed: false, error: String(e), pageErrors }, null, 1)); console.error('FAIL', e); process.exitCode = 1
  await browser.contexts()[0]?.pages()[0]?.screenshot({ path: `${out}/failure.png`, fullPage: true }).catch(() => {})
} finally { await browser.close() }
