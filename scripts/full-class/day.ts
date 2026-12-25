/** Full-class rehearsal, two-screen step: a teacher's browser and a student's iPad-sized browser in one fictional class of 26,
 *  while the other 25 submit over the network. Rotation while typing, a sign-in that ends mid-answer, class changes while
 *  something is still being sent, fast taps, and seats that must not move. A browser on a computer, not a physical iPad. */
import { readFileSync, mkdirSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import postgres from 'postgres'
import { action, Device } from './client.ts'
import { setClock } from './clock.ts'
import { hashSecret } from '../../src/lib/seed.ts'
import { SEAT_LAYOUT } from '../../src/lib/access.ts'
const { chromium, webkit } = createRequire(import.meta.url)('playwright')

const engine = process.env.QA_ENGINE ?? 'chromium', direct = process.env.FULL_CLASS_BASES!.split(','), base = process.env.QA_BASE ?? direct[0], out = process.env.FULL_CLASS_OUT!
mkdirSync(out, { recursive: true })
const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} }), sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const seed = JSON.parse(readFileSync(process.env.FULL_CLASS_SEED!, 'utf8')) as { password: string; classes: { id: string; grade: string; period: string; teacher: string }[] }
const mine = seed.classes.filter(c => c.teacher === 'fictional.one' && c.grade === '8th'), c1 = mine.find(c => c.period === '1')!, c2 = mine.find(c => c.period === '2')!
let bad = 0, n = 0
const check = (label: string, pass: boolean, detail: unknown = '') => { n++; if (!pass) bad++; console.log(`${pass ? '✓' : '✗'} ${label}${detail === '' ? '' : ': ' + (typeof detail === 'string' ? detail : JSON.stringify(detail))}`) }
const at = async (time: string) => { setClock(process.env.FULL_CLASS_CLOCK!, '2027-01-05', time); await sleep(1100) }
const A = { staff: action('staffLogin', 'auth'), student: action('studentLogin', 'auth'), lock: action('gradeLessonAction', 'grade-display'), bell: action('bellAction', 'bell-work'), equip: action('equipAction', 'crawler'), points: action('allocateAttributesAction', 'ascension'), look: action('chooseLookAction', 'crawler') }

