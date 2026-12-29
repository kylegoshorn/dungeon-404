// P1, December 28: a Cookbook reorder locked a grade's classes by period while every schedule change locks them by class ID,
// so saving both in the same instant could end in a database deadlock. Fictional data. Each collision is forced: the first
// side is held right after its first lock until the second side has started. That test needs two connections
// (TEST_DATABASE_URL, disposable PostgreSQL 17) and is skipped without them.
import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import { buildFixtureWorkbook, QUARTER } from './fixtures/pacing-workbook.ts'
import { previewImport, applyImport } from '../src/lib/curriculum/import.ts'
import { createPlan } from '../src/lib/curriculum/pacing.ts'
import { cookbookView, planReorder, undoReorder } from '../src/lib/cookbook/server.ts'
import { setSchoolDay } from '../src/lib/bell-work/school-day.ts'
import { attendanceAction } from '../src/lib/bell-work/attendance.ts'
import { withDayKind } from '../src/lib/bell-work/school-day-model.ts'
import { defaultSchedule, sessionWindow } from '../src/lib/bell-work/schedule.ts'
import { planAcademicCalendar } from '../src/lib/calendar/academic.ts'
import { lockGradeDay } from '../src/lib/curriculum/grade-display.ts'
import type { Queryable } from '../src/lib/db.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const ROUNDS = Number(process.env.LOCK_ROUNDS ?? 10)
const DAY = '2027-01-07', PAST = '2027-01-06', OTHER_DAY = '2027-02-01'
type Cook = 'this quarter' | 'both' | 'permanent' | 'undo of both'
type Other = 'school day' | 'academic calendar' | 'confirm all lessons'
const COOKS: Cook[] = ['this quarter', 'both', 'permanent', 'undo of both'], OTHERS: Other[] = ['school day', 'academic calendar', 'confirm all lessons']
const SCOPE = { 'this quarter': 'quarter', both: 'both', permanent: 'permanent', 'undo of both': 'both' } as const
const skip = process.env.TEST_DATABASE_URL ? false : 'needs two PostgreSQL connections'

async function world() {
  const db = await freshDb()
  const [t] = await db.query("select id from app_users where username='demo.teacher'"), teacher = { id: t.id, role: 'teacher' } as SessionUser
  // Period 1 gets the higher class ID and period 2 the lower, so "by period" and "by ID" are opposite orders.
  const [c1] = await db.query("select id from classrooms where campaign_grade='8th' and period='1'")
  const [c2] = await db.query("insert into classrooms(id,name,grade,period,campaign_grade,teacher_id) values('00000000-0000-4000-8000-000000000001','Fictional 8.2','8th','2','8th',$1) returning id", [t.id])
  const ids = [String(c1.id), String(c2.id)]; assert.ok(ids[0] > ids[1])
  await db.query('update students set classroom_id=$1 where user_id in (select user_id from students where classroom_id<>$2 order by user_id limit 6)', [c2.id, c1.id])
  const { id } = await db.tx(q => previewImport(q, teacher, 'Fixture.xlsx', buildFixtureWorkbook()))
  const { quarterId } = await db.tx(q => applyImport(q, teacher, { importId: id, quarter: { name: 'Fixture', ...QUARTER }, grades: ['6th', '7th', '8th'], rows: {}, retire: [] }))
  for (const c of ids) await db.tx(q => createPlan(q, teacher, c, quarterId))
  await db.query("update seasons set starts_on='2027-01-04',ends_on='2027-04-30' where status='active'")
  // History that must never move: yesterday's Bell Work with an answer, XP, and one individually approved time on DAY's eve.
  const w = sessionWindow(defaultSchedule('8th', '1')!, PAST), [season] = await db.query("select id from seasons where status='active'")
  const [s] = await db.query("insert into bell_sessions(classroom_id,season_id,instructional_date,snapshot,opens_at,deadline,closes_at,created_by) values($1,$2,$3,'{}',$4,$5,$6,$7) returning id", [c1.id, season.id, PAST, w.opensAt, w.deadline, w.closesAt, t.id])
  await db.query('insert into bell_roster(session_id,student_id,classroom_id,deadline,closes_at) select $1,user_id,classroom_id,$2,$3 from students where classroom_id=$4', [s.id, w.deadline, w.closesAt, c1.id])
  const [st] = await db.query('select user_id from students where classroom_id=$1 order by user_id limit 1', [c1.id])
  await db.tx(q => attendanceAction(q, teacher, { sessionId: s.id, ids: [st.user_id], kind: 'timing', note: 'Fictional approved time', deadline: `${PAST}T15:43:00.000Z`, closesAt: `${PAST}T16:10:00.000Z` }))
  await db.query("insert into bell_responses(session_id,student_id,original_response,response,deadline,status) values($1,$2,'Fictional answer','Fictional answer',$3,'on time')", [s.id, st.user_id, `${PAST}T15:43:00.000Z`])
  for (const sql of ['create schema base', 'create table base.entries as select * from pacing_entries', 'create table base.items as select id, sequence from curriculum_items']) await db.query(sql)
  return { db, teacher, ids }
}
type World = Awaited<ReturnType<typeof world>>

