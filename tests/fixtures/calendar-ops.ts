// The class week and the 25 changes that the lock matrix, the lock order test and the eight-tab stress run use. Fictional data only.
import assert from 'node:assert/strict'
import { pacingWorld, type World, type Change } from './pacing-world.ts'
import type { Queryable } from '../../src/lib/db.ts'
import type { SessionUser } from '../../src/lib/auth.ts'
import { planAcademicCalendar, type CalendarInput } from '../../src/lib/calendar/academic.ts'
import { setSchoolDay } from '../../src/lib/bell-work/school-day.ts'
import { attendanceAction } from '../../src/lib/bell-work/attendance.ts'
import { submitBell } from '../../src/lib/bell-work/server.ts'
import { changePacing, undoPacing } from '../../src/lib/curriculum/pacing-calendar.ts'
import { createPlan, pacingOp } from '../../src/lib/curriculum/pacing.ts'
import { editQuarterCalendar } from '../../src/lib/curriculum/quarter-calendar.ts'
import { completeGradeDay } from '../../src/lib/curriculum/grade-complete.ts'
import { lockGradeDay, relockGradeDay, saveToday, unlockGradeDay, plannedToday } from '../../src/lib/curriculum/grade-display.ts'
import { cookbookView, planReorder, undoReorder } from '../../src/lib/cookbook/server.ts'
import { setStudentActive, transferStudent } from '../../src/lib/intake/enrollment.ts'
import { approveRegistration, registerStudent, setRegistrationOpen } from '../../src/lib/enrollment/registration.ts'

export const DAY = '2027-01-07', EARLY = `${DAY}T11:30:00Z`, OPEN = `${DAY}T14:05:00Z`, PAST = '2027-01-06', D = (n: number) => `2027-01-${String(n).padStart(2, '0')}` // 6:30, and 9:05 when period 1 has opened
export type Base = 'morning' | 'prepared' | 'day off' | 'opened'
/** What the test may write. Every other table must end exactly as it began. */
const MAY_CHANGE = ['pacing_entries', 'pacing_plans', 'pacing_class_makeups', 'pacing_calendar_changes', 'curriculum_items', 'curriculum_quarters', 'cookbook_sequence_changes', 'audit_log', 'classroom_lessons', 'classroom_schedules', 'academic_calendar_exceptions', 'academic_day_overrides',
  'bell_sessions', 'bell_roster', 'bell_responses', 'bell_attendance', 'bell_makeups', 'bell_guidance_revisions', 'bell_day_closures', 'bell_day_closure_rows', 'app_users', 'students', 'student_registrations', 'enrollment_history', 'xp_events', 'announcements', 'inventory', 'achievements_earned', 'ascension_progress', 'bell_response_revisions']