// Two classes of 26, seated. The PIN is the same for everyone here because sign-in itself is rehearsed elsewhere.
const NAMES = 'Ada Ben Cleo Dov Enzo Fern Gus Hana Ivo Juno Kit Lena Milo Nia Otis Pia Quin Remy Sol Tess Uma Vic Wren Xan Yara Zeke'.split(' '), hash = hashSecret('402917')
const ids: Record<string, string[]> = {}
for (const [c, initial] of [[c1, 'A'], [c2, 'B']] as const) {
  ids[c.id] = []; const cells: (string | null)[] = Array(SEAT_LAYOUT.rows * SEAT_LAYOUT.cols).fill(null)
  for (const [i, first] of NAMES.entries()) {
    const [u] = await sql`insert into app_users(role, username, display_name, password_hash, is_demo) values('student', ${'f-' + initial + i}, ${first + ' ' + initial + '.'}, ${hash}, false) returning id`
    await sql`insert into students(user_id, classroom_id, crawler_name, real_name, first_name, last_initial) values(${u.id}, ${c.id}, ${`Lamp_${initial}${i}`}, ${first + ' ' + initial + '.'}, ${first}, ${initial})`
    ids[c.id].push(u.id); cells[SEAT_LAYOUT.seats[i]] = u.id
  }
  await sql`insert into seating_charts(classroom_id, row_count, col_count, cells, version) values(${c.id}, ${SEAT_LAYOUT.rows}, ${SEAT_LAYOUT.cols}, ${sql.json(cells)}, 1) on conflict (classroom_id) do update set cells=excluded.cells`
}
await at('08:40')
const staff = new Device(direct[0]); await staff.form('sign in', A.staff, { username: 'fictional.one', password: seed.password })
const [item] = await sql`select i.id, i.version from pacing_entries e join curriculum_items i on i.id=e.item_id where e.classroom_id=${c1.id} and e.planned_date='2027-01-05' order by e.position limit 1`
const locked = await staff.call('confirm', A.lock, 'lock', { grade: '8th', date: '2027-01-05', itemId: item.id, version: item.version, custom: null }); if (!locked?.ok) throw Error(JSON.stringify(locked))
const login = async (i: number, initial = 'A') => { const d = new Device(direct[i % direct.length]), r = await d.form('sign in', A.student, { method: 'name', first: NAMES[i], initial, code: '402917' }); if (!r.redirect) throw Error('sign-in ' + JSON.stringify(r)); return d }
const xp = async (id: string) => Number((await sql`select xp from students where user_id=${id}`)[0].xp)
const browser = await (engine === 'webkit' ? webkit : chromium).launch(), errors: string[] = []
const open = async (size: { width: number; height: number }) => { const p = await (await browser.newContext({ viewport: size, deviceScaleFactor: 1, hasTouch: true, ignoreHTTPSErrors: base.startsWith('https') })).newPage(); p.on('pageerror', (e: Error) => { if (!/Load failed|access control|Failed to fetch/.test(String(e))) errors.push(String(e)) }); return p }
const pad = await open({ width: 768, height: 1024 })
try {
  console.log('\nBefore school: a delay is announced after the day was confirmed')
  const t = await open({ width: 1440, height: 900 }); await t.goto(base + '/teacher-login', { waitUntil: 'networkidle' }).catch(() => {})
  if (!await t.getByLabel(/username/i).count()) { await t.goto(base + '/', { waitUntil: 'networkidle' }); const l = t.getByRole('link', { name: /teacher|staff/i }).first(); if (await l.count()) { await l.click(); await t.waitForLoadState('networkidle') } else await t.getByText(/teacher|staff/i).first().click() }
  await t.getByLabel(/username/i).fill('fictional.one'); await t.getByLabel(/password/i).first().fill(seed.password); await t.getByLabel(/password/i).first().press('Enter'); await t.waitForURL(/\/teacher/)
  const cutoff = async () => (await sql`select to_char(deadline at time zone 'America/Indiana/Indianapolis','HH24:MI') as d from bell_sessions where classroom_id=${c1.id}`)[0].d as string
  t.on('dialog', (d: { accept(): void }) => d.accept())
  const setToday = async (kind: string) => { await t.goto(base + '/teacher', { waitUntil: 'networkidle' }); await t.getByLabel("Today's school schedule").selectOption(kind); await t.getByRole('button', { name: 'Apply today' }).click(); const m = t.locator('.home-schedule .notice'); await m.waitFor(); return m.innerText() }
  const told = await setToday('delay'); await t.screenshot({ path: `${out}/delay-${engine}.png` })
  check('Apply today moves the prepared Bell Work and says which classes', await cutoff() === '10:43' && /Moved to the new times: .+/.test(told), `${await cutoff()} ${told}`)
  await setToday('automatic'); check('back to Automatic: normal times again', await cutoff() === '09:18', await cutoff())
  await at('09:05')

  console.log('\nStudent iPad')
  const enter = async () => { await pad.goto(base + '/', { waitUntil: 'networkidle' }); await pad.getByLabel('First name').fill(NAMES[0]); await pad.getByLabel('Last initial').fill('A'); await pad.locator('input[name=code]').first().fill('402917'); await pad.locator('input[name=code]').first().press('Enter'); await pad.waitForURL(/\/crawler/); if (!/\/crawler$/.test(pad.url())) await pad.goto(base + '/crawler') }
  await enter()
  const card = pad.getByRole('region', { name: 'Daily Bell Work' }), box = card.locator('textarea:not([readonly])')
  await box.waitFor(); await box.tap(); await box.pressSequentially('Turned while ', { delay: 5 })
  for (const size of [{ width: 1024, height: 768 }, { width: 768, height: 1024 }, { width: 1024, height: 380 }, { width: 1024, height: 768 }]) { await pad.setViewportSize(size); await sleep(150); await pad.keyboard.type(size.height === 380 ? 'keyboard ' : 'typing ', { delay: 5 }) } // 380 px: what an on-screen keyboard leaves in landscape
  check('turning the iPad while typing keeps every letter and the cursor', await box.inputValue() === 'Turned while typing typing keyboard typing ' && await box.evaluate((e: Element) => e === document.activeElement), await box.inputValue())
  const submitBtn = card.getByRole('button', { name: 'Submit Bell Work' }); await submitBtn.scrollIntoViewIfNeeded()
  check('Submit is on screen and nothing covers it', await submitBtn.evaluate((e: Element) => { const r = e.getBoundingClientRect(), h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.right <= innerWidth && e.contains(h) }))
  await pad.reload({ waitUntil: 'networkidle' }); check('a reload keeps the unsent draft', await box.inputValue() === 'Turned while typing typing keyboard typing ')

  await sql`delete from sessions where user_id=${ids[c1.id][0]}`
  await submitBtn.click(); const word = card.locator('.bw-message'); await word.filter({ hasText: /\w/ }).waitFor(); await sleep(400)
  const said = await word.innerText(); await pad.screenshot({ path: `${out}/signed-out-${engine}.png` })
  check('sign-in ended while writing: the student is told what to do', /sign in again/i.test(said) && !/not authorized/i.test(said), said)
  check('the answer is still in the box', await box.inputValue() === 'Turned while typing typing keyboard typing ')
  await word.getByRole('button', { name: 'Sign in again' }).click(); await pad.getByLabel('First name').waitFor(); check('Sign in again opens the sign-in page', true)
  await enter(); await box.waitFor(); check('after signing in again the draft is back', await box.inputValue() === 'Turned while typing typing keyboard typing ')
  await submitBtn.dblclick(); await card.getByText(/Response saved/).waitFor()
  check('a double tap on Submit saves one answer and one on-time award', Number((await sql`select count(*) from bell_responses where student_id=${ids[c1.id][0]}`)[0].count) === 1 && await xp(ids[c1.id][0]) === 5)

  console.log('\nTeacher screen')
  const room = async (c: { id: string }) => { await t.goto(`${base}/teacher/teach-live?c=${c.id}`, { waitUntil: 'networkidle' }); await t.locator('.oasis-seat.occupied').nth(25).waitFor() }
  await room(c1)
  const seats = () => t.locator('.oasis-seat.occupied').evaluateAll((l: Element[]) => l.map(e => { const r = e.getBoundingClientRect(); return `${e.querySelector('.oasis-seat-name')?.textContent}@${Math.round(r.x)},${Math.round(r.y + scrollY)},${Math.round(r.width)}x${Math.round(r.height)}` }))
  const mode = (name: RegExp) => t.getByRole('group', { name: 'Seating chart mode' }).getByRole('button', { name })
  await mode(/^Bell Work/).click(); await sleep(300)
  const before = await seats(), devices = await Promise.all(NAMES.slice(1).map((_, i) => login(i + 1)))
  await Promise.all(devices.map(async (d, i) => { await sleep((i * 617) % 1500); const { data } = await d.json<{ session: { id: string; question: string } }>('status', '/api/bell-work'); return d.call('submit', A.bell, 'submit', { sessionId: data.session.id, question: data.session.question, revision: 0, response: `Answer ${i}` }) }))
  await t.waitForFunction(() => [...document.querySelectorAll('.oasis-seat.occupied')].filter(e => /on time/i.test(e.textContent!)).length === 26, undefined, { timeout: 25000 })
  const after = await seats(); check('26 answers arrive on the open screen and no seat moves', JSON.stringify(before) === JSON.stringify(after), before.filter((b: string, i: number) => b !== after[i]).slice(0, 3))
  await t.screenshot({ path: `${out}/teacher-${engine}.png` })

  await mode(/^Award XP/).click(); const seat = (name: string) => t.locator('.oasis-seat.occupied').filter({ hasText: name }).first(), [ben, cleo, dov] = ids[c1.id].slice(1, 4)
  await seat('Ben').dblclick(); await sleep(900); const one = await xp(ben) - 5
  check('a fast double tap on a seat awards once', one > 0 && one < 5, `+${one}`)
  // One finger after another as fast as the browser allows, then two clicks in the very same instant (two hands).
  const both = async (label: string, want: number, tap: () => Promise<unknown>) => { await tap(); const from = Date.now(); let pair: number[] = []
    while (Date.now() - from < 5000 && (pair = [await xp(cleo), await xp(dov)]).some(v => v < want)) await sleep(100)
    check(label, pair.every(v => v === want), `${pair} after ${Date.now() - from} ms`) }
  await both('two different seats tapped quickly both count', 5 + one, async () => { await seat('Cleo').click(); await seat('Dov').click() })
  await sleep(800); const pairOf = [await seat('Cleo').elementHandle(), await seat('Dov').elementHandle()]
  await both('two seats tapped at the same instant both count', 5 + 2 * one, () => t.evaluate((l: HTMLElement[]) => l.forEach(e => (e.matches('button') ? e : e.querySelector('button') ?? e).click()), pairOf))

  // The award to period 1 is still on its way when the teacher moves on to period 2.
  let let_go = () => {}; const held = new Promise<void>(r => { let_go = r })
  await t.route('**/teacher/teach-live**', async (r: { request(): { method(): string }; continue(): Promise<void> }) => { if (r.request().method() === 'POST') await held; await r.continue().catch(() => {}) })
  const sum2 = async () => Number((await sql`select coalesce(sum(xp),0) as s from students where classroom_id=${c2.id}`)[0].s), fern = ids[c1.id][5]
  await seat('Fern').click()
  await t.getByLabel('Current class').selectOption(c2.id); await sleep(500); let_go(); await t.waitForURL(new RegExp(c2.id)); await t.unroute('**/teacher/teach-live**'); await t.waitForLoadState('networkidle'); await sleep(1200)
  check('changing class while an award is being sent: it counts for the student who was tapped, nobody in the new class', await xp(fern) === 5 + one && await sum2() === 0, [await xp(fern), await sum2()])
  check('the new class’s screen offers no undo for the old class', await t.getByRole('button', { name: /^Undo last XP \(/ }).count() === 0)
  await seat('Ada').click(); await sleep(900); check('the next tap goes to the new class', await sum2() === one, await sum2())

  await room(c1); await mode(/^Project Help/).click(); await sleep(300); await seat('Gus').dblclick(); await sleep(1200)
  check('a fast double tap records one Project Help', Number((await sql`select count(*) from project_help where student_id=${ids[c1.id][6]} and undone_at is null`)[0].count) === 1)

  // An unsaved seat change survives the 15-second update, and leaving asks first.
  await sql`delete from sessions where user_id=(select id from app_users where username='fictional.one')`
  await mode(/^Award XP/).click(); await seat('Hana').click(); await sleep(1500); const text = await t.locator('body').innerText(); await t.screenshot({ path: `${out}/teacher-signed-out-${engine}.png` })
  check('teacher’s sign-in ended: says so, and nothing is awarded', /sign in|sign-in/i.test(text) && await xp(ids[c1.id][7]) === 5, text.match(/[^\n]*(expired|sign in again|not authorized)[^\n]*/i)?.[0] ?? t.url())

  console.log('\nThe game: the same student on two devices at once')
  const [d1, d2] = [devices[7], await login(8)], me = ids[c1.id][8], gear = (await sql`select id from content where kind='item' and slot='headwear' and status='published' order by id limit 3`).map(r => r.id as string)
  await sql`insert into inventory(student_id, content_id) select ${me}, unnest(${gear.slice(0, 2)}::text[])`
  const worn = await Promise.all(Array.from({ length: 10 }, (_, i) => (i % 2 ? d1 : d2).call('equip', A.equip, 'headwear', gear[i % 2])))
  const [now] = await sql`select equipped from students where user_id=${me}`
  check('ten fast changes of headwear: all answered, one worn, both still owned', worn.every(r => r?.ok) && gear.slice(0, 2).includes(now.equipped.headwear) && Number((await sql`select count(*) from inventory where student_id=${me} and content_id=any(${gear})`)[0].count) === 2, now.equipped)
  const no = await d1.call('equip', A.equip, 'headwear', gear[2]); check('a piece the student does not own is refused', no?.ok === false, no?.error)
  await sql`update students set level=12 where user_id=${me}`; await sql`insert into ascension_progress(student_id, highest_level) values(${me}, 12) on conflict(student_id) do update set highest_level=12`
  const free = (await d1.get('character', '/crawler/character')).status, zero = { strength: 0, defense: 0, speed: 0, intelligence: 0, magic: 0, luck: 0 }
  const [p0] = await sql`select version, highest_level, allocated from ascension_progress where student_id=${me}`, keys = Object.keys(p0?.allocated ?? zero), add = Object.fromEntries(keys.map((k, i) => [k, i ? 0 : 5])), rid = randomUUID()
  const spend = await Promise.all([d1.call('points', A.points, add, p0.version, rid), d2.call('points', A.points, add, p0.version, rid), ...Array.from({ length: 6 }, (_, i) => (i % 2 ? d1 : d2).call('points', A.points, add, p0.version, randomUUID()))])
  const [p1] = await sql`select allocated from ascension_progress where student_id=${me}`, spent = Object.values(p1.allocated as Record<string, number>).reduce((a, b) => a + b, 0)
  check('the same five Ascension points sent eight times are spent once', spent === 5 && free === 200, { spent, accepted: spend.filter(r => r?.ok).length, level: p0.highest_level })
  check('no page errors', !errors.length, errors.slice(0, 3).join(' | '))
} catch (e) { bad++; console.error('✗ stopped', e); for (const [i, p] of browser.contexts().flatMap((c: { pages(): unknown[] }) => c.pages()).entries()) await (p as typeof pad).screenshot({ path: `${out}/stopped-${engine}-${i}.png` }).catch(() => {}) }
finally { await browser.close(); await sql.end(); console.log(`\n${bad ? 'FAIL' : 'PASS'} ${engine}: ${n - bad} of ${n} checks`); process.exitCode = bad ? 1 : 0 }
