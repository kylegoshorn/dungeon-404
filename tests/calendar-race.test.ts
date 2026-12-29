// Simultaneous Academic Calendar saves, Morning Setup, Bell Work preparation and lesson moves. Whichever is second waits and
// then uses, or refuses because of, what the first one saved. Every pair is started together ten times with a small, varied
// head start for either side. With one connection (PGlite) the pairs run one after the other. Fictional data.
import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import { buildFixtureWorkbook, QUARTER } from './fixtures/pacing-workbook.ts'
import type { SessionUser } from '../src/lib/auth.ts'
import { previewImport, applyImport } from '../src/lib/curriculum/import.ts'
import { createPlan, pacingOp } from '../src/lib/curriculum/pacing.ts'
import { gradeItems, lockGradeDay } from '../src/lib/curriculum/grade-display.ts'
import { planAcademicCalendar, type CalendarInput } from '../src/lib/calendar/academic.ts'
import { classSchedule, setSchoolDay } from '../src/lib/bell-work/school-day.ts'
import { sessionWindow } from '../src/lib/bell-work/schedule.ts'

const TIMES = 10, DAY = '2027-01-07', AT = Date.parse('2027-01-07T11:30:00Z') // 6:30 in Indianapolis, before school
async function world() {
  mock.timers.enable({ apis: ['Date'], now: AT })
  const db = await freshDb()
  const [tr] = await db.query("select teacher_id as id from classrooms where campaign_grade='8th' and period='1'"), teacher = { id: tr.id, role: 'teacher' } as SessionUser
  await db.query("update seasons set starts_on='2026-12-01', ends_on='2027-06-30' where status='active'")
  await db.query("insert into classrooms(name,grade,period,campaign_grade,teacher_id) values ('8th Grade · Extra','8th','2','8th',$1)", [teacher.id])
  const { id } = await db.tx(q => previewImport(q, teacher, 'Fixture.xlsx', buildFixtureWorkbook()))
  const r = await db.tx(q => applyImport(q, teacher, { importId: id, quarter: { name: 'Fixture Quarter', ...QUARTER }, grades: ['6th', '7th', '8th'], rows: {}, retire: [] }))
  const classes = await db.query<{ id: string; name: string; campaign_grade: string; period: string }>("select id::text, name, campaign_grade, period::text from classrooms where teacher_id=$1 order by id", [teacher.id])
  for (const c of classes) await db.tx(q => createPlan(q, teacher, c.id, r.quarterId))
  const eight = classes.filter(c => c.campaign_grade === '8th')
  const items = await gradeItems(db, teacher.id, '8th'), item = items.find(i => String(i.content.openingMode).startsWith('written'))!
  const preview = (input: CalendarInput) => db.tx(q => planAcademicCalendar(q, teacher, input))
  const apply = (input: CalendarInput, token: string) => db.tx(q => planAcademicCalendar(q, teacher, input, true, token))
  const lock = () => db.tx(q => lockGradeDay(q, teacher, { grade: '8th', date: DAY, itemId: item.id, version: item.version, custom: null }))
  const off = (day = DAY, kind: string | null = 'non-instructional', scope: object = {}) => ({ changes: [{ day, kind, ...scope }] })
  /** Back to the start: no Bell Work, no settings, every lesson on its first date. */
  const first = JSON.stringify(await db.query('select id, planned_date::text as d from pacing_entries'))
  const reset = async () => {
    await db.query('delete from bell_day_closures'); await db.query('delete from bell_roster'); await db.query('update pacing_entries set published_at=null, bell_session_id=null'); await db.query('delete from bell_sessions'); await db.query('delete from classroom_lessons'); await db.query('delete from classroom_schedules')
    await db.query('delete from academic_calendar_exceptions'); await db.query('delete from academic_day_overrides'); await db.query('delete from academic_school_years')
    await db.query('update curriculum_quarters set days_off=$1::jsonb', [JSON.stringify(QUARTER.daysOff)]); await db.query("update pacing_plans set extra_days_off='[]'::jsonb")
    await db.query("update pacing_entries p set planned_date=x.d from jsonb_to_recordset($1::jsonb) x(id uuid, d date) where p.id=x.id", [first])
  }
  /** Starts both with a varied head start; a deadlock or an unexpected error fails the test. */
  const race = async (n: number, a: () => Promise<unknown>, b: () => Promise<unknown>, expected: RegExp) => {
    const wait = (ms: number) => new Promise(r => setTimeout(r, ms)), lead = [0, 0, 2, 5, 9][n % 5] * (n < 5 ? 1 : -1)
    const out = await Promise.allSettled([wait(Math.max(0, lead)).then(a), wait(Math.max(0, -lead)).then(b)])
    for (const x of out) if (x.status === 'rejected') assert.match(String(x.reason?.message), expected)
    return out.map(x => x.status === 'fulfilled')
  }
  const sessions = () => db.query<{ c: string; o: string; d: string; e: string }>('select classroom_id::text as c, opens_at as o, deadline as d, closes_at as e from bell_sessions where instructional_date=$1', [DAY])
  const lessonsOn = async (day: string) => (await db.query<{ n: number }>("select count(*)::int as n from pacing_entries where planned_date=$1 and status<>'skipped' and classroom_id=any($2::uuid[])", [day, eight.map(c => c.id)]))[0].n
  return { db, teacher, classes, eight, preview, apply, lock, off, reset, race, sessions, lessonsOn, close: async () => { mock.timers.reset(); await db.close() } }
}