/** Back to the same starting point, so every round is the same collision. */
const restore = ({ db }: World) => db.tx(async q => {
  await q.query('update pacing_entries e set bell_session_id=null, published_at=null, status=b.status, position=b.position, planned_date=b.planned_date from base.entries b where b.id=e.id')
  await q.query('update curriculum_items i set sequence=b.sequence from base.items b where b.id=i.id')
  await q.query('delete from bell_roster where session_id in (select id from bell_sessions where instructional_date=$1)', [DAY])
  await q.query('delete from classroom_lessons'); await q.query('delete from classroom_schedules'); await q.query('delete from academic_calendar_exceptions')
  await q.query('delete from bell_sessions where instructional_date=$1', [DAY])
})
/** Every table a reorder or one of the three schedule changes may write. All others must stay byte for byte the same. */
const MAY_CHANGE = new Set(['pacing_entries', 'pacing_plans', 'curriculum_items', 'cookbook_sequence_changes', 'audit_log', 'classroom_lessons', 'bell_sessions', 'bell_roster', 'classroom_schedules', 'academic_calendar_exceptions'])
async function untouched({ db }: World) {
  const tables = (await db.query("select tablename t from pg_tables where schemaname='public' order by 1")).map(r => String(r.t)).filter(t => !MAY_CHANGE.has(t))
  const all = await db.query(tables.map(t => `select '${t}' t, count(*)::int n, md5(coalesce(string_agg(x::text, '|' order by x::text), '')) h from public."${t}" x`).join(' union all ') + ' order by 1')
  const past = await db.query("select md5(string_agg(x::text,'|' order by x::text)) h from bell_roster x where session_id in (select id from bell_sessions where instructional_date=$1)", [PAST])
  return { all, past, session: await db.query('select * from bell_sessions where instructional_date=$1', [PAST]) }
}
async function state({ db, ids }: World) {
  const plans = await Promise.all(ids.map(c => db.query('select id::text, item_id::text item, kind, position, planned_date::text d, published_at is not null published, bell_session_id from pacing_entries where classroom_id=$1 order by position', [c])))
  const master = (await db.query("select id::text, sequence from curriculum_items where grade='8th' order by sequence, id")) as { id: string; sequence: number }[]
  const [h] = await db.query('select count(*)::int n, count(undone_at)::int u from cookbook_sequence_changes')
  const sessions = await db.query("select s.classroom_id::text c, s.opens_at, s.deadline, s.closes_at, (select count(*)::int from bell_roster r where r.session_id=s.id and r.deadline=s.deadline and r.closes_at=s.closes_at) roster, (select count(*)::int from students st join app_users u on u.id=st.user_id and u.active where st.classroom_id=s.classroom_id) students from bell_sessions s where instructional_date=$1 order by 1", [DAY])
  const displays = await db.query('select classroom_id from classroom_lessons where published_at is not null')
  const configs = await db.query('select classroom_id::text c, config from classroom_schedules where classroom_id=any($1::uuid[]) order by 1', [ids])
  return { plans, master, history: h as { n: number; u: number }, sessions, displays, kinds: ids.map(c => (configs.find(x => x.c === c)?.config as { overrides?: Record<string, string> })?.overrides?.[OTHER_DAY] ?? null) }
}

