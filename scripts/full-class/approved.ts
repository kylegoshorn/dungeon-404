/** One student has an individually approved Bell Work time; the day changes to a two-hour delay and back before school.
 *  The teacher's computer (1440x900) and two student iPads (768x1024) use the built website:
 *    FULL_CLASS_STEP=approved QA_ENGINE=chromium|webkit bash scripts/full-class/run.sh [results-folder]
 *  Fictional students only. A browser on a computer, not a physical iPad. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import postgres from 'postgres'
import { action, Device } from './client.ts'
import { setClock } from './clock.ts'
import { hashSecret } from '../../src/lib/seed.ts'
import { readXlsx } from '../../src/lib/sheets/xlsx-read.ts'
import { SEAT_LAYOUT } from '../../src/lib/access.ts'

const { chromium, webkit } = createRequire(import.meta.url)('playwright')
const engine = process.env.QA_ENGINE ?? 'chromium', direct = process.env.FULL_CLASS_BASES!.split(','), base = process.env.QA_BASE ?? direct[0], out = process.env.FULL_CLASS_OUT!
mkdirSync(out, { recursive: true })
const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} }), sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const seed = JSON.parse(readFileSync(process.env.FULL_CLASS_SEED!, 'utf8')) as { password: string; classes: { id: string; grade: string; period: string; teacher: string }[] }
const c = seed.classes.find(x => x.teacher === 'fictional.one' && x.grade === '8th' && x.period === '1')!, DAY = '2027-01-05'
let bad = 0, n = 0
const check = (label: string, pass: boolean, detail: unknown = '') => { n++; if (!pass) bad++; console.log(`${pass ? '✓' : '✗'} ${label}${detail === '' ? '' : ': ' + (typeof detail === 'string' ? detail : JSON.stringify(detail))}`) }
const at = async (time: string) => { setClock(process.env.FULL_CLASS_CLOCK!, DAY, time); await sleep(1100) }
const A = { staff: action('staffLogin', 'auth'), lock: action('gradeLessonAction', 'grade-display'), export: action('weeklyExportAction', 'bell-export') }

const NAMES = ['Ada', 'Ben', 'Cleo'], hash = hashSecret('402917'), ids: string[] = [], cells: (string | null)[] = Array(SEAT_LAYOUT.rows * SEAT_LAYOUT.cols).fill(null)
for (const [i, first] of NAMES.entries()) {
  const [u] = await sql`insert into app_users(role, username, display_name, password_hash, is_demo) values('student', ${'f-A' + i}, ${first + ' A.'}, ${hash}, false) returning id`
  await sql`insert into students(user_id, classroom_id, crawler_name, real_name, first_name, last_initial) values(${u.id}, ${c.id}, ${'Lamp_A' + i}, ${first + ' A.'}, ${first}, 'A')`
  ids.push(u.id); cells[SEAT_LAYOUT.seats[i]] = u.id
}
await sql`insert into seating_charts(classroom_id, row_count, col_count, cells, version) values(${c.id}, ${SEAT_LAYOUT.rows}, ${SEAT_LAYOUT.cols}, ${sql.json(cells)}, 1) on conflict (classroom_id) do update set cells=excluded.cells`
await at('08:40')
const staff = new Device(direct[0]); await staff.form('sign in', A.staff, { username: 'fictional.one', password: seed.password })
const [item] = await sql`select i.id, i.version from pacing_entries e join curriculum_items i on i.id=e.item_id where e.classroom_id=${c.id} and e.planned_date=${DAY} order by e.position limit 1`
const locked = await staff.call('confirm', A.lock, 'lock', { grade: '8th', date: DAY, itemId: item.id, version: item.version, custom: null }); if (!locked?.ok) throw Error(JSON.stringify(locked))
const times = async (i: number) => { const [r] = await sql`select to_char(r.deadline at time zone 'America/Indiana/Indianapolis','HH24:MI') as d, to_char(r.closes_at at time zone 'America/Indiana/Indianapolis','HH24:MI') as c from bell_roster r join bell_sessions s on s.id=r.session_id where s.classroom_id=${c.id} and s.instructional_date=${DAY} and r.student_id=${ids[i]}`; return `${r.d}/${r.c}` }

const browser = await (engine === 'webkit' ? webkit : chromium).launch(), errors: string[] = []
const open = async (size: { width: number; height: number }) => { const p = await (await browser.newContext({ viewport: size, deviceScaleFactor: 1, hasTouch: size.width < 1000, ignoreHTTPSErrors: base.startsWith('https') })).newPage(); p.on('pageerror', (e: Error) => { if (!/Load failed|access control|Failed to fetch/.test(String(e))) errors.push(String(e)) }); p.on('dialog', (d: { accept(): void }) => d.accept()); return p }
try {
  const t = await open({ width: 1440, height: 900 }); await t.goto(base + '/', { waitUntil: 'networkidle' })
  const link = t.getByRole('link', { name: /teacher|staff/i }).first(); await (await link.count() ? link : t.getByText(/teacher|staff/i).first()).click()
  await t.getByLabel(/username/i).fill('fictional.one'); await t.getByLabel(/password/i).first().fill(seed.password); await t.getByLabel(/password/i).first().press('Enter'); await t.waitForURL(/\/teacher/)
  /** The teacher approves an individual time on the Bell Work page, exactly as on a school day. */
  const approve = async (name: string, deadline: string, closes: string) => {
    await t.goto(`${base}/teacher/bell-work?c=${c.id}`, { waitUntil: 'networkidle' })
    const all = t.getByRole('button', { name: /show all|full roster|all students/i }).first(); if (!await t.getByRole('button', { name: new RegExp(`^${name} A`) }).count() && await all.count()) await all.click()
    await t.getByRole('button', { name: new RegExp(`${name} A`) }).first().click()
    const box = t.getByRole('dialog', { name: 'Private Bell Work student tools' }); await box.getByLabel('Private correction / exception note').fill('Fictional approved time'); await box.getByText('Timing exception / linked makeup session').click()
    await box.getByLabel('Applicable deadline (ET)').fill(`${DAY}T${deadline}`); await box.getByLabel('Submission closing time (ET)').fill(`${DAY}T${closes}`)
    await box.getByRole('button', { name: 'Apply timing exception / reopen' }).click(); await sleep(1500)
  }
  const setToday = async (kind: string) => { await t.goto(base + '/teacher', { waitUntil: 'networkidle' }); await t.getByLabel("Today's school schedule").selectOption(kind); await t.getByRole('button', { name: 'Apply today' }).click(); const m = t.locator('.home-schedule .notice'); await m.waitFor(); await t.getByRole('button', { name: 'Apply today' }).waitFor() /* no longer "Saving…": leaving earlier can cancel the next page in WebKit */; return await m.innerText() as string }

  console.log('\nBefore school: approve a time, two-hour delay, back to standard')
  await approve('Ada', '10:43', '11:10'); check('the teacher approves 10:43 / 11:10 for one student', await times(0) === '10:43/11:10', await times(0))
  const delay = await setToday('delay'); check('two-hour delay: everyone is on 10:43 / 11:10', await times(0) === '10:43/11:10' && await times(1) === '10:43/11:10' && !/Approved student times/.test(delay), delay)
  await setToday('automatic'); check('standard again: the approved time stays, the others return to 9:18 / 10:00', await times(0) === '10:43/11:10' && await times(1) === '09:18/10:00', [await times(0), await times(1)])
  await approve('Cleo', '09:18', '11:00'); const later = await setToday('delay'); await t.screenshot({ path: `${out}/approved-late-only-${engine}.png` })
  check('only the on-time deadline is over: the teacher is told the student can still submit, but late', /on-time deadlines that now pass before Bell Work opens: 1 in .*can still submit/.test(later) && !/cannot submit/.test(later), later)
  await setToday('automatic')
  await approve('Cleo', '09:18', '10:00'); const told = await setToday('delay'); await t.screenshot({ path: `${out}/approved-too-early-${engine}.png` })
  check('an approved time equal to the standard one is also kept, and the teacher is told it now ends too early', await times(2) === '09:18/10:00' && /now end before Bell Work opens: 1 in /.test(told) && /cannot submit/.test(told) && !/still submit/.test(told), told)
  await setToday('automatic'); check('and nothing was lost afterwards', [await times(0), await times(1), await times(2)].join(' ') === '10:43/11:10 09:18/10:00 09:18/10:00')

  console.log('\nStudent iPads')
  const student = async (i: number) => { const p = await open({ width: 768, height: 1024 }); await p.goto(base + '/', { waitUntil: 'networkidle' }); await p.getByLabel('First name').fill(NAMES[i]); await p.getByLabel('Last initial').fill('A'); await p.locator('input[name=code]').first().fill('402917'); await p.locator('input[name=code]').first().press('Enter'); await p.waitForURL(/\/crawler/); if (!/\/crawler$/.test(p.url())) await p.goto(base + '/crawler'); const card = p.getByRole('region', { name: 'Daily Bell Work' }); await card.waitFor(); return { p, card } }
  await at('09:10'); const ada = await student(0), ben = await student(1)
  const words = async (x: { card: { innerText(): Promise<string> } }) => (await x.card.innerText()).replace(/\s+/g, ' ')
  check('the approved student sees their own times', /On-time until 10:43.AM · Closes 11:10.AM/.test(await words(ada)), (await words(ada)).match(/Opens .*?\(/)?.[0])
  check('another student sees the class times', /On-time until 9:18.AM · Closes 10:00.AM/.test(await words(ben)), (await words(ben)).match(/Opens .*?\(/)?.[0])
  await at('10:20'); await Promise.all([ada, ben].map(x => x.p.reload({ waitUntil: 'networkidle' })))
  const button = (x: typeof ada) => x.card.getByRole('button', { name: 'Submit Bell Work' })
  check('10:20, after the class closed: only the approved student can still submit', await button(ada).count() === 1 && (!await button(ben).count() || await button(ben).isDisabled()))
  const clock = await words(ada); await ada.p.screenshot({ path: `${out}/approved-student-${engine}.png` })
  check('the countdown runs to the approved deadline (about 23 minutes)', /\b2[23]:\d\d\b|\b2[23] ?m/.test(clock), clock.match(/.{0,40}\b2[23](:\d\d| ?m).{0,20}/)?.[0] ?? clock.slice(0, 300))
  await ada.card.locator('textarea:not([readonly])').fill('Fictional answer in the approved time'); await button(ada).click(); await sleep(1500)
  const [saved] = await sql`select b.status, (select count(*)::int from xp_events e where e.student_id=b.student_id and e.category='bell-work') as awards from bell_responses b where b.student_id=${ids[0]}`
  check('the answer is saved as on time, with one award', saved?.status === 'on time' && saved.awards === 1, saved)

  console.log('\nTeacher afterwards')
  await t.goto(`${base}/teacher/teach-live?c=${c.id}&mode=bell`, { waitUntil: 'networkidle' }); const seat = (name: string) => t.locator('.oasis-seat.occupied').filter({ hasText: name }).first()
  await seat('Ada').waitFor(); check('Teach Live: on time for the approved student, missing for the others', /on time/i.test(await seat('Ada').innerText()) && /missing/i.test(await seat('Ben').innerText()), [await seat('Ada').innerText(), await seat('Ben').innerText()].map(x => x.replace(/\s+/g, ' ')))
  await t.screenshot({ path: `${out}/approved-teach-live-${engine}.png` })
  const r = await staff.call('weekly export', A.export, '8th', '2027-01-04'); if (!r?.ok) throw Error(JSON.stringify(r))
  const sheet = readXlsx(Buffer.from(r.data.base64, 'base64')).sheets.find(x => x.name === 'Bell Work Responses')!, head = sheet.rows[0].map(x => String(x.value)), at2 = (row: { value: unknown }[], h: string) => String(row[head.indexOf(h)]?.value ?? '')
  const lines = sheet.rows.slice(1).filter(x => x[0]?.value).map(x => ['assignment_status', 'original_punctuality', 'due_at', 'accommodation'].map(h => at2(x as { value: unknown }[], h)).join(' | ')).sort()
  check('weekly Excel file: on time against 10:43 with the adjusted deadline; the others missing against 9:18', lines.length === 3 && lines.filter(x => /^missing \|  \| .*0?9:18.* \| $/.test(x)).length === 2 && lines.some(x => /^on time \| on time \| .*10:43.* \| adjusted deadline$/.test(x)), lines)
  check('no page errors', errors.length === 0, errors)
} catch (e) { bad++; console.error(e) } finally { await browser.close(); await sql.end() }
console.log(`\n${n - bad}/${n} checks passed (${engine})`); writeFileSync(`${out}/approved-${engine}.json`, JSON.stringify({ engine, checks: n, failed: bad }, null, 1)); process.exit(bad ? 1 : 0)