test('two calendar saves from two tabs: one is saved, the other must preview again; the same button pressed twice saves once', async () => {
  const w = await world()
  try {
    for (let n = 0; n < TIMES; n++) {
      await w.reset(); const a = w.off(DAY, 'two-hour-delay'), b = w.off(DAY, 'normal', { grade: '8th' }), [ta, tb] = [(await w.preview(a)).token, (await w.preview(b)).token]
      const r = await w.race(n, () => w.apply(a, ta), () => w.apply(b, tb), /Preview again/)
      assert.equal(r.filter(Boolean).length, 1)
      const live = await w.db.query('select kind from academic_calendar_exceptions where removed_at is null union all select kind from academic_day_overrides where removed_at is null'); assert.deepEqual(live.map(x => x.kind), [r[0] ? 'two-hour-delay' : 'normal'])
      for (const c of w.eight) assert.equal((await classSchedule(w.db, c))!.overrides[DAY], r[0] ? 'delay' : 'standard')
      await w.reset(); const t = (await w.preview(a)).token
      assert.equal((await w.race(n, () => w.apply(a, t), () => w.apply(a, t), /Preview again/)).filter(Boolean).length, 1)
      assert.equal((await w.db.query('select 1 from academic_calendar_exceptions')).length, 1)
    }
  } finally { await w.close() }
})

test('Morning Setup against Off: the day is either prepared or closed, never both', async t => {
  const w = await world(), won = [0, 0]
  try {
    for (let n = 0; n < TIMES; n++) for (const scope of [{}, { grade: '8th' }]) {
      await w.reset(); const input = w.off(DAY, 'non-instructional', scope), token = (await w.preview(input)).token
      const [prepared, closed] = await w.race(n, w.lock, () => w.apply(input, token), /No instruction scheduled|no instruction scheduled|already has Bell Work|Existing Bell Work|Preview again|published or completed/)
      won[prepared ? 0 : 1]++
      assert.equal(Number(prepared) + Number(closed), 1, `prepared ${prepared}, closed ${closed}`)
      assert.equal((await w.sessions()).length, prepared ? 2 : 0); assert.equal(await w.lessonsOn(DAY), prepared ? 2 : 0)
      assert.equal((await classSchedule(w.db, w.eight[0]))!.overrides[DAY] === null, closed)
    }
    t.diagnostic(`prepared first ${won[0]} times, closed first ${won[1]} times`)
  } finally { await w.close() }
})