const gate = () => { let open!: () => void; const wait = new Promise<void>(r => { open = r }); return { open, wait } }
const pause = (ms: number) => new Promise<void>(r => setTimeout(r, ms))
type Outcome = { ok: boolean; code?: string; message?: string }

async function collide(w: World, cook: Cook, other: Other, cookFirst: boolean, round: number) {
  const { db, teacher, ids } = w
  await restore(w)
  const view = (await cookbookView(db, teacher, '8th'))!, entries = view.sequence.filter(x => x.movable).map(x => x.entryId)
  const at = view.sequence.filter(x => x.movable).findIndex(x => x.plannedDate === DAY); assert.ok(at >= 0)
  const order = [...entries]; [order[at], order[at + 1]] = [order[at + 1], order[at]] // today's lesson changes place with tomorrow's
  const input = { grade: '8th', scope: SCOPE[cook], order }
  let undoOf = ''
  if (cook === 'undo of both') { const p = await db.tx(q => planReorder(q, teacher, input)); undoOf = (await db.tx(q => planReorder(q, teacher, input, true, p.token))).changeId }
  const token = undoOf ? (await db.tx(q => undoReorder(q, teacher, undoOf))).token : (await db.tx(q => planReorder(q, teacher, input))).token
  const [today] = await db.query('select i.id::text, i.version from pacing_entries e join curriculum_items i on i.id=e.item_id where e.classroom_id=$1 and e.planned_date=$2', [ids[0], DAY])
  const kind = round % 2 ? 'delay' : 'wednesday', change = { changes: [{ day: OTHER_DAY, kind: kind === 'delay' ? 'two-hour-delay' : 'wednesday' }] }
  const saveCook = (q: Queryable) => undoOf ? undoReorder(q, teacher, undoOf, true, token) : planReorder(q, teacher, input, true, token)
  const calToken = other === 'academic calendar' ? (await db.tx(q => planAcademicCalendar(q, teacher, change))).token : ''
  const saveOther = (q: Queryable): Promise<unknown> => other === 'school day' ? setSchoolDay(q, teacher, ids, OTHER_DAY, kind)
    : other === 'academic calendar' ? planAcademicCalendar(q, teacher, change, true, calToken)
    : lockGradeDay(q, teacher, { grade: '8th', date: DAY, itemId: today.id, version: today.version, custom: null })

  const before = await state(w), fixed = await untouched(w)
  // The first side stops after its first class lock, or its first lesson-row write or lock, whichever its own code does first.
  const held = gate(), release = gate(), started = gate(), locks: { first: string[]; second: string[] } = { first: [], second: [] }
  const watch = (q: Queryable, side: 'first' | 'second'): Queryable => ({ ...q, query: async (sql: string, args: unknown[] = []) => {
    if (side === 'second') started.open()
    const r = await q.query(sql, args)
    if (/pg_advisory_xact_lock/.test(sql) && sql.includes("'pacing:'")) {
      locks[side].push(String(args[0]))
      if (side === 'first' && locks.first.length === 1) { held.open(); await release.wait }
    }
    return r
  } } as Queryable)
  const run = (f: (q: Queryable) => Promise<unknown>, side: 'first' | 'second'): Promise<Outcome> =>
    db.tx(q => f(watch(q, side))).then(() => ({ ok: true }), e => ({ ok: false, code: (e as { code?: string }).code, message: (e as Error).message }))
  const [f1, f2] = cookFirst ? [saveCook, saveOther] : [saveOther, saveCook]
  const one = run(f1, 'first')
  await Promise.race([held.wait, one, pause(3000)]) // "permanent" takes no class lock at all: it simply finishes
  const two = run(f2, 'second')
  await started.wait; await Promise.race([two, pause(60)]); release.open()
  const [a, b] = await Promise.all([one, two]), c = cookFirst ? a : b, o = cookFirst ? b : a
  const after = await state(w)

  // Complete database state, whatever the outcome was.
  assert.deepEqual(await untouched(w), fixed, 'answers, XP, approved times, students and every other table are unchanged')
  const lessons = (s: typeof after, i: number) => s.plans[i].map(e => e.item)
  assert.deepEqual(lessons(after, 0), lessons(after, 1), 'both classes keep one order: no half reorder')
  for (const i of [0, 1]) assert.deepEqual(after.plans[i].map(e => [e.id, e.item, e.kind]).sort(), before.plans[i].map(e => [e.id, e.item, e.kind]).sort(), 'no lesson lost, doubled or replaced')
  for (const e of after.plans.flat()) if (e.published) assert.equal(e.d, DAY, 'a lesson the students already have is never moved')
  assert.deepEqual(after.plans[0].map(e => e.d), before.plans[0].map(e => e.d), 'the same school days are used')
  const swap = (x: unknown[], i: number) => { const y = [...x]; [y[i], y[i + 1]] = [y[i + 1], y[i]]; return y }
  const p0 = before.plans[0].findIndex(e => e.d === DAY), m0 = before.master.findIndex(m => m.id === (cook === 'undo of both' ? lessons(before, 0)[p0] : today.id))
  assert.deepEqual(lessons(after, 0), c.ok && cook !== 'permanent' ? swap(lessons(before, 0), p0) : lessons(before, 0))
  assert.deepEqual(after.master.map(m => m.id), c.ok && cook !== 'this quarter' ? swap(before.master.map(m => m.id), m0) : before.master.map(m => m.id))
  assert.deepEqual(after.master.map(m => m.sequence), before.master.map(m => m.sequence))
  assert.deepEqual(after.history, { n: before.history.n + (c.ok ? 1 : 0), u: before.history.u + (c.ok && undoOf ? 1 : 0) }) // an undo is recorded as a change too
  if (other === 'confirm all lessons') {
    assert.equal(after.sessions.length, o.ok ? 2 : 0, 'Bell Work for both classes or for none'); assert.equal(after.displays.length, o.ok ? 2 : 0)
    for (const s of after.sessions) { assert.ok(Number(s.students) > 0); assert.equal(s.roster, s.students, 'each student once, on the class time') }
    if (o.ok) { const t = sessionWindow(defaultSchedule('8th', '1')!, DAY), s = after.sessions.find(x => x.c === ids[0])!; assert.deepEqual([s.opens_at, s.deadline, s.closes_at].map(x => new Date(x as string).toISOString()), [t.opensAt, t.deadline, t.closesAt].map(x => x.toISOString())) }
  } else assert.deepEqual(after.kinds, o.ok ? ['1', '2'].map(p => withDayKind(defaultSchedule('8th', p), OTHER_DAY, kind).overrides![OTHER_DAY]) : before.kinds, 'the day changed for both classes or for none')

  // A refused side can simply be done again from a fresh preview (a reorder unless today's lesson is already with the students).
  if (!o.ok) {
    if (other === 'academic calendar') { const p = await db.tx(q => planAcademicCalendar(q, teacher, change)); await db.tx(q => planAcademicCalendar(q, teacher, change, true, p.token)) } else {
      const [now] = await db.query('select i.id::text, i.version from pacing_entries e join curriculum_items i on i.id=e.item_id where e.classroom_id=$1 and e.planned_date=$2', [ids[0], DAY])
      await db.tx(q => other === 'school day' ? setSchoolDay(q, teacher, ids, OTHER_DAY, kind) : lockGradeDay(q, teacher, { grade: '8th', date: DAY, itemId: now.id, version: now.version, custom: null }) as Promise<unknown>)
    }
  }
  if (!c.ok && !undoOf) {
    const open = (await cookbookView(db, teacher, '8th'))!.sequence.filter(x => x.movable).map(x => x.entryId), n = { grade: '8th', scope: SCOPE[cook], order: swap(open, open.length - 2) as string[] }
    const p = await db.tx(q => planReorder(q, teacher, n)); assert.ok((await db.tx(q => planReorder(q, teacher, n, true, p.token))).changeId)
  }
  return { cook, other, first: cookFirst ? 'cookbook' : 'schedule', round, cookbook: c, schedule: o, locks }
}
export type Collision = Awaited<ReturnType<typeof collide>>

