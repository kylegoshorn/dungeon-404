// A fictional teacher with two classes in each grade, a fictional quarter (January 5 to March 10, 2027) and a fixed clock.
import { mock } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from '../helpers.ts'
import { openDb, type Db } from '../../src/lib/db.ts'
import { buildFixtureWorkbook, QUARTER } from './pacing-workbook.ts'
import type { SessionUser } from '../../src/lib/auth.ts'
import { previewImport, applyImport } from '../../src/lib/curriculum/import.ts'
import { createPlan } from '../../src/lib/curriculum/pacing.ts'
import { gradeItems, lockGradeDay, plannedToday } from '../../src/lib/curriculum/grade-display.ts'
import { planAcademicCalendar, type CalendarInput } from '../../src/lib/calendar/academic.ts'
import { changePacing, pacingCalendar, undoPacing, type PacingChange } from '../../src/lib/curriculum/pacing-calendar.ts'

export type Change = PacingChange extends infer T ? T extends unknown ? Omit<T, 'grade' | 'quarterId'> : never : never
/** Bell Work opens by the database's clock. This gives a test database a clock that can be set, so a test means the same on any day. */
export async function testClock(db: Db & { url?: string }, at: string): Promise<{ db: Db; set: (t: string) => Promise<unknown> }> {
  await db.exec(`create table test_clock(shift interval not null); insert into test_clock values ('0');
    create function public.clock_timestamp() returns timestamptz language sql volatile as $f$ select pg_catalog.clock_timestamp() + (select shift from public.test_clock) $f$;
    create function public.now() returns timestamptz language sql stable as $f$ select pg_catalog.now() + (select shift from public.test_clock) $f$;`)
  let own: Db = db
  if (db.url) { await db.exec(`alter database ${new URL(db.url).pathname.slice(1)} set search_path = public, pg_catalog`); await db.close(); own = Object.assign(await openDb({ url: db.url }), { url: db.url }) } else await db.exec('set search_path = public, pg_catalog')
  const set = (t: string) => own.query('update test_clock set shift = $1::timestamptz - pg_catalog.clock_timestamp()', [t])
  await set(at); return { db: own, set }
}
export async function pacingWorld(at = '2027-01-07T11:30:00Z', opts: { clock?: boolean } = {}) {
  try { mock.timers.enable({ apis: ['Date'], now: Date.parse(at) }) } catch { mock.timers.setTime(Date.parse(at)) } // several worlds may share the clock
  const made = await freshDb(), { db, set } = opts.clock ? await testClock(made, at) : { db: made, set: async () => null }
  const [tr] = await db.query("select teacher_id as id from classrooms where campaign_grade='8th' and period='1'"), teacher = { id: tr.id, role: 'teacher' } as SessionUser
  await db.query("update seasons set starts_on='2026-12-01', ends_on='2027-06-30' where status='active'")
  for (const [g, p] of [['6th', '5'], ['7th', '4'], ['8th', '2']]) await db.query("insert into classrooms(name,grade,period,campaign_grade,teacher_id) select $1,$2,$3,$2,$4 where (select count(*) from classrooms where campaign_grade=$2 and teacher_id=$4 and active)<2", [`${g} Grade · Extra`, g, p, teacher.id])
  const { id } = await db.tx(q => previewImport(q, teacher, 'Fixture.xlsx', buildFixtureWorkbook()))
  const r = await db.tx(q => applyImport(q, teacher, { importId: id, quarter: { name: 'Fixture Quarter', ...QUARTER }, grades: ['6th', '7th', '8th'], rows: {}, retire: [] })), quarterId = String(r.quarterId)
  const classes = await db.query<{ id: string; name: string; campaign_grade: string; period: string }>('select id::text, name, campaign_grade, period::text from classrooms where teacher_id=$1 and active order by id', [teacher.id])
  for (const c of classes) await db.tx(q => createPlan(q, teacher, c.id, quarterId))
  const eight = classes.filter(c => c.campaign_grade === '8th'), today = at.slice(0, 10)
  const view = async (grade = '8th') => { const v = await pacingCalendar(db, teacher, { grade, quarterId }); assert.ok(v.board, 'a plan'); return v.board }
  const full = (c: Change, grade = '8th') => ({ grade, quarterId, ...c }) as PacingChange
  const preview = (c: Change, grade?: string) => db.tx(q => changePacing(q, teacher, full(c, grade)))
  const apply = (c: Change, token: string, grade?: string) => db.tx(q => changePacing(q, teacher, full(c, grade), true, token))
  const change = async (c: Change, grade?: string) => apply(c, (await preview(c, grade)).token, grade)
  const undo = (x: string) => db.tx(q => undoPacing(q, teacher, x))
  /** The lesson on a day, by the grade's shared row. */
  const on = async (d: string, grade?: string) => (await view(grade)).rows.find(x => x.date === d && x.status !== 'skipped')
  const cal = async (day: string, kind: string | null, scope: object = {}) => { const input = { changes: [{ day, kind, ...scope }] } as CalendarInput, p = await db.tx(q => planAcademicCalendar(q, teacher, input)); return db.tx(q => planAcademicCalendar(q, teacher, input, true, p.token)) }
  const items = async (grade = '8th') => gradeItems(db, teacher.id, grade)
  const planned = (grade = '8th', day = today) => plannedToday(db, classes.filter(c => c.campaign_grade === grade).map(c => c.id).sort(), day)
  const lock = async (day = today, plan?: string) => { const [e] = await db.query<{ i: string; v: number }>("select e.item_id::text as i, i.version as v from pacing_entries e join curriculum_items i on i.id=e.item_id where e.classroom_id=$1 and e.planned_date=$2 and e.status<>'skipped'", [eight[0].id, day])
    return db.tx(q => lockGradeDay(q, teacher, { grade: '8th', date: day, itemId: e.i, version: Number(e.v), custom: null, ...(plan === undefined ? {} : { plan }) })) }
  const raw = (c: { id: string }) => db.query<{ id: string; item: string | null; d: string | null; status: string; position: number; origin: string }>('select id::text, item_id::text as item, planned_date::text as d, status, position, origin from pacing_entries where classroom_id=$1 order by position', [c.id])
  return { db, teacher, classes, eight, quarterId, today, view, full, preview, apply, change, undo, on, cal, items, planned, lock, raw, now: (t: string) => { mock.timers.setTime(Date.parse(t)); return set(t) }, close: async () => { mock.timers.reset(); await db.close() } }
}
export type World = Awaited<ReturnType<typeof pacingWorld>>