test('Morning Setup against one class off, a delay or Normal: Bell Work always has the saved schedule’s times', async () => {
  const w = await world()
  try {
    for (let n = 0; n < TIMES; n++) for (const [kind, scope] of [['two-hour-delay', {}], ['normal', { grade: '8th' }], ['non-instructional', { classroomId: w.eight[1].id }]] as const) {
      await w.reset(); const input = w.off(DAY, kind, scope), t = (await w.preview(input)).token
      const [prepared, saved] = await w.race(n, w.lock, () => w.apply(input, t), /already has Bell Work|Existing Bell Work|Preview again/)
      assert.ok(prepared, 'the grade still meets'); const s = await w.sessions()
      if (kind === 'non-instructional') { assert.equal(s.length, saved ? 1 : 2); if (saved) assert.equal(s[0].c, w.eight[0].id); continue }
      assert.equal(s.length, 2)
      for (const x of s) { const win = sessionWindow(await classSchedule(w.db, w.eight.find(c => c.id === x.c)!), DAY); assert.deepEqual([x.o, x.d, x.e].map(d => +new Date(d)), [win.opensAt, win.deadline, win.closesAt].map(Number)) }
    }
  } finally { await w.close() }
})

test('a lesson move and the Bell Work page against a calendar change: no lost move, no lesson on a closed day, no deadlock', async () => {
  const w = await world()
  try {
    for (let n = 0; n < TIMES; n++) {
      await w.reset(); const day = '2027-01-12', input = w.off(day), t = (await w.preview(input)).token, c = w.eight[0]
      const [p] = await w.db.query('select version from pacing_plans where classroom_id=$1', [c.id]), [e] = await w.db.query("select id from pacing_entries where classroom_id=$1 and planned_date='2027-01-11'", [c.id])
      const r = await w.race(n, () => w.db.tx(q => pacingOp(q, w.teacher, c.id, { op: 'postpone', id: e.id }, { apply: true, version: Number(p.version) })), () => w.apply(input, t), /changed|Preview again|Reload|would differ/)
      assert.ok(r.some(Boolean))
      if (r[1]) assert.equal(await w.lessonsOn(day), 0, 'no lesson stays on the closed day')
      // The Bell Work page writes one class's day while the calendar sets another day for everyone.
      await w.reset(); const t2 = (await w.preview(input)).token
      await w.race(n, () => w.db.tx(q => setSchoolDay(q, w.teacher, w.classes.map(x => x.id), DAY, 'delay')), () => w.apply(input, t2), /Preview again/)
      const o = (await classSchedule(w.db, c))!.overrides; assert.deepEqual([o[DAY], o[day]], ['delay', null], 'neither change overwrites the other')
    }
  } finally { await w.close() }
})

test('two school-year saves: the second is refused, never merged silently', async () => {
  const w = await world()
  try {
    const slots = (start: string) => [1, 2, 3, 4].map(number => ({ number, start: number === 1 ? start : null, end: null, curriculumQuarterId: null })), none = slots('').map(s => ({ ...s, start: null }))
    for (let n = 0; n < TIMES; n++) {
      await w.reset(); const a = { schoolYear: { startYear: 2027, slots: slots('2027-08-04'), expected: none } }, b = { schoolYear: { startYear: 2027, slots: slots('2027-08-09'), expected: none } }, [ta, tb] = [(await w.preview(a)).token, (await w.preview(b)).token]
      const r = await w.race(n, () => w.apply(a, ta), () => w.apply(b, tb), /another window|Preview again/)
      assert.equal(r.filter(Boolean).length, 1)
      assert.deepEqual((await w.db.query('select starts_on::text as s from academic_year_quarters where number=1')).map(x => x.s), [r[0] ? '2027-08-04' : '2027-08-09'])
    }
  } finally { await w.close() }
})