test('a reorder and its undo hold the lessons first, then the classes by class ID', async () => {
  const w = await world(), { db, teacher, ids } = w
  try {
    const order = (await cookbookView(db, teacher, '8th'))!.sequence.filter(x => x.movable).map(x => x.entryId); [order[1], order[2]] = [order[2], order[1]]
    const steps: string[] = [], watch = (q: Queryable): Queryable => ({ ...q, query: (sql: string, args: unknown[] = []) => {
      const step = sql.includes("'pacing:'") ? String(args[0]) : sql.includes("'cookbook-seq:'") ? 'sequence' : /update curriculum_items|from curriculum_items.*for no key update/.test(sql) ? 'lessons' : ''
      if (step && !steps.includes(step)) steps.push(step)
      return q.query(sql, args)
    } } as Queryable)
    const input = { grade: '8th', scope: 'both' as const, order }, wanted = ['sequence', 'lessons', ids[1], ids[0]]
    const p = await db.tx(q => planReorder(q, teacher, input)), { changeId } = await db.tx(q => planReorder(watch(q), teacher, input, true, p.token))
    assert.deepEqual(steps.splice(0), wanted)
    const u = await db.tx(q => undoReorder(q, teacher, changeId)); await db.tx(q => undoReorder(watch(q), teacher, changeId, true, u.token))
    assert.deepEqual(steps, wanted)
  } finally { await db.close() }
})