export async function matrixWorld() {
  const w = await pacingWorld(EARLY, { clock: true }), { db, teacher } = w, [a, b] = [...w.eight].sort((x, y) => x.period.localeCompare(y.period)), seventh = w.classes.filter(c => c.campaign_grade === '7th')
  const add = async (c: { id: string }, name: string) => { const [u] = await db.query<{ id: string }>("insert into app_users(role, username, display_name) values ('student', $1, $1) returning id::text", [name]); await db.query("insert into students(user_id, classroom_id, real_name, crawler_name) values ($1,$2,'Fictional Student',$3)", [u.id, c.id, name]); return u.id }
  const kids = { a: [await add(a, 'MatrixA1'), await add(a, 'MatrixA2')], b: [await add(b, 'MatrixB1'), await add(b, 'MatrixB2')] }, away = await add(b, 'MatrixAway')
  await db.tx(q => setStudentActive(q, teacher.id, away, false))
  await db.tx(q => setRegistrationOpen(q, teacher, a.id, true, 60)); const [{ join_code }] = await db.query<{ join_code: string }>('select join_code from classroom_registration where classroom_id = $1', [a.id])
  const r = await registerStudent(db, { first: 'Matrixa', initial: 'G', code: join_code, pin: '482913', confirm: '482913', requestId: crypto.randomUUID() }); assert.ok(r); const [reg] = await db.query<{ id: string }>("select id::text from student_registrations where status = 'pending'"); assert.ok(reg)
  const change = (c: Change) => w.change(c)
  // Yesterday was taught in one class only: the other one still needs a makeup. One 7th grade class has no plan yet.
  const missed = (await w.on(PAST))!; await change({ op: 'complete', id: missed.id, classes: [a.id], on: PAST })
  const moved = await change({ op: 'swap', id: (await w.on(D(20)))!.id, with: (await w.on(D(21)))!.id })
  await db.query('delete from pacing_entries where classroom_id = $1', [seventh[1].id]); await db.query('delete from pacing_plans where classroom_id = $1', [seventh[1].id])
  const order = async (at: number) => { const o = (await cookbookView(db, teacher, '8th'))!.sequence.filter(x => x.movable).map(x => x.entryId); [o[at], o[at + 1]] = [o[at + 1], o[at]]; return o }
  const first = { grade: '8th', scope: 'both' as const, order: await order(12) }, pr = await db.tx(q => planReorder(q, teacher, first)), reordered = (await db.tx(q => planReorder(q, teacher, first, true, pr.token))).changeId
  await w.cal(D(28), 'two-hour-delay')
  const store = async (base: Base) => { const s = `snap_${base.replace(' ', '_')}`; await db.query(`create schema ${s}`); for (const t of MAY_CHANGE) await db.query(`create table ${s}.${t} as select * from public.${t}`) }
  const restore = (base: Base) => db.tx(async q => { await q.query('set local session_replication_role = replica'); for (const t of MAY_CHANGE) await q.query(`delete from public.${t}`); for (const t of MAY_CHANGE) await q.query(`insert into public.${t} overriding system value select * from snap_${base.replace(' ', '_')}.${t}`) })
  const fixed = async () => { const t = (await db.query<{ t: string }>("select tablename t from pg_tables where schemaname = 'public' order by 1")).map(r => r.t).filter(t => !MAY_CHANGE.includes(t)); return db.query(t.map(t => `select '${t}' t, md5(coalesce(string_agg(x::text, '|' order by x::text), '')) h from public."${t}" x`).join(' union all ') + ' order by 1') }
  await store('morning'); await w.lock(DAY)
  const [sa] = await db.query<{ id: string }>('select id::text from bell_sessions where classroom_id = $1 and instructional_date = $2', [a.id, DAY])
  await db.tx(q => attendanceAction(q, teacher, { sessionId: sa.id, ids: [kids.a[0]], kind: 'timing', note: 'Fictional approval', deadline: `${DAY}T14:40:00Z`, closesAt: `${DAY}T15:00:00Z` })); await store('prepared')
  await w.cal(DAY, 'non-instructional'); await store('day off'); await restore('prepared'); await store('opened')
  const known = new Set((await db.query<{ id: string }>('select id::text from app_users')).map(r => r.id))
  return { ...w, known, a, b, seventh, kids, away, reg: reg.id, missed: missed.id, moved: moved.changeId!, reordered, session: sa.id, order, store, restore, fixed }
}
export type W = Awaited<ReturnType<typeof matrixWorld>>
export type Op = { name: string; bases: Base[]; ready: (w: W) => Promise<(q: Queryable) => Promise<unknown>> }
const ALL: Base[] = ['morning', 'prepared', 'day off', 'opened'], BEFORE: Base[] = ['morning', 'prepared', 'day off']
const calendar = (name: string, bases: Base[], changes: object[] | ((w: W) => object[])): Op => ({ name, bases, ready: async w => { const input = { changes: typeof changes === 'function' ? changes(w) : changes } as CalendarInput, { token } = await w.db.tx(q => planAcademicCalendar(q, w.teacher, input)).catch(() => ({ token: 'from a page that was open before' })); return q => planAcademicCalendar(q, w.teacher, input, true, token) } })
const pacing = (name: string, bases: Base[], make: (w: W) => Promise<Change>): Op => ({ name, bases, ready: async w => { const c = w.full(await make(w)), { token } = await w.db.tx(q => changePacing(q, w.teacher, c)); return q => changePacing(q, w.teacher, c, true, token) } })
const versions = async (w: W, ids: string[]) => Promise.all(ids.map(async id => ({ id, version: Number((await w.db.query<{ v: number }>('select version as v from pacing_plans where classroom_id = $1', [id]))[0].v) })))
export const OPS: Op[] = [
  { name: 'Morning Setup', bases: ['morning'], ready: async w => { const [e] = await w.db.query<{ i: string; v: number }>("select e.item_id::text as i, i.version as v from pacing_entries e join curriculum_items i on i.id = e.item_id where e.classroom_id = $1 and e.planned_date = $2 and e.status <> 'skipped'", [w.a.id, DAY]), plan = await plannedToday(w.db, w.eight.map(c => String(c.id)), DAY); return q => lockGradeDay(q, w.teacher, { grade: '8th', date: DAY, itemId: e.i, version: Number(e.v), custom: null, plan }) } },
  { name: 'correct the prepared day', bases: ['prepared'], ready: async w => { const u = await w.db.tx(q => unlockGradeDay(q, w.teacher, { grade: '8th', date: DAY })); return q => relockGradeDay(q, w.teacher, { grade: '8th', date: DAY, versions: u.versions, fields: { ...u.fields, agenda: 'Fictional corrected plan', opening: 'Fictional corrected question' } as never }) } },
  { name: 'save the display for today', bases: ['morning'], ready: async w => { const [e] = await w.db.query<{ i: string }>('select item_id::text as i from pacing_entries where classroom_id = $1 and planned_date = $2', [w.a.id, DAY]); return q => saveToday(q, w.teacher, e.i, [w.a, w.b].map(c => ({ classroomId: c.id, version: 0 })), { title: 'Fictional title' }) } },
  calendar('today Off for the grade', ['morning', 'prepared', 'opened'], [{ day: DAY, kind: 'non-instructional', grade: '8th' }]),
  calendar('today Off for one class', ['morning', 'prepared'], w => [{ day: DAY, kind: 'non-instructional', classroomId: w.b.id }]),
  calendar('today opens again', ['day off'], [{ day: DAY, kind: null }]),
  calendar('today a two-hour delay', ALL, [{ day: DAY, kind: 'two-hour-delay' }]),
  calendar('a later day Off for the school', ALL, [{ day: D(12), kind: 'non-instructional' }]),
  { name: 'school day from Morning Setup', bases: ALL, ready: async w => q => setSchoolDay(q, w.teacher, [w.b.id, w.a.id], DAY, 'wednesday') },
  { name: 'edit the quarter', bases: ALL, ready: async w => { const [r] = await w.db.query<{ s: string; e: string; off: string[] }>('select starts_on::text as s, ends_on::text as e, days_off as off from curriculum_quarters where id = $1', [w.quarterId]), input = { id: w.quarterId, start: r.s, end: r.e, daysOff: [...r.off, D(14)] }, { token } = await w.db.tx(q => editQuarterCalendar(q, w.teacher, { ...input, apply: false })); return q => editQuarterCalendar(q, w.teacher, { ...input, apply: true, token }) } },
  pacing('swap today with tomorrow', ['morning'], async w => ({ op: 'swap', id: (await w.on(DAY))!.id, with: (await w.on(D(8)))!.id })),
  pacing('teach a lesson again', ALL, async w => ({ op: 'repeat', id: w.missed, to: D(13) })),
  pacing('makeup today for one class', ['morning'], async w => ({ op: 'class-makeup', id: w.missed, classroomId: w.b.id, to: DAY })),
  pacing('makeup tomorrow for one class', ALL, async w => ({ op: 'class-makeup', id: w.missed, classroomId: w.b.id, to: D(8) })),
  { name: 'undo a lesson move', bases: ALL, ready: async w => q => undoPacing(q, w.teacher, w.moved) },
  { name: 'mark the day taught', bases: ['morning', 'prepared', 'opened'], ready: async w => { const v = await versions(w, [w.a.id, w.b.id]); return q => completeGradeDay(q, w.teacher, { grade: '8th', date: DAY, versions: v }) } },
  { name: 'postpone in one class', bases: BEFORE, ready: async w => { const [e] = await w.db.query<{ id: string }>('select id::text from pacing_entries where classroom_id = $1 and planned_date = $2', [w.b.id, D(15)]), [v] = await versions(w, [w.b.id]); return q => pacingOp(q, w.teacher, w.b.id, { op: 'postpone', id: e.id }, { apply: true, version: v.version, confirm: true }) } },
  { name: 'new plan for a class', bases: BEFORE, ready: async w => q => createPlan(q, w.teacher, w.seventh[1].id, w.quarterId) },
  { name: 'Cookbook reorder', bases: ALL, ready: async w => { const input = { grade: '8th', scope: 'both' as const, order: await w.order(1) }, { token } = await w.db.tx(q => planReorder(q, w.teacher, input)); return q => planReorder(q, w.teacher, input, true, token) } },
  { name: 'Cookbook undo', bases: ALL, ready: async w => { const { token } = await w.db.tx(q => undoReorder(q, w.teacher, w.reordered)); return q => undoReorder(q, w.teacher, w.reordered, true, token) } },
  { name: 'approve a new student', bases: ALL, ready: async w => q => approveRegistration(q, w.teacher, w.reg, { isDemo: false }) },
  { name: 'restore a student', bases: ALL, ready: async w => q => setStudentActive(q, w.teacher.id, w.away, true) },
  { name: 'move a student to the other class', bases: ALL, ready: async w => q => transferStudent(q, w.teacher.id, w.kids.b[1], w.a.id) },
  { name: 'approve a later time', bases: ['prepared', 'opened'], ready: async w => q => attendanceAction(q, w.teacher, { sessionId: w.session, ids: [w.kids.a[1]], kind: 'timing', note: 'Fictional', deadline: `${DAY}T17:40:00Z`, closesAt: `${DAY}T18:00:00Z` }) },
  { name: 'a student answers', bases: ['opened'], ready: async w => { const s = { id: w.kids.a[1], role: 'student' } as SessionUser; return q => submitBell(q, s, w.session, 'Fictional answer', 0) } },
]

/** What a statement holds: a named lock, or the rows of a table it writes or locks. */
export const holds = (sql: string, args: unknown[] = []) => /pg_advisory_xact_lock/.test(sql) ? `${(/'([a-z-]+:)'/.exec(sql)?.[1] ?? args.find(x => /:$/.test(String(x))) ?? 'names')}${args.map(String).join(',').slice(0, 80)}` : (/^\s*(?:insert into|update|delete from)\s+(?:public\.)?"?([a-z_]+)/i.exec(sql)?.[1] ?? (/\bfor (?:no key )?update|\bfor share/i.test(sql) ? /\bfrom\s+([a-z_]+)/i.exec(sql)?.[1] : undefined))
