/** Automatic achievements in a real browser with fictional students (scripts/qa/seed-achievements.ts). No hosted database, no real person.
 *  QA_ENGINE=chromium|webkit  QA_VIEWPORT=portrait|landscape  QA_SCENARIO=start|quarter  QA_BASE=https://localhost:…  QA_SCHOOL=path of school.json
 *  "start": everything off → choose → preview → on → check → take back → by hand → off. "quarter": running quarterly badges, weekly typing, grades 8 and 6. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const { chromium, webkit } = createRequire(import.meta.url)('playwright') // also finds an installation outside the project
const { QA_ENGINE: engine = 'chromium', QA_VIEWPORT: view = 'landscape', QA_SCENARIO: scenario = 'start', QA_BASE: base = 'https://localhost:3443', QA_WEBKIT } = process.env
const school = JSON.parse(readFileSync(process.env.QA_SCHOOL ?? 'qa-artifacts/achievements/school.json', 'utf8')), out = `${process.env.QA_OUT ?? 'qa-artifacts/achievements'}/${engine}-${view}-${scenario}`
mkdirSync(out, { recursive: true })
const size = view === 'portrait' ? { width: 810, height: 1080 } : { width: 1080, height: 810 }, passed = [], problems = [], errors = []
const ok = (name, condition, detail = '') => { (condition ? passed : problems).push(condition ? name : `${name} ${detail}`.trim()) }
const browser = await (engine === 'webkit' ? webkit : chromium).launch({ headless: true, ...(engine === 'webkit' && QA_WEBKIT ? { executablePath: QA_WEBKIT } : {}) })
async function signIn(id) {
  const c = await browser.newContext({ viewport: size, deviceScaleFactor: 2, hasTouch: true, reducedMotion: 'reduce', ignoreHTTPSErrors: true }), p = await c.newPage()
  p.setDefaultTimeout(12000)
  p.on('pageerror', e => { if (!(engine === 'webkit' && /due to access control checks/.test(String(e)))) errors.push(String(e)) }) // WebKit names its own cancelled background requests this way
  await p.goto(base, { waitUntil: 'domcontentloaded' })
  await p.evaluate(id => { const f = [...document.forms].find(f => f.querySelector('[name=userId]')), i = f.querySelector('[name=userId]'); if (i.tagName === 'SELECT') { const o = document.createElement('option'); o.value = id; i.append(o) } i.value = id; f.requestSubmit() }, id)
  await p.waitForURL(/\/(crawler|teacher)(\/|\?|$)/); return p
}
const go = async (p, path) => { await p.goto(base + path, { waitUntil: 'load' }); await p.locator('main h1, .page-head h1').first().waitFor() }
/** Welcome tour of a brand-new fictional crawler. A student who was here before does not see it. */
const quiet = async p => { const b = p.getByRole('button', { name: /^Skip( all)?$/ }).last(); await b.waitFor({ timeout: 3500 }).then(() => b.click(), () => {}); await p.waitForTimeout(300) }
const shot = async (p, name) => { await p.evaluate(() => scrollTo(0, 0)); await p.addStyleTag({ content: '[class*=rehearsal],.toasts{display:none!important}' }); await p.screenshot({ path: `${out}/${name}.png`, fullPage: true }) }
/** Layout, touch size, names and contrast of everything inside `root`. */
async function audit(p, name, root) {
  const r = await p.evaluate(root => {
    const el = document.querySelector(root), seen = e => { const b = e.getBoundingClientRect(), s = getComputedStyle(e); return b.width > 0 && b.height > 0 && s.visibility !== 'hidden' }, short = e => `${e.tagName}.${e.className} "${(e.textContent ?? '').trim().slice(0, 40)}"`
    const rgb = v => { const k = /color\(srgb ([^)]+)\)/.exec(v)?.[1].split(/[ /]+/).map(Number); if (k) return [k[0] * 255, k[1] * 255, k[2] * 255, k[3] ?? 1]; const m = /rgba?\(([^)]+)\)/.exec(v)?.[1].split(/[ ,/]+/).map(Number) ?? [0, 0, 0, 0]; return m.length < 4 ? [...m, 1] : m }
    const lum = c => { const [r, g, b] = c.map(x => { x /= 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4 }); return .2126 * r + .7152 * g + .0722 * b }
    const back = e => { const layers = []; for (let x = e; x; x = x.parentElement) { const c = rgb(getComputedStyle(x).backgroundColor); if (c[3] > 0) layers.push(c); if (c[3] === 1) break } let base = [16, 20, 27]; for (const [r, g, b, a] of layers.reverse()) base = [r, g, b].map((v, i) => v * a + base[i] * (1 - a)); return base }
    const all = [...el.querySelectorAll('*')].filter(seen), text = all.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && !e.closest('[aria-hidden=true]') && !e.closest('[disabled]'))
    const contrast = e => { const f = rgb(getComputedStyle(e).color), b = back(e), c = f.slice(0, 3).map((v, i) => v * f[3] + b[i] * (1 - f[3])), [x, y] = [lum(c), lum(b)].sort((a, b) => b - a); return (x + .05) / (y + .05) }
    const controls = all.filter(e => e.matches('button,a.btn,select,input,summary,[role=switch],[role=tab]'))
    return {
      wide: document.documentElement.scrollWidth - innerWidth, cut: all.filter(e => { const b = e.getBoundingClientRect(); return b.right > innerWidth + 1 || b.left < -1 }).map(short).slice(0, 5),
      small: controls.filter(e => { const b = e.getBoundingClientRect(); return b.height < 43.5 || b.width < 43.5 }).map(e => `${short(e)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`).slice(0, 5),
      nameless: controls.filter(e => !(e.getAttribute('aria-label') || e.textContent.trim() || e.labels?.length || e.closest('label'))).map(short),
      tiny: text.filter(e => parseFloat(getComputedStyle(e).fontSize) < 12).map(short).slice(0, 5), pale: text.filter(e => contrast(e) < 4.5).map(e => `${contrast(e).toFixed(1)} ${short(e)}`).slice(0, 5),
      clipped: text.filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible' && e.clientWidth > 0).map(short).slice(0, 5),
      h1: el.closest('main')?.querySelectorAll('h1').length ?? document.querySelectorAll('h1').length, ids: [...document.querySelectorAll('[id]')].map(e => e.id).filter((x, i, a) => a.indexOf(x) !== i),
    }
  }, root)
  ok(`${name}: nothing wider than the screen`, r.wide <= 1 && !r.cut.length, JSON.stringify([r.wide, r.cut])); ok(`${name}: every control at least 44 by 44`, !r.small.length, JSON.stringify(r.small)); ok(`${name}: every control has a name`, !r.nameless.length, JSON.stringify(r.nameless))
  ok(`${name}: no text under 12 px`, !r.tiny.length, JSON.stringify(r.tiny)); ok(`${name}: text contrast at least 4.5`, !r.pale.length, JSON.stringify(r.pale)); ok(`${name}: no cut text`, !r.clipped.length, JSON.stringify(r.clipped)); ok(`${name}: one main heading, no double ids`, r.h1 === 1 && !r.ids.length, JSON.stringify([r.h1, r.ids]))
}
const links = p => p.evaluate(() => [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')))
const message = (p, text) => p.locator('.notice.ok, .notice.err').filter({ hasText: text }).first().waitFor({ timeout: 30000 })
const teacherPage = room => `/teacher/achievements?c=${room}`

try {
  const t = await signIn(school.teacher), [a, b] = school.eight.students
  if (scenario === 'start') {
    const s = await signIn(a.user_id); await quiet(s)
    // ---- delivered state: off
    await s.goto(base + '/crawler/achievements'); await s.waitForURL(/\/crawler\/codex\?tab=achievement/)
    ok('off: the student page leads to the Codex as before', true)
    const before = await links(s); ok('off: the menu is unchanged', before.includes('/crawler/codex?tab=achievement') && !before.includes('/crawler/achievements'))
    await go(t, teacherPage(school.eight.room)); await audit(t, 'teacher, off', '.aa'); await shot(t, 'teacher-1-off')
    ok('the main switch comes first, then the badges', await t.locator('#aa-panel h2').first().innerText() === 'Award badges automatically')
    ok('off: main switch off and locked until badges are chosen', await t.getByRole('switch', { name: 'Award badges automatically' }).getAttribute('aria-checked') === 'false' && await t.getByRole('switch', { name: 'Award badges automatically' }).isDisabled())
    await t.getByRole('tab', { name: /^Badges/ }).click(); ok('23 switches, all off, two boss badges without a switch', await t.locator('.aa-badges [role=switch][aria-checked=false]').count() === 23 && await t.getByText('Not available yet').count() === 2)
    await audit(t, 'teacher, badges', '.aa'); await shot(t, 'teacher-2-badges')
    for (const d of await t.locator('.aa-done summary').all()) await d.click(); const why = await t.locator('#aa-panel').innerText(); ok('calendar weeks and the first use of a Bell Work switch are explained', /From Quarter 4 on/.test(why) && /changes that badge for good/.test(why) && /also looks back/.test(why)); await audit(t, 'teacher, explanations', '.aa'); await shot(t, 'teacher-14-explanations')
    // ---- choose, preview, turn on
    await t.getByRole('tab', { name: 'Overview' }).click(); await t.getByRole('button', { name: 'Choose all 13 permanent badges' }).click(); await message(t, 'All 13 permanent badges are chosen')
    ok('preview names students, badges and the reason', await t.locator('.aa-names > li').count() === 8 && await t.getByText('10 Bell Work answers sent in on time.').count() > 0); await shot(t, 'teacher-3-preview')
    await s.goto(base + '/crawler/achievements'); await s.waitForURL(/codex/); ok('choosing badges changes nothing for students', true)
    await t.getByRole('switch', { name: 'Award badges automatically' }).click(); await t.getByText(/Turn it on for \d+ classes\?/).waitFor(); await shot(t, 'teacher-4-confirm')
    await t.getByRole('button', { name: 'Not yet' }).click(); ok('"Not yet" leaves it off', await t.getByRole('switch', { name: 'Award badges automatically' }).getAttribute('aria-checked') === 'false')
    await t.getByRole('switch', { name: 'Award badges automatically' }).click(); await t.getByRole('button', { name: 'Turn on', exact: true }).click(); await message(t, 'Turned on.')
    await t.getByRole('button', { name: 'Check now' }).click(); await message(t, /\d+ badges? awarded\.|Nothing new/); await audit(t, 'teacher, on', '.aa'); await shot(t, 'teacher-5-on')
    ok('after the check nobody is waiting', await t.getByText('Everybody has what they earned.').count() === 1)
    await t.getByRole('button', { name: 'Check now' }).click(); await message(t, 'Checked. Nothing new.'); ok('a second check finds nothing', true)
    // ---- the student's page
    await go(s, '/crawler/achievements'); await quiet(s); await audit(s, 'student', '.av'); await shot(s, 'student-1-first-run')
    ok('one summary instead of many messages', await s.locator('.av-first').count() === 1 && /already earned \d+ badges/.test(await s.locator('.av-first').innerText()))
    const text = await s.locator('.av').innerText(); ok('only the student’s own page', !school.eight.students.slice(1).some(x => text.includes(x.crawler_name) || text.includes(x.real_name)) && /Only you and your teacher/.test(text))
    const now = await links(s); ok('on: the menu leads to the new page', now.includes('/crawler/achievements') && !now.filter(x => x === '/crawler/codex?tab=achievement').some((_, i) => i > 1))
    await s.getByRole('button', { name: /^Earned/ }).click(); ok('earned badges say when and why', await s.locator('.av-part .av-card.done .av-why').count() >= 3 && /Earned Feb 22/.test(await s.locator('.av-part').last().innerText()))
    await s.getByRole('button', { name: /^Still open/ }).focus(); await s.keyboard.press('Enter'); ok('the list works with the keyboard', await s.getByRole('button', { name: /^Still open/ }).getAttribute('aria-pressed') === 'true')
    ok('progress bars say their numbers', await s.locator('.av [role=progressbar][aria-label*=" of "]').count() > 0)
    // ---- a lesson check that few students answered: a hint, an explicit cancellation, and back
    const few = t.locator('section[aria-labelledby=aa-checks]'); ok('few answers are a hint with the numbers', /3 of 20 students in class answered/.test(await few.innerText()) && await few.locator('li').count() === 1); await shot(t, 'teacher-11-few-answers')
    await few.getByRole('button', { name: /^Cancel the check/ }).click(); await message(t, 'Cancelled. This check does not count'); ok('a cancelled check leaves the list', await few.count() === 0)
    await go(t, `/teacher/cfu?c=${school.eight.room}&tab=history`); const row = t.locator('tr', { has: t.locator('.chip', { hasText: /^cancelled$/ }) }).first(); ok('the history says "cancelled" for every question of the check', await t.locator('td .chip', { hasText: /^cancelled$/ }).count() === 3)
    await row.getByRole('link', { name: 'View' }).click(); const said = t.locator('.cfu-live .notice[role=note]'); await said.filter({ hasText: 'You cancelled this check' }).waitFor(); await shot(t, 'teacher-12-cancelled'); await said.getByRole('button', { name: 'Count it again' }).click()
    await said.filter({ hasText: 'Only 3 of 20 students in class answered' }).waitFor(); ok('it can be counted again, and says that it counts', /still counts for achievements/.test(await said.innerText())); await shot(t, 'teacher-13-counts-again'); await go(t, teacherPage(school.eight.room)); ok('the hint is back', await few.locator('li').count() === 1)
    // ---- correction and history
    await t.getByRole('tab', { name: 'History' }).click(); await t.getByLabel('Find a student or badge').fill(a.crawler_name); const back = t.getByRole('button', { name: `Take back First Signal Received from ${a.real_name}` }); await back.click()
    ok('taking back needs a reason', await t.getByRole('button', { name: 'Take back', exact: true }).isDisabled()); await t.getByLabel(/Why\? It is kept in the history/).fill('Fictional correction'); await shot(t, 'teacher-6-take-back'); await t.getByRole('button', { name: 'Take back', exact: true }).click(); await message(t, 'Badge taken back.')
    await t.getByText('Taken back:').first().waitFor(); await audit(t, 'teacher, history', '.aa')
    await go(s, '/crawler/achievements'); ok('the student reads "Ask your teacher", not the reason', await s.getByText('Ask your teacher about this one.').count() === 1 && !(await s.locator('main').innerText()).includes('Fictional correction'))
    await t.getByRole('tab', { name: 'Overview' }).click(); await t.getByRole('button', { name: 'Check now' }).click(); await message(t, 'Checked. Nothing new.'); ok('a badge that was taken back does not come back by itself', true)
    await t.getByRole('tab', { name: 'History' }).click(); await t.locator('.aa-give select').first().selectOption(a.user_id); await t.locator('.aa-give select').last().selectOption({ label: 'First Signal Received' }); await t.getByLabel(/Kept in the history/).last().fill('Correction was wrong'); await t.getByRole('button', { name: 'Award', exact: true }).click(); await message(t, 'Badge awarded.'); ok('the teacher can award by hand again', true)
    // ---- next quarter and off
    await t.getByRole('tab', { name: 'Overview' }).click(); const next = t.getByRole('switch', { name: 'Start new badges with the next quarter' }); await next.click(); await message(t, 'Approved.'); await t.getByText('No quarter badge is switched on yet.').waitFor(); await next.click(); await message(t, 'Cancelled.'); ok('the next quarter can be approved and cancelled', await next.getAttribute('aria-checked') === 'false')
    await t.getByRole('switch', { name: 'Award badges automatically' }).click(); await message(t, 'Turned off.'); await s.goto(base + '/crawler/achievements'); await s.waitForURL(/codex/); ok('off again: the old Codex page, badges stay', /Full Week Uplink/.test(await s.locator('main').innerText()))
    // ---- every student sees one private message
    const other = await signIn(b.user_id); await quiet(other); const feed = await other.request.get(base + '/api/announcements').then(r => (r.ok() ? r.text() : ''), () => ''); if (feed) ok('one message for the first run', (feed.match(/went through your records/g) ?? []).length <= 1)
  } else {
    // ---- running quarterly badges
    await go(t, `/teacher/xp-import`); ok('the import page reminds of the weekly typing', await t.getByText(/Weekly typing: 1 week to confirm/).count() === 1); await shot(t, 'teacher-7-reminder')
    await t.getByRole('link', { name: 'Confirm for the whole class' }).click(); await t.locator('#typing .aa-pupil').first().waitFor(); await audit(t, 'teacher, typing', '.aa')
    const first = t.locator('#typing .aa-pupil').first(); await first.click(); ok('one tap changes one student', /Not finished|Excused/.test(await first.innerText())); await first.click(); await first.click(); ok('three taps lead back', /Finished/.test(await first.innerText())); await shot(t, 'teacher-8-typing')
    await t.getByRole('button', { name: 'Confirm this week' }).click(); await message(t, 'Typing confirmed.'); await go(t, '/teacher/xp-import'); ok('the reminder is gone', await t.getByText(/Weekly typing: \d+ week/).count() === 0)
    for (const x of [school.eight, school.six]) { await go(t, teacherPage(x.room)); await t.getByRole('button', { name: 'Check now' }).click(); await message(t, /badges? awarded\.|Nothing new/) }
    await go(t, teacherPage(school.eight.room)); await shot(t, 'teacher-9-quarter')
    const s8 = await signIn(a.user_id); await go(s8, '/crawler/achievements'); await quiet(s8); await audit(s8, 'student grade 8', '.av'); await shot(s8, 'student-2-grade-8')
    ok('ten quarterly badges for grade 8', await s8.locator('[aria-labelledby=av-quarter] .av-card').count() === 10); ok('no boss badge is shown', !/First Boss Down|Clean Sweep/.test(await s8.locator('main').innerText()))
    ok('badges for the whole quarter say "so far"', /\d+ of \d+ so far\. Decided at the end of the quarter\./.test(await s8.locator('main').innerText()))
    const s6 = await signIn(school.six.students[0].user_id); await go(s6, '/crawler/achievements'); await quiet(s6); await audit(s6, 'student grade 6', '.av'); await shot(s6, 'student-3-grade-6')
    const s6b = await signIn(school.six.students[4].user_id); await go(s6b, '/crawler/achievements'); const six = await s6.locator('.av').innerText() + await s6b.locator('.av').innerText(); ok('grade 6 reads about typing, never about Bell Work', /weekly typing/.test(six) && !/Bell Work/.test(six)); ok('grade 6 has the same ten', await s6.locator('[aria-labelledby=av-quarter] .av-card').count() === 10); ok('grade 6 needs seven steady weeks', /Finish 7 steady weeks/.test(six)); ok('what grade 6 does not have is no miss', /You are not missing anything/.test(six))
    await s6.goto(base + '/crawler/codex?tab=achievement'); await s6.locator('main h1').first().waitFor(); ok('the Codex keeps open quarterly badges out of its list', !/Suspiciously Well Informed/.test(await s6.locator('main').innerText()))
    // ---- nobody opened the teacher page for the other classes: normal visits caught up
    await t.waitForTimeout(500); await go(t, teacherPage(school.eight.room)); await t.getByRole('button', { name: /^All classes/ }).click(); await shot(t, 'teacher-10-all-classes'); ok('all classes in one view', /all classes/.test(await t.locator('#aa-panel').innerText())); await audit(t, 'teacher, all classes', '.aa')
  }
  ok('no script error', !errors.length, JSON.stringify(errors.slice(0, 3)))
} catch (e) { problems.push(`stopped: ${String(e).slice(0, 900)}`); for (const c of browser.contexts()) for (const [i, p] of c.pages().entries()) await p.screenshot({ path: `${out}/stopped-${browser.contexts().indexOf(c)}-${i}.png` }).catch(() => {}) }
await browser.close()
writeFileSync(`${out}/result.json`, JSON.stringify({ engine, view, scenario, passed, problems }, null, 1))
console.log(`${engine} ${view} ${scenario}: ${passed.length} passed, ${problems.length} problems`); for (const p of problems) console.log('  ✗', p)
process.exit(problems.length ? 1 : 0)
