/** Full-class rehearsal, step 2: five fictional classes of 26 use the built website for the first school week. Everything a
 *  student or teacher does goes through the website; the database is read directly only to count what really happened. */
import { readFileSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import postgres from 'postgres'
import { action, Device, log } from './client.ts'
import { setClock } from './clock.ts'
import { readXlsx } from '../../src/lib/sheets/xlsx-read.ts'
import { SEAT_LAYOUT } from '../../src/lib/access.ts'

type Cls = { id: string; name: string; grade: string; period: string; teacher: string }
type Student = { first: string; initial: string; pin: string; cls: Cls; device: Device; id?: string }
const seed = JSON.parse(readFileSync(process.env.FULL_CLASS_SEED!, 'utf8')) as { password: string; classes: Cls[] }
const clock = process.env.FULL_CLASS_CLOCK!, bases = process.env.FULL_CLASS_BASES!.split(','), out = process.env.FULL_CLASS_OUT!
const sql = postgres(process.env.DATABASE_URL!, { max: 2, onnotice: () => {} })
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rows = async (text: string, p: unknown[] = []) => [...await sql.unsafe(text, p as any[])] as Record<string, any>[]
const one = async (text: string, p: unknown[] = []) => Number(Object.values((await rows(text, p))[0])[0])
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

const checks: { section: string; name: string; expected: unknown; actual: unknown; pass: boolean }[] = []
let section = ''
const start = (s: string) => { section = s; console.log(`\n${s}`) }
function expect(name: string, actual: unknown, expected: unknown) {
  const pass = JSON.stringify(actual) === JSON.stringify(expected)
  checks.push({ section, name, expected, actual, pass }); console.log(`${pass ? '✓' : '✗'} ${name}: ${JSON.stringify(actual)}${pass ? '' : ` (expected ${JSON.stringify(expected)})`}`)
}
/** Real classes do not press in the same millisecond: each student waits up to 1.5 seconds, their two copies together. */
const spread = (i: number) => sleep((i * 617) % 1500)
const count = (list: unknown[], f: (x: never) => boolean) => list.filter(f as never).length
let day = '2027-01-05'
async function at(time: string, d = day) { day = d; setClock(clock, d, time); await sleep(150); const [{ t }] = await rows(`select to_char(clock_timestamp() at time zone 'America/Indiana/Indianapolis','YYYY-MM-DD HH24:MI') as t`); if (t !== `${d} ${time}`) throw Error(`The clock did not move: ${t}`) }

const A = {
  staff: action('staffLogin', 'auth'), student: action('studentLogin', 'auth'), logout: action('logout', 'auth'), join: action('joinAction', 'registration'),
  open: action('openRegistrationAction', 'registration'), lock: action('lockRegistrationAction', 'registration'), approve: action('approveRegistrationAction', 'registration'),
  grade: action('gradeLessonAction', 'grade-display'), bell: action('bellAction', 'bell-work'), xp: action('awardLiveXpAction', 'teacher'), undoXp: action('undoRequestAction', 'teacher'),
  help: action('helpRecordAction', 'teacher'), undoHelp: action('helpUndoAction', 'teacher'), launch: action('launchAdhocAction', 'cfu'), control: action('controlAction', 'cfu'),
  answer: action('submitCheckpointAction', 'cfu'), timer: action('timerAction', 'timer'), export: action('weeklyExportAction', 'bell-export'), box: action('openBoxAction', 'crawler'), race: action('chooseIdentityAction', 'crawler'),
  previewDay: action('previewCalendarAction', 'calendar'), saveDay: action('saveCalendarAction', 'calendar'),
  previewPacing: action('previewPacingAction', 'pacing-calendar'), savePacing: action('savePacingAction', 'pacing-calendar'),
}

// Connections in use, five times a second, for the whole rehearsal (this script's own two are left out).
const conn = { most: 0, mostBusy: 0, waitingForLock: 0, samples: 0 }
const sampler = setInterval(async () => { try {
  const [r] = await rows(`select count(*)::int as n, count(*) filter (where state<>'idle')::int as busy, count(*) filter (where wait_event_type='Lock')::int as w from pg_stat_activity where backend_type='client backend' and datname=current_database()`)
  conn.samples++; conn.most = Math.max(conn.most, r.n - 2); conn.mostBusy = Math.max(conn.mostBusy, r.busy - 1); conn.waitingForLock = Math.max(conn.waitingForLock, r.w)
} catch { /* the database is stopping */ } }, 200)

let retries = 0
const cls = (teacher: string, grade: string, period: string) => seed.classes.find(c => c.teacher === teacher && c.grade === grade && c.period === period)!
const NAMES = 'Ada Ben Cleo Dov Enzo Fern Gus Hana Ivo Juno Kit Lena Milo Nia Otis Pia Quin Remy Sol Tess Uma Vic Wren Xan Yara Zeke'.split(' ')
const makeClass = (c: Cls, n: number): Student[] => NAMES.map((first, i) => ({ first, initial: String.fromCharCode(65 + n), pin: String(402917 + n * 1000 + i * 37), cls: c, device: new Device(bases[i % bases.length]) }))
const other = (d: Device) => d.via(bases.find(b => b !== d.base)!)

async function teacherIn(username: string) {
  const d = new Device(bases[0]), r = await d.form('teacher sign-in', A.staff, { username, password: seed.password })
  const home = await d.get('teacher page', '/teacher'); if (home.status !== 200) throw Error(`Teacher sign-in failed: ${JSON.stringify(r)} ${[...d.cookies.keys()]}`)
  return d
}
async function register(teacher: Device, list: Student[]) {
  const c = list[0].cls, opened = await teacher.call('open registration', A.open, c.id, 15)
  expect(`${c.teacher} ${c.name}: registration opened`, opened?.ok, true)
  const [{ join_code: code }] = await rows('select join_code from classroom_registration where classroom_id=$1', [c.id])
  const send = (s: Student, d: Device, requestId: string) => d.form('register', A.join, { requestId, first: s.first, initial: s.initial, code, pin: s.pin, confirm: s.pin })
  // Everybody presses the button at once; every fourth student double-taps, and the two taps reach different copies.
  await Promise.all(list.map(async (s, i) => { const id = randomUUID(); await Promise.all([send(s, s.device, id), ...(i % 4 ? [] : [send(s, other(s.device.copy()), id)])]) }))
  expect(`${c.teacher} ${c.name}: requests waiting`, await one(`select count(*) from student_registrations where classroom_id=$1 and status='pending'`, [c.id]), 26)
  const before = await list[0].device.copy().form('sign-in before approval', A.student, { method: 'name', first: list[0].first, initial: list[0].initial, code: list[0].pin })
  expect(`${c.teacher} ${c.name}: a waiting student cannot sign in`, before.redirect, null)
  const pending = await rows(`select id, first_name from student_registrations where classroom_id=$1 and status='pending' order by created_at`, [c.id])
  const taps = await Promise.all(pending.flatMap((p, i) => [teacher.call('approve', A.approve, p.id, SEAT_LAYOUT.seats[i]), ...(i % 5 ? [] : [other(teacher).call('approve', A.approve, p.id, SEAT_LAYOUT.seats[i])])]))
  expect(`${c.teacher} ${c.name}: approvals that took effect`, count(taps, (r: { ok: boolean }) => r?.ok), 26)
  expect(`${c.teacher} ${c.name}: students, and different seats taken`, [await one('select count(*) from students where classroom_id=$1', [c.id]), await one(`select count(distinct x) from seating_charts, jsonb_array_elements_text(cells) x where classroom_id=$1`, [c.id])], [26, 26])
  await teacher.call('lock registration', A.lock, c.id)
  for (const r of await rows('select user_id, first_name, last_initial from students where classroom_id=$1', [c.id])) { const s = list.find(x => x.first === r.first_name); if (s) s.id = r.user_id }
}
async function signIn(list: Student[], wrongFirst = 0) {
  let wrongRefused = 0
  const results = await Promise.all(list.map(async (s, i) => {
    if (i < wrongFirst) { const r = await s.device.form('sign-in, wrong PIN', A.student, { method: 'name', first: s.first, initial: s.initial, code: '918273' }); if (!r.redirect) wrongRefused++ }
    for (let n = 0; n < 5; n++) {
      const r = await s.device.form('student sign-in', A.student, { method: 'name', first: s.first, initial: s.initial, code: s.pin })
      if (r.redirect) return true
      if (!/busy|too long/.test(String((r.value as { error?: string })?.error))) return false
      retries++; await sleep(1500)
    }
    return false
  }))
  return { ok: results.filter(Boolean).length, wrongRefused }
}
type Bell = { session: { id: string; question: string; revision: number; response: string; status: string; submittedAt: string | null; disposition: string } | null; sessions: Bell['session'][] }
const bellOf = async (s: Student) => (await s.device.json<Bell>('Bell Work status', '/api/bell-work')).data
const submit = (d: Device, b: NonNullable<Bell['session']>, response: string, revision = 0) => d.call('submit Bell Work', A.bell, 'submit', { sessionId: b.id, response, revision, question: b.question })
const sessionId = async (c: Cls, d = day) => (await rows('select id from bell_sessions where classroom_id=$1 and instructional_date=$2', [c.id, d]))[0]?.id as string
const xpOf = async (c: Cls) => Object.fromEntries((await rows('select user_id, xp from students where classroom_id=$1 order by user_id', [c.id])).map(r => [r.user_id, r.xp])) as Record<string, number>
/** Every seat's Bell Work result as the teacher's Teach Live page shows it. */
async function board(t: Device, c: Cls) {
  const { text, status } = await t.get('Teach Live page', `/teacher/teach-live?c=${c.id}&mode=bell`); if (status !== 200) throw Error(`Teach Live ${status}`)
  const n = (s: string) => text.split(`\\"bell\\":\\"${s}\\"`).length - 1
  return { onTime: n('on time'), late: n('late'), excused: n('excused'), missing: n('missing'), waiting: n('not yet submitted') }
}
async function lockDay(t: Device, teacher: string, grade: string) {
  const [item] = await rows(`select i.id, i.version from pacing_entries e join curriculum_items i on i.id=e.item_id where e.classroom_id=$1 and e.planned_date=$2 order by e.position limit 1`, [seed.classes.find(c => c.teacher === teacher && c.grade === grade)!.id, day])
  const p = { grade, date: day, itemId: item.id, version: item.version, custom: null }
  const taps = await Promise.all([t.call('confirm the day', A.grade, 'lock', p), other(t).call('confirm the day', A.grade, 'lock', p)])
  return taps
}

try {
  // ------------------------------------------------------------------ Tuesday
  start('Morning setup, Tuesday')
  await at('08:30')
  let t1 = await teacherIn('fictional.one'), t2 = await teacherIn('fictional.two')
  for (const [t, name] of [[t1, 'fictional.one'], [t2, 'fictional.two']] as const) for (const g of name === 'fictional.one' ? ['8th', '7th', '6th'] : ['8th', '7th']) {
    const taps = await lockDay(t, name, g); if (!taps.some(r => r?.ok)) expect(`${name} ${g}: confirmed`, taps, 'one success')
  }
  expect('7th grade’s first day is orientation, so no written Bell Work is opened', await one(`select count(*) from bell_sessions s join classrooms c on c.id=s.classroom_id where c.campaign_grade='7th' and instructional_date=$1`, [day]), 0)
  expect('a double tap prepares each 8th grade class once', await one(`select count(*) from bell_sessions s join classrooms c on c.id=s.classroom_id where c.campaign_grade='8th' and instructional_date=$1`, [day]), 3)
  const c81 = cls('fictional.one', '8th', '1'), c82 = cls('fictional.one', '8th', '2'), x82 = cls('fictional.two', '8th', '2'), c73 = cls('fictional.one', '7th', '3'), x73 = cls('fictional.two', '7th', '3')
  const s81 = makeClass(c81, 0), s82 = makeClass(c82, 1), y82 = makeClass(x82, 2), s73 = makeClass(c73, 3), y73 = makeClass(x73, 4)

  start('Period 1: 26 students register, are approved and sign in')
  await at('09:01')
  await register(t1, s81)
  const signed = await signIn(s81, 6)
  expect('wrong PINs refused, then everyone signed in', signed, { ok: 26, wrongRefused: 6 })
  const pages = await Promise.all(s81.map(s => s.device.get('student page', '/crawler/welcome')))
  expect('first page after sign-in opens', count(pages, (p: { status: number }) => p.status === 200), 26)

  start('Period 1: Bell Work, everybody at once')
  const b81 = await Promise.all(s81.map(bellOf)), sid81 = await sessionId(c81)
  expect('students approved during class already have today’s Bell Work', count(b81, (b: Bell) => b.session?.id === sid81), 26)
  const early = s81.slice(0, 20), polls: Awaited<ReturnType<typeof board>>[] = []; let polling = true
  const watch = (async () => { while (polling) { polls.push(await board(t1, c81)); await sleep(60) } })()
  // 20 students submit together. Each press is sent twice, to both copies of the website, as an iPad does after a lost reply.
  const first = await Promise.all(early.flatMap((s, i) => { const b = b81[i].session!; return [s.device, other(s.device)].map(async d => { await spread(i); return submit(d, b, `Answer from seat ${i}`) }) }))
  polling = false; await watch
  expect('presses that saved a new answer (40 sent)', count(first, (r: { ok: boolean }) => r?.ok), 20)
  expect('the other 20 presses were refused politely', count(first, (r: { ok: boolean; error?: string }) => !r?.ok && /newer response exists/i.test(r?.error ?? '')), 20)
  expect('answers and first versions stored', [await one('select count(*) from bell_responses where session_id=$1', [sid81]), await one('select count(*) from bell_response_revisions v join bell_responses r on r.id=v.response_id where r.session_id=$1', [sid81])], [20, 20])
  const seen = polls.map(p => p.onTime)
  expect('teacher’s count never went down or above 20 while answers arrived', seen.every((n, i) => n <= 20 && (!i || n >= seen[i - 1])), true)
  expect('the teacher saw at least three different counts on the way', new Set(seen).size >= 3, true)
  expect('teacher’s count afterwards', await board(t1, c81), { onTime: 20, late: 0, excused: 0, missing: 0, waiting: 6 })
  expect('5 XP once for each of the 20', Object.values(await xpOf(c81)).sort((a, b) => b - a), [...Array(20).fill(5), ...Array(6).fill(0)])

  start('Period 1: changed answers, late work, an excuse')
  // Two tabs change the same answer at the same moment: one wins and the other is told, nothing is silently lost.
  const change = await Promise.all(early.slice(0, 8).flatMap((s, i) => { const b = b81[i].session!; return [submit(s.device, b, `Tab one ${i}`, 1), submit(other(s.device), b, `Tab two ${i}`, 1)] }))
  expect('one of two simultaneous changes is kept, for each of 8 students', [count(change, (r: { ok: boolean }) => r?.ok), count(change, (r: { ok: boolean }) => !r?.ok)], [8, 8])
  const excuse = await t1.call('excuse', A.bell, 'excuse-batch', { sessionId: sid81, ids: [s81[25].id] })
  expect('one student excused', excuse?.ok, true)
  await at('09:19')
  const late = await Promise.all(s81.slice(20, 24).map((s, i) => submit(s.device, b81[20 + i].session!, `Late answer ${i}`)))
  expect('four late answers saved', count(late, (r: { ok: boolean }) => r?.ok), 4)
  const lateChange = await submit(early[10].device, b81[10].session!, 'Changed after the deadline', 1)
  expect('an on-time answer may still be changed', lateChange?.ok, true)
  const refused = await submit(s81[25].device, b81[25].session!, 'I was excused')
  expect('an excused student is told so', refused?.error, 'This activity is excused or not required')
  expect('teacher’s count (the last student may still submit late until class ends)', await board(t1, c81), { onTime: 20, late: 4, excused: 1, missing: 0, waiting: 1 })
  expect('changing an answer after the deadline keeps “on time”, the first answer and the first time', (await rows('select status, original_response, response, revision, submitted_at < deadline as before from bell_responses where session_id=$1 and student_id=$2', [sid81, early[10].id]))[0], { status: 'on time', original_response: 'Answer from seat 10', response: 'Changed after the deadline', revision: 2, before: true })
  expect('no extra XP for changes or late work', Object.values(await xpOf(c81)).reduce((a, b) => a + b, 0), 100)

  start('Period 1: awards, corrections and Project Help')
  const ids81 = s81.map(s => s.id!), award = randomUUID()
  const gave = await Promise.all([t1, other(t1), t1].map(d => d.call('award XP', A.xp, { studentIds: ids81, delta: 2, reason: 'Teamwork', requestId: award })))
  expect('one class award pressed three times counts once', [count(gave, (r: { ok: boolean }) => r?.ok) > 0, Object.values(await xpOf(c81)).reduce((a, b) => a + b, 0)], [true, 152])
  const last = await rows('select student_id, (select xp from students where user_id=student_id) as xp, count(*)::int as events, count(undone_at)::int as undone from xp_events where student_id=any($1) group by student_id', [ids81])
  const expected = Object.fromEntries(last.map(r => [r.student_id, { xp: r.xp, events: r.events, undone: r.undone }]))
  const undo = await Promise.all([t1, other(t1)].map(d => d.call('correct XP', A.undoXp, award, ids81, expected)))
  expect('correcting it twice at once takes it back once', [count(undo, (r: { ok: boolean }) => r?.ok), Object.values(await xpOf(c81)).reduce((a, b) => a + b, 0)], [1, 100])
  const [project] = await rows(`select id from objectives where grade='8th' and category='Project' limit 1`), helped = s81[3].id!
  const helpIds = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()]
  const help = await Promise.all(helpIds.flatMap(r => [t1.call('Project Help', A.help, helped, project.id, r), other(t1).call('Project Help', A.help, helped, project.id, r)]))
  expect('five helps, each pressed twice, count five times', await one('select count(*) from project_help where student_id=$1 and undone_at is null', [helped]), 5)
  expect('no press ends in an error message', count(help, (r: { ok: boolean }) => !r?.ok), 0)
  const [h] = await rows('select id from project_help where student_id=$1 order by created_at limit 1', [helped])
  const unhelp = await Promise.all([t1.call('undo help', A.undoHelp, h.id), other(t1).call('undo help', A.undoHelp, h.id)])
  expect('undo pressed twice removes one', [count(unhelp, (r: { ok: boolean }) => r?.ok), await one('select count(*) from project_help where student_id=$1 and undone_at is null', [helped])], [1, 4])

  start('Period 1: Live Checkpoint')
  const question = { mode: 'check', kind: 'multiple', question: 'Fictional check: which repeats?', choices: ['Loop', 'Label', 'Lamp'], correct: 0 }
  const checkpoint = async (t: Device, list: Student[], correct: number) => {
    const c = list[0].cls, before = await xpOf(c)
    const taps = await Promise.all([t, other(t)].map(d => d.call('launch checkpoint', A.launch, { classroomId: c.id, config: question, seconds: 60 })))
    expect(`${c.teacher} ${c.name}: a double tap launches one question`, [new Set(taps.map(r => r?.data)).size, await one(`select count(*) from live_questions where classroom_id=$1 and status='open'`, [c.id])], [1, 1])
    if (!taps[0]?.data) throw Error(`The checkpoint did not start: ${JSON.stringify(taps)}`)
    const id = taps[0].data as string, views = await Promise.all(list.map(s => s.device.json<{ items: { board: { id: string } }[] }>('checkpoint status', '/api/checkpoint')))
    expect(`${c.teacher} ${c.name}: devices showing this question`, count(views, (v: { data: { items: { board: { id: string } }[] } }) => v.data.items[0]?.board.id === id), 26)
    const seenCounts: number[] = []; let go = true
    const w = (async () => { while (go) { const v = await t.json<{ roster: { response: unknown }[] }>('teacher checkpoint view', `/api/checkpoint?q=${id}`); seenCounts.push(v.data.roster.filter(r => r.response).length); await sleep(60) } })()
    const sent = await Promise.all(list.flatMap((s, i) => { const a = { id, round: 1, attempt: 1, answer: i < correct ? 'Loop' : 'Lamp' }; return [s.device, other(s.device)].map(async d => { await spread(i); return d.call('answer checkpoint', A.answer, a) }) }))
    go = false; await w
    const final = await t.json<{ roster: { response: unknown }[] }>('teacher checkpoint view', `/api/checkpoint?q=${id}`)
    expect(`${c.teacher} ${c.name}: teacher’s live count only rises, shows steps on the way, and ends exact`, [seenCounts.every((n, i) => n <= 26 && (!i || n >= seenCounts[i - 1])), new Set(seenCounts).size >= 3, final.data.roster.filter(r => r.response).length, final.data.roster.length], [true, true, 26, 26])
    const projector = (await t.get('projector view', `/api/checkpoint?c=${c.id}`)).text
    expect(`${c.teacher} ${c.name}: the projector’s data names no student`, list.some(s => projector.includes(s.id!) || projector.includes(`"${s.first}`)), false)
    expect(`${c.teacher} ${c.name}: 52 presses, answers saved`, [count(sent, (r: { ok: boolean }) => r?.ok), await one('select count(*) from live_responses where question_id=$1', [id])], [26, 26])
    const after = await xpOf(c), gained = list.map(s => after[s.id!] - before[s.id!])
    expect(`${c.teacher} ${c.name}: XP is 2 for answering and 5 more when correct`, gained, list.map((_, i) => i < correct ? 7 : 2))
    return id
  }
  const q81 = await checkpoint(t1, s81, 18)
  const timer = await Promise.all([t1, other(t1)].map(d => d.call('start timer', A.timer, c81.id, { op: 'start', ms: 300000 })))
  expect('class timer starts and is visible only to staff', [count(timer, (r: { ok: boolean }) => r?.ok) > 0, (await t1.json<{ timer: { status?: string } }>('timer', `/api/timer?c=${c81.id}`)).status, (await s81[0].device.json('timer', `/api/timer?c=${c81.id}`)).status], [true, 200, 401])

  start('Period 1 leaves, period 2 arrives in two rooms at once')
  await at('10:01')
  expect('the student who never answered is now missing', await board(t1, c81), { onTime: 20, late: 4, excused: 1, missing: 1, waiting: 0 })
  await Promise.all([register(t1, s82), register(t2, y82)])
  const both = await Promise.all([signIn(s82, 3), signIn(y82, 3)])
  expect('52 students sign in together', both.map(b => b.ok), [26, 26])
  const sid82 = await sessionId(c82), sidX = await sessionId(x82), xp81 = await xpOf(c81)
  const b82 = await Promise.all(s82.map(bellOf)), bX = await Promise.all(y82.map(bellOf))
  // Period 1 iPads are still signed in. They try their own closed work, then the next class's work.
  const stale = await Promise.all(s81.flatMap((s, i) => [submit(s.device, b81[i].session!, 'Too late', i < 8 || i === 10 ? 2 : i < 24 ? 1 : 0), submit(s.device, b82[0].session!, 'Wrong class')]))
  expect('period 1 students cannot save anything now (52 tries)', count(stale, (r: { ok: boolean }) => r?.ok), 0)
  const twoRooms = await Promise.all([...s82.flatMap((s, i) => [submit(s.device, b82[i].session!, `P2 ${i}`), submit(other(s.device), b82[i].session!, `P2 ${i}`)]), ...y82.map((s, i) => submit(s.device, bX[i].session!, `Room two ${i}`))])
  expect('two rooms submit at once: answers saved', [count(twoRooms, (r: { ok: boolean }) => r?.ok), await one('select count(*) from bell_responses where session_id=$1', [sid82]), await one('select count(*) from bell_responses where session_id=$1', [sidX])], [52, 26, 26])
  expect('each teacher sees only their own room', [await board(t1, c82), await board(t2, x82)], Array(2).fill({ onTime: 26, late: 0, excused: 0, missing: 0, waiting: 0 }))
  const spy = await t2.get('other teacher', `/teacher/teach-live?c=${c82.id}`)
  expect('teacher two cannot open, award or excuse in teacher one’s class', [spy.text.includes(s82[0].id!), (await t2.call('award XP', A.xp, { studentIds: [s82[0].id], delta: 5, requestId: randomUUID() }))?.ok, (await t2.call('excuse', A.bell, 'excuse-batch', { sessionId: sid82, ids: [s82[0].id] }))?.ok], [false, false, false])
  await t1.call('end checkpoint', A.control, { id: q81, action: 'end' })
  const [q82, qX] = await Promise.all([checkpoint(t1, s82, 20), checkpoint(t2, y82, 12)])
  const cross = await Promise.all([...s81.map(s => s.device.call('answer checkpoint', A.answer, { id: q82, round: 1, attempt: 1, answer: 'Loop' })), ...s82.map(s => s.device.call('answer checkpoint', A.answer, { id: qX, round: 1, attempt: 1, answer: 'Loop' }))])
  expect('nobody can answer another class’s checkpoint (52 tries)', count(cross, (r: { ok: boolean }) => r?.ok), 0)
  expect('period 1 records did not change during period 2', await xpOf(c81), xp81)
  // One shared iPad: the period 1 student signs out, and their old sign-in is worthless.
  const shared = s81[0].device, old = shared.copy()
  await shared.call('sign out', A.logout)
  expect('after sign-out the old sign-in no longer works', [(await old.json('Bell Work status', '/api/bell-work')).status, (await submit(old, b81[0].session!, 'x', 2))?.ok], [401, false])
  const next = await shared.form('student sign-in', A.student, { method: 'name', first: s82[0].first, initial: s82[0].initial, code: s82[0].pin })
  expect('the next student on the same iPad gets only their own work', [Boolean(next.redirect), (await shared.json<Bell>('Bell Work status', '/api/bell-work')).data.session?.response], [true, 'P2 0'])

  start('Period 3 in two rooms (7th grade)')
  await at('11:28')
  await Promise.all([register(t1, s73), register(t2, y73)])
  expect('52 students sign in together', (await Promise.all([signIn(s73), signIn(y73)])).map(b => b.ok), [26, 26])
  const wrongGrade = await submit(s73[0].device, b82[0].session!, 'Wrong grade')
  expect('a 7th grader cannot submit 8th grade work', wrongGrade?.ok, false)

  start('The game: repeated and simultaneous taps')
  const gamer = s81[5], [box] = await rows(`insert into loot_boxes(student_id, box_id, source, source_ref) select $1, id, 'rehearsal', 'rehearsal' from content where kind='box' order by id limit 1 returning id`, [gamer.id])
  const opened = await Promise.all(Array.from({ length: 6 }, (_, i) => (i % 2 ? other(gamer.device) : gamer.device).call('open loot', A.box, box.id)))
  const shown = opened.map(r => r?.data ?? r?.result ?? r), [kept] = await rows('select result_content_id as id from loot_boxes where id=$1 and opened_at is not null', [box.id])
  expect('one loot box tapped six times: one real opening, five repeats, all showing the one item that was kept', [count(shown, (r: { alreadyOpened?: boolean }) => !r?.alreadyOpened), count(shown, (r: { alreadyOpened?: boolean }) => r?.alreadyOpened === true), count(shown, (r: { item?: { id: string } }) => r?.item?.id === kept?.id), await one('select count(*) from inventory where student_id=$1 and content_id=$2', [gamer.id, kept?.id ?? ''])], [1, 5, 6, 1])
  const thief = await s81[6].device.call('open loot', A.box, box.id); expect('nobody can open another student’s box', thief?.ok, false)
  const races = (await rows(`select id from content where kind='race' order by id limit 2`)).map(r => r.id)
  const picks = await Promise.all([gamer.device.call('choose race', A.race, races[0], null, true), other(gamer.device).call('choose race', A.race, races[1], null, true)])
  expect('two races chosen at once: one is kept and locked', count(picks, (r: { ok: boolean }) => r?.ok), 1)

  // ------------------------------------------------------------------ Wednesday (late start)
  start('Wednesday, late-start schedule')
  await at('08:30', '2027-01-06')
  expect('yesterday’s sign-ins, teacher and student, have expired', [(await t1.get('teacher page', '/teacher')).status, (await s82[1].device.json('Bell Work status', '/api/bell-work')).status], [307, 401])
  t1 = await teacherIn('fictional.one'); t2 = await teacherIn('fictional.two')
  for (const [t, name] of [[t1, 'fictional.one'], [t2, 'fictional.two']] as const) {
    const r = [await lockDay(t, name, '8th'), await lockDay(t, name, '7th')]; expect(`${name}: both grades confirmed`, r.map(x => x.some(y => y?.ok) || x), [true, true])
  }
  const wed = await rows(`select to_char(deadline at time zone 'America/Indiana/Indianapolis','HH24:MI') as d from bell_sessions s where s.instructional_date=$1 and classroom_id=any($2) order by array_position($2, classroom_id)`, [day, [c81.id, c82.id, x82.id, c73.id, x73.id]])
  expect('on-time cutoffs follow the Wednesday bells', wed.map(w => w.d), ['09:58', '10:38', '10:38', '11:56', '11:56'])
  const wednesday: Record<string, number> = {}
  for (const [time, groups] of [['09:50', [s81]], ['10:36', [s82, y82]], ['11:54', [s73, y73]]] as const) {
    await at(time); const list = (groups as readonly Student[][]).flat()
    const inNow = await signIn(list); if (inNow.ok !== list.length) expect(`${time}: signed in`, inNow.ok, list.length)
    const work = await Promise.all(list.map(bellOf))
    const r = await Promise.all(list.slice(0, -2).map((s, i) => submit(s.device, work[i].sessions.find(x => x?.id && (x as { date?: string }).date === day) ?? work[i].session!, `Wednesday ${i}, "quoted", =1+1\nsecond line`)))
    wednesday[time] = count(r, (x: { ok: boolean }) => x?.ok); expect(`${time}: answers saved (two students never submit)`, wednesday[time], list.length - 2)
  }

  start('Thursday, two-hour delay announced after the day was already confirmed')
  await at('07:30', '2027-01-07')
  t1 = await teacherIn('fictional.one')
  const setDay = async (t: Device, d: string, kind: string | null, label = '', scope: { classroomId?: string } = {}) => { const input = { changes: [{ day: d, kind, label, ...scope }] }, p = await t.call('calendar preview', A.previewDay, input); if (!p?.ok) return p; const saved = await Promise.all([t, other(t)].map(x => x.call('calendar save', A.saveDay, input, p.data.token))); return saved.find(r => r?.ok) ?? saved[0] }
  const cutoffs = async () => (await rows(`select to_char(deadline at time zone 'America/Indiana/Indianapolis','HH24:MI') as d from bell_sessions where instructional_date=$1 and classroom_id=any($2) order by array_position($2, classroom_id)`, [day, [c81.id, c82.id, c73.id]])).map(r => r.d)
  expect('both grades confirmed before the announcement', [(await lockDay(t1, 'fictional.one', '8th')).some(r => r?.ok), (await lockDay(t1, 'fictional.one', '7th')).some(r => r?.ok), await cutoffs()], [true, true, ['09:18', '10:08', '11:30']])
  const history = async () => JSON.stringify(await rows(`select b.session_id, b.student_id, b.status, b.original_response, b.response, b.submitted_at, s.deadline from bell_responses b join bell_sessions s on s.id=b.session_id where s.instructional_date < $1 order by 1, 2`, [day]))
  const past = await history(), delay = await setDay(t1, day, 'two-hour-delay', 'Ice')
  expect('the delay is saved', delay?.ok ?? delay, true)
  expect('Bell Work that was already prepared moves to the delay bells', await cutoffs(), ['10:43', '11:18', '12:04'])
  await at('09:20'); await signIn([s81[0], s81[1]])
  const tooEarly = await bellOf(s81[0]), sidThu = await sessionId(c81)
  expect('at the normal bell time nothing is late and nobody can submit yet', [(await rows('select count(*)::int as n from bell_responses where session_id=$1', [sidThu]))[0].n, tooEarly.session?.id === sidThu && Boolean((await submit(s81[0].device, tooEarly.session!, 'Early'))?.ok)], [0, false])

  start('Thursday: an absent student and a student who joins late')
  await at('10:41')
  const absent = s81[25]
  expect('one student marked absent', (await t1.call('attendance', A.bell, 'attendance', { sessionId: sidThu, kind: 'attendance', ids: [absent.id], value: 'absent', note: '' }))?.ok, true)
  const late1: Student = { first: 'Newt', initial: 'Z', pin: '731846', cls: c81, device: new Device(bases[1]) }
  await t1.call('open registration', A.open, c81.id, 15); const [{ join_code: lateCode }] = await rows('select join_code from classroom_registration where classroom_id=$1', [c81.id])
  await late1.device.form('register', A.join, { requestId: randomUUID(), first: late1.first, initial: late1.initial, code: lateCode, pin: late1.pin, confirm: late1.pin })
  const [ask] = await rows(`select id from student_registrations where classroom_id=$1 and status='pending'`, [c81.id])
  const joined = await t1.call('approve', A.approve, ask?.id, null); await t1.call('lock registration', A.lock, c81.id)
  await signIn([late1]); const newBell = await bellOf(late1)
  expect('the new student is approved, has today’s Bell Work only, and submits on time', [joined?.ok, newBell.sessions.length, (await submit(late1.device, newBell.session!, 'First day'))?.ok, (await rows('select status from bell_responses where session_id=$1 and submitted_at < deadline', [sidThu])).map(r => r.status)], [true, 1, true, ['on time']])
  await at('11:12')
  // "Absent" and "excused" are separate marks on purpose: attendance never changes Bell Work by itself.
  const marked = await board(t1, c81), pardon = await t1.call('excuse', A.bell, 'excuse-batch', { sessionId: sidThu, ids: [absent.id] }), done = await board(t1, c81)
  expect('after class: absent alone still counts as missing; excused as well, it no longer does', [marked.missing, pardon?.ok, done.missing, done.excused], [26, true, 25, 1])
  expect('Tuesday and Wednesday answers, times and results did not change', await history() === past, true)

  start('Friday closed for snow')
  const [friday] = await rows(`select item_id from pacing_entries where classroom_id=$1 and planned_date='2027-01-08' order by position limit 1`, [c81.id])
  await at('15:00'); const snow = await setDay(t1, '2027-01-08', 'weather-closure', 'Snow')
  expect('the closure is saved', snow?.ok ?? snow, true)
  expect('Friday’s lesson moves to Monday', (await rows(`select planned_date::text as d from pacing_entries where classroom_id=$1 and item_id=$2`, [c81.id, friday.item_id]))[0]?.d, '2027-01-11')
  await at('09:16', '2027-01-08'); t1 = await teacherIn('fictional.one'); t2 = await teacherIn('fictional.two'); await signIn([s81[0]])
  expect('on the closed day no Bell Work opens for students', [await one('select count(*) from bell_sessions s join classrooms c on c.id=s.classroom_id join app_users u on u.id=c.teacher_id where instructional_date=$1 and u.username=$2', [day, 'fictional.one']), (await bellOf(s81[0])).session?.id === sidThu], [0, false])
  const projected = await t1.get('projector', `/display?c=${c81.id}`), shown81 = projected.text
  expect('the projector page opens and names no answer, PIN or private note', [projected.status, /Answer from seat|402917|"Ice"/.test(shown81)], [200, false])

  start('Weekly Excel export')
  await at('15:30')
  for (const [t, name, grade] of [[t1, 'fictional.one', '8th'], [t1, 'fictional.one', '7th'], [t2, 'fictional.two', '8th'], [t2, 'fictional.two', '7th']] as const) {
    const r = await t.call('weekly export', A.export, grade, '2027-01-04')
    if (!r?.ok) { expect(`${name} ${grade}: export made`, r, 'ok'); continue }
    const book = readXlsx(Buffer.from(r.data.base64, 'base64')), sheet = book.sheets.find(s => s.name === 'Bell Work Responses')!, head = sheet.rows[0].map(c => String(c.value))
    const col = (n: string) => head.indexOf(n), body = sheet.rows.slice(1).filter(x => x[0]?.value)
    const real = (await rows(`select count(*)::int as roster, count(b.id)::int as answers, count(*) filter (where v.status='on time')::int as "onTime", count(*) filter (where v.status='late')::int as late from bell_sessions s join classrooms c on c.id=s.classroom_id join app_users u on u.id=c.teacher_id join bell_roster r on r.session_id=s.id left join bell_responses b on b.session_id=s.id and b.student_id=r.student_id left join bell_response_revisions v on v.response_id=b.id and v.revision=1 where u.username=$1 and c.campaign_grade=$2`, [name, grade]))[0]
    const has = (n: string, v: string) => body.filter(x => String(x[col(n)]?.value ?? '') === v).length
    expect(`${name} ${grade}: rows, answers, on time and late match the database`, { roster: body.length, answers: body.filter(x => String(x[col('latest_response')]?.value ?? '')).length, onTime: has('original_punctuality', 'on time'), late: has('original_punctuality', 'late') }, real)
    const text = JSON.stringify(sheet.rows.map(x => x.map(c => c.value))), key = readXlsx(Buffer.from(r.data.keyBase64, 'base64')).sheets[0]
    expect(`${name} ${grade}: no student names or IDs in the workbook; the private key names every student`, [/"[A-Z][a-z]+ [A-E]\."/.test(text), /[0-9a-f]{8}-[0-9a-f]{4}-/.test(text), key.rows.slice(1).filter(x => /^S\d+/.test(String(x[0]?.value ?? ''))).length], [false, false, new Set(body.map(x => x[0].value)).size])
  }

  start('Monday: every class confirmed, then the snow day is announced')
  await at('07:40', '2027-01-11'); t1 = await teacherIn('fictional.one')
  const mine = (d: string) => rows(`select s.classroom_id, s.snapshot->>'title' as title, to_char(s.deadline at time zone 'America/Indiana/Indianapolis','HH24:MI') as cutoff, (select count(*)::int from bell_roster r where r.session_id=s.id) as students from bell_sessions s join classrooms c on c.id=s.classroom_id join app_users u on u.id=c.teacher_id where u.username='fictional.one' and s.instructional_date=$1 order by array_position($2::text[], s.classroom_id::text)`, [d, [c81.id, c82.id, c73.id]])
  const xpBefore = JSON.stringify([await xpOf(c81), await xpOf(c82), await xpOf(c73)]), answers = async () => JSON.stringify(await rows(`select b.session_id, b.student_id, b.status, b.original_response, b.response, b.submitted_at, s.deadline from bell_responses b join bell_sessions s on s.id=b.session_id where s.instructional_date < '2027-01-11' order by 1, 2`)), lastWeek = await answers()
  for (const g of ['8th', '7th', '6th']) await lockDay(t1, 'fictional.one', g)
  expect('Bell Work is ready for every class with students, 27, 26 and 26', (await mine(day)).map(x => x.students).filter(n => n > 0), [27, 26, 26])
  const closed = await setDay(t1, day, 'weather-closure', 'Snow'); expect('the day may still be set Off', closed?.ok ?? closed, true)
  expect('nothing is left to submit', await mine(day), [])
  const late2: Student = { first: 'Oona', initial: 'Z', pin: '731847', cls: c82, device: new Device(bases[0]) }
  await t1.call('open registration', A.open, c82.id, 15); const [{ join_code: code2 }] = await rows('select join_code from classroom_registration where classroom_id=$1', [c82.id])
  await late2.device.form('register', A.join, { requestId: randomUUID(), first: late2.first, initial: late2.initial, code: code2, pin: late2.pin, confirm: late2.pin })
  const [ask2] = await rows(`select id from student_registrations where classroom_id=$1 and status='pending'`, [c82.id]); const joined2 = await t1.call('approve', A.approve, ask2?.id, null); await t1.call('lock registration', A.lock, c82.id)
  await at('10:00'); await signIn([...s81, ...s82, late2]); const idle = await Promise.all([...s81, ...s82, late2].map(bellOf)), dated = (b: Bell, d: string) => b.sessions.filter(x => (x as { date?: string } | null)?.date === d).length
  expect('at 10:00 none of 53 students, one approved on the day off, has Bell Work of that day', [joined2?.ok, count(idle, (b: Bell) => dated(b, day) > 0)], [true, 0])

  start('Tuesday: one class is off; Wednesday: its makeup, a snow day called and cancelled')
  await at('07:40', '2027-01-12'); t1 = await teacherIn('fictional.one')
  const away = await setDay(t1, day, 'non-instructional', 'Assembly', { classroomId: c82.id }); expect('only Period 2 is off', away?.ok ?? away, true)
  await lockDay(t1, 'fictional.one', '8th'); const tuesday = await mine(day); expect('only Period 1 has Bell Work', tuesday.map(x => x.classroom_id === c81.id), [true])
  const [{ quarter }] = await rows('select quarter_id::text as quarter from pacing_plans where classroom_id=$1', [c81.id])
  const candidates = await rows(`select e.id::text as id from pacing_entries e where e.item_id=(select item_id from pacing_entries where classroom_id=$1 and planned_date=$2 and status<>'skipped' limit 1) and e.classroom_id=any($3)`, [c81.id, day, [c81.id, c82.id]])
  await at('15:00'); let planned: { ok?: boolean; error?: string } | undefined
  for (const { id } of candidates) { const change = { grade: '8th', quarterId: quarter, op: 'class-makeup', id, classroomId: c82.id, to: '2027-01-13' }, p = await t1.call('pacing preview', A.previewPacing, change); planned = p?.ok ? await t1.call('pacing save', A.savePacing, change, p.data.token) : p; if (planned?.ok) break }
  expect('Period 2 gets a makeup of Tuesday’s lesson on Wednesday', planned?.ok ?? planned, true)
  await at('07:30', '2027-01-13'); t1 = await teacherIn('fictional.one'); await lockDay(t1, 'fictional.one', '8th'); const ready = await mine(day)
  expect('Period 2 has Tuesday’s lesson, Period 1 the next one, on Wednesday bells', [ready.length, ready[1]?.title === tuesday[0].title, ready[0]?.title !== tuesday[0].title, ready.map(x => x.cutoff)], [2, true, true, ['09:58', '10:38']])
  const off = await setDay(t1, day, 'weather-closure', 'Snow'), during = await mine(day), on = await setDay(t1, day, null)
  expect('Off, then open again: both classes have exactly the same Bell Work', [off?.ok ?? off, during.length, on?.ok ?? on, JSON.stringify(await mine(day)) === JSON.stringify(ready)], [true, 0, true, true])
  for (const [time, list, c] of [['09:50', [...s81, late1], c81], ['10:30', [...s82, late2], c82]] as const) {
    await at(time); await signIn([...list]); const work = await Promise.all(list.map(bellOf)), sid = await sessionId(c), before = await xpOf(c)
    const r = await Promise.all(list.flatMap((s, i) => [s.device, other(s.device)].map(async d => { await spread(i); return submit(d, work[i].sessions.find(x => x?.id === sid)!, `Makeup week ${i}`) })))
    const after = await xpOf(c); expect(`${c.name}: 27 answers on time, each counted once, 5 XP each`, [count(r, (x: { ok: boolean }) => x?.ok), (await board(t1, c)).onTime, Object.keys(after).every(id => after[id] - (before[id] ?? 0) === 5)], [27, 27, true])
  }
  const tooLate = await t1.call('calendar preview', A.previewDay, { changes: [{ day, kind: 'weather-closure', label: '' }] }); expect('with answers the day can no longer be set Off', tooLate?.ok, false)
  const week = await t1.call('weekly export', A.export, '8th', '2027-01-11'), sheet2 = week?.ok ? readXlsx(Buffer.from(week.data.base64, 'base64')).sheets.find(s => s.name === 'Bell Work Responses')! : null, body2 = sheet2 ? sheet2.rows.slice(1).filter(x => x[0]?.value) : [], when = sheet2 ? sheet2.rows[0].map(c => String(c.value)).indexOf('original_punctuality') : -1
  expect('the weekly export has Tuesday (Period 1 only) and Wednesday, nothing from the snow day', [body2.length, body2.filter(x => String(x[when]?.value ?? '') === 'on time').length], [27 + 27 + 27, 54])
  expect('last week’s answers, times and results did not change', await answers() === lastWeek, true); expect('and the closed Monday gave or took no XP', JSON.stringify([JSON.parse(xpBefore)[2], 0]) === JSON.stringify([await xpOf(c73), 0]), true)

  start('Final counts')
  expect('students registered, all different accounts', [await one('select count(*) from students'), await one(`select count(distinct user_id) from students`)], [132, 132])
  expect('no student has two answers for one lesson, or two on-time awards for one day', [await one('select count(*) from (select 1 from bell_responses group by session_id, student_id having count(*)>1) x'), await one(`select count(*) from (select 1 from xp_events where category='bell-work' group by student_id, (created_at at time zone 'America/Indiana/Indianapolis')::date having count(*)>1) x`)], [0, 0])
  expect('every answer belongs to a student on that class’s roster', await one('select count(*) from bell_responses b left join bell_roster r on r.session_id=b.session_id and r.student_id=b.student_id where r.student_id is null'), 0)
  // A correction adds an opposite entry and marks the first one undone, so every entry counts in the sum.
  expect('each student’s XP equals the sum of their ledger, corrections included', await one(`select count(*) from students s where s.xp <> coalesce((select sum(delta) from xp_events e where e.student_id=s.user_id),0)`), 0)
  expect('requests that failed inside the website (HTTP 500 or no answer)', count(log, (l: { status: number }) => l.status === 0 || l.status >= 500), 0)
} catch (e) { console.error(e); checks.push({ section, name: 'the rehearsal ran to the end', expected: true, actual: String(e), pass: false }) } finally {
  clearInterval(sampler); await sql.end()
  const pct = (l: number[], p: number) => Math.round(l[Math.min(l.length - 1, Math.floor(l.length * p))])
  const times = [...new Set(log.map(l => l.kind))].map(kind => { const l = log.filter(x => x.kind === kind).map(x => x.ms).sort((a, b) => a - b); return { kind, requests: l.length, typical: pct(l, .5), p95: pct(l, .95), slowest: Math.round(l.at(-1)!) } }).sort((a, b) => b.requests - a.requests)
  const failed = checks.filter(c => !c.pass)
  writeFileSync(`${out}/result.json`, JSON.stringify({ passed: !failed.length, checks, times, connections: conn, poolPerCopy: Number(process.env.DB_POOL_MAX ?? 5), copies: bases.length, busyRetries: retries, requests: log.length }, null, 1))
  const cell = (v: unknown) => { const s = JSON.stringify(v); return (s.length > 110 ? s.slice(0, 107) + '…' : s).replaceAll('|', '\\|') }
  writeFileSync(`${out}/RESULTS.md`, [`# Full-class rehearsal results`, '', `**${checks.length - failed.length} of ${checks.length} checks passed.** ${log.length} requests, ${bases.length} copies of the website, up to ${process.env.DB_POOL_MAX ?? 5} database connections each. Local computer, fictional students. This does not measure the hosted website's capacity.`, '',
    `Database connections: most open ${conn.most}, most busy at once ${conn.mostBusy}, most waiting for another request ${conn.waitingForLock}. Sign-ins asked to wait and try again: ${retries}.`, '', '## Response times (milliseconds)', '| Request | Count | Typical | 95% under | Slowest |', '|---|---|---|---|---|', ...times.map(t => `| ${t.kind} | ${t.requests} | ${t.typical} | ${t.p95} | ${t.slowest} |`), '',
    '## Expected and actual', ...[...new Set(checks.map(c => c.section))].flatMap(s => ['', `### ${s}`, '| Check | Expected | Actual | |', '|---|---|---|---|', ...checks.filter(c => c.section === s).map(c => `| ${c.name} | ${cell(c.expected)} | ${cell(c.actual)} | ${c.pass ? '✓' : '**✗**'} |`)])].join('\n') + '\n')
  console.log(`\n${failed.length ? 'FAIL' : 'PASS'}: ${checks.length - failed.length} of ${checks.length} checks, ${log.length} requests, ${retries} retries, connections ${JSON.stringify(conn)}`)
  process.exitCode = failed.length ? 1 : 0
}