test(`Cookbook changes against schedule changes: ${COOKS.length} x ${OTHERS.length} pairs, each side first, ${ROUNDS} times each: no deadlock, nothing half saved, retry works`, { skip }, async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.parse(`${DAY}T11:00:00Z`) })
  const results: Collision[] = []
  try {
    await Promise.all(OTHERS.map(async other => {
      const w = await world()
      try { for (const cook of COOKS) for (const cookFirst of [true, false]) for (let i = 1; i <= ROUNDS; i++) results.push(await collide(w, cook, other, cookFirst, i)) } finally { await w.db.close() }
    }))
  } finally { mock.timers.reset() }
  const deadlock = (r: Collision) => [r.cookbook, r.schedule].some(x => x.code === '40P01')
  if (process.env.LOCK_LOG) for (const r of results) console.log('ROUND ' + JSON.stringify(r))
  for (const o of OTHERS) for (const c of COOKS) for (const f of ['cookbook', 'schedule']) {
    const g = results.filter(r => r.other === o && r.cook === c && r.first === f), refused = g.flatMap(r => [r.cookbook, r.schedule]).filter(x => !x.ok && x.code !== '40P01')
    console.log(`# ${o} / ${c} / ${f} first: ${g.length} runs, ${g.filter(deadlock).length} deadlocks, ${g.filter(r => r.cookbook.ok && r.schedule.ok).length} both saved${refused.length ? `, ${refused.length} refused: ${[...new Set(refused.map(x => x.message))].join(' / ')}` : ''}`)
    assert.equal(g.length, ROUNDS)
  }
  assert.deepEqual(results.filter(deadlock).map(r => [r.other, r.cook, r.first, r.round]), [], 'no deadlock')
  // A refusal is always a sentence for the teacher, never a database error.
  for (const x of results.flatMap(r => [r.cookbook, r.schedule])) if (!x.ok) { assert.equal(x.code, undefined); assert.match(x.message!, /^(Only|The plan|This |Nothing|That |A completed)/) }
  // Both are saved. The one exception: today's lesson was just confirmed for the students, so it can no longer be moved.
  for (const r of results) { assert.ok(r.schedule.ok, JSON.stringify(r)); assert.equal(r.cookbook.ok, !(r.other === 'confirm all lessons' && r.first === 'schedule' && r.cook !== 'permanent'), JSON.stringify(r)) }
  // Every side takes the class locks in ID order.
  for (const r of results) for (const l of [r.locks.first, r.locks.second]) { const seen = [...new Set(l)]; assert.deepEqual(seen, [...seen].sort()) }
})
