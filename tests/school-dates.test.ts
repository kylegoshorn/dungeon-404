// Date regression coverage for the January 2027 launch. Every date is explicit and the clock is pinned
// (node:test mock timers, Date only) where code reads "now". Nothing here depends on the real date.
//   2026-12-22 Tue (teacher acceptance testing) · 2027-01-04 Mon (teacher workday) · 2027-01-05 Tue (first day)
//   2027-01-06 Wed (Wednesday schedule) · 2027-03-14 Sun (DST starts) · 2026-11-01 Sun (DST ends)
import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import { buildFixtureWorkbook, QUARTER } from './fixtures/pacing-workbook.ts'
import { schoolDate } from '../src/lib/season/calendar.ts'
import { defaultSchedule, schoolInstant, sessionWindow } from '../src/lib/bell-work/schedule.ts'
import { withDayKind, dayKindOf, bellPreview } from '../src/lib/bell-work/school-day-model.ts'
import { instructionalDates } from '../src/lib/curriculum/workbook.ts'
import { weekFor } from '../src/lib/curriculum/pacing.ts'
import { standing, type Entry } from '../src/lib/curriculum/pacing-model.ts'
import { applyChanges, dayStatus, instructionalDays, validateChanges, bellKindFor } from '../src/lib/calendar/academic-model.ts'
import { defaultDay, rememberedKey, rememberValue, type DayItem } from '../src/lib/curriculum/lesson-edit-model.ts'
import { previewImport, applyImport } from '../src/lib/curriculum/import.ts'
import { createPlan, loadPlan } from '../src/lib/curriculum/pacing.ts'
import { planAcademicCalendar, academicCalendar } from '../src/lib/calendar/academic.ts'
import { cookbookView } from '../src/lib/cookbook/server.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const pin = (iso: string) => mock.timers.enable({ apis: ['Date'], now: new Date(iso) })
const iso = (d: Date) => d.toISOString()
const p1 = defaultSchedule('8th', '1')! // standard 09:15, Wednesday 09:55, two-hour delay 10:40 (school clock)

test('school date: midnight boundaries in Indianapolis, including both DST changes', () => {
  assert.equal(schoolDate(new Date('2026-12-22T15:00:00Z')), '2026-12-22')
  assert.equal(schoolDate(new Date('2027-01-05T04:59:59Z')), '2027-01-04', '11:59 pm EST on the teacher workday')
  assert.equal(schoolDate(new Date('2027-01-05T05:00:00Z')), '2027-01-05', 'midnight EST: first instructional day')
  assert.equal(schoolDate(new Date('2027-03-14T04:59:00Z')), '2027-03-13', 'before spring forward (EST)')
  assert.equal(schoolDate(new Date('2027-03-15T03:59:00Z')), '2027-03-14', 'after spring forward the day ends at 04:00Z (EDT)')
  assert.equal(schoolDate(new Date('2027-03-15T04:00:00Z')), '2027-03-15')
  assert.equal(schoolDate(new Date('2026-11-01T03:59:00Z')), '2026-10-31', 'before fall back (EDT)')
  assert.equal(schoolDate(new Date('2026-11-02T04:59:00Z')), '2026-11-01', 'after fall back the day ends at 05:00Z (EST)')
})

test('bell times: standard, Wednesday and two-hour delay stay at the same school-clock time across DST', () => {
  // Tuesday Jan 5 2027, standard 09:15 EST = 14:15Z; deadline three minutes later; opens 15 minutes before.
  const tue = sessionWindow(p1, '2027-01-05')
  assert.equal(tue.type, 'standard'); assert.equal(iso(tue.deadline), '2027-01-05T14:18:00.000Z'); assert.equal(iso(tue.opensAt), '2027-01-05T14:00:00.000Z')
  // Wednesday Jan 6: the Wednesday schedule (09:55) is automatic.
  const wed = sessionWindow(p1, '2027-01-06')
  assert.equal(wed.type, 'wednesday'); assert.equal(iso(wed.deadline), '2027-01-06T14:58:00.000Z')
  // Two-hour delay on a Thursday (10:40 EST).
  const delay = sessionWindow(withDayKind(p1, '2027-01-07', 'delay'), '2027-01-07')
  assert.equal(delay.type, 'delay'); assert.equal(iso(delay.deadline), '2027-01-07T15:43:00.000Z')
  assert.equal(dayKindOf(withDayKind(p1, '2027-01-07', 'delay'), '2027-01-07'), 'delay')
  // A Wednesday schedule on a Monday (school-declared).
  assert.equal(sessionWindow(withDayKind(p1, '2027-01-11', 'wednesday'), '2027-01-11').type, 'wednesday')
  // Spring forward: Friday Mar 12 (EST) vs Monday Mar 15 (EDT): same 09:15 bell, one hour apart in UTC.
  assert.equal(iso(sessionWindow(p1, '2027-03-12').deadline), '2027-03-12T14:18:00.000Z')
  assert.equal(iso(sessionWindow(p1, '2027-03-15').deadline), '2027-03-15T13:18:00.000Z')
  assert.equal(iso(sessionWindow(p1, '2027-03-17').deadline), '2027-03-17T13:58:00.000Z', 'Wednesday after DST')
  // Fall back: Friday Oct 30 2026 (EDT) vs Monday Nov 2 (EST).
  assert.equal(iso(sessionWindow(p1, '2026-10-30').deadline), '2026-10-30T13:18:00.000Z')
  assert.equal(iso(sessionWindow(p1, '2026-11-02').deadline), '2026-11-02T14:18:00.000Z')
  assert.equal(iso(schoolInstant('2027-03-14', '12:00')), '2027-03-14T16:00:00.000Z', 'noon on the DST Sunday is EDT')
})

test('bell sessions: weekends, holidays, closures and overrides', () => {
  assert.throws(() => sessionWindow(p1, '2027-01-09'), /No instruction/, 'Saturday')
  assert.throws(() => sessionWindow(p1, '2027-01-10'), /No instruction/, 'Sunday')
  assert.throws(() => sessionWindow(p1, '2027-01-18', ['2027-01-18']), /No instruction/, 'calendar holiday')
  assert.throws(() => sessionWindow(withDayKind(p1, '2027-01-07', 'none'), '2027-01-07'), /No instruction/, 'closure override')
  assert.equal(bellPreview(p1, '2026-12-22').ok, true, 'Dec 22 is a normal weekday for the schedule itself')
  assert.equal(bellPreview(p1, '2027-01-04', ['2027-01-04']).ok, false, 'teacher workday: no Bell Work')
  assert.equal(defaultSchedule('6th', '5'), null, '6th grade has no Bell Work schedule (Typing.com)')
})

test('instructional days: Jan 4 workday excluded, Jan 5 first day, weekends, exceptions and weeks', () => {
  const workday = applyChanges([], [{ day: '2027-01-04', kind: 'teacher-workday', label: 'Workday' }, { day: '2027-01-18', kind: 'holiday', label: 'MLK' }, { day: '2027-01-20', kind: 'wednesday', label: '' }, { day: '2027-01-21', kind: 'two-hour-delay', label: '' }])
  const days = instructionalDays('2027-01-04', '2027-01-29', workday)
  assert.equal(days[0], '2027-01-05', 'the first instructional day is Tuesday Jan 5')
  assert.ok(!days.includes('2027-01-04') && !days.includes('2027-01-09') && !days.includes('2027-01-10') && !days.includes('2027-01-18'))
  assert.ok(days.includes('2027-01-20') && days.includes('2027-01-21'), 'Wednesday schedules and delays still count')
  assert.equal(dayStatus('2027-01-04', new Map(workday.map(e => [e.day, e]))), 'closure')
  assert.equal(dayStatus('2027-01-21', new Map(workday.map(e => [e.day, e]))), 'modified')
  assert.deepEqual(bellKindFor(workday[3]), { kind: 'delay' })
  // The fixture quarter (Jan 5 – Mar 10, three days off).
  const q = instructionalDates(QUARTER.start, QUARTER.end, QUARTER.daysOff)
  assert.equal(q[0], '2027-01-05'); assert.equal(q.at(-1), '2027-03-10')
  assert.equal(weekFor(q, '2027-01-05'), 1); assert.equal(weekFor(q, '2027-01-11'), 1, 'Jan 5–11 is the first five instructional days')
  assert.equal(weekFor(q, '2027-01-12'), 2); assert.equal(weekFor(q, '2027-01-09'), null, 'weekend has no week')
  assert.equal(weekFor(q, '2027-01-18'), null, 'holiday has no week')
  // Past and weekend changes are refused relative to an explicit "today".
  assert.throws(() => validateChanges([{ day: '2027-01-04', kind: 'holiday' }], '2027-01-05'), /past/)
  assert.doesNotThrow(() => validateChanges([{ day: '2027-01-04', kind: 'teacher-workday' }], '2026-12-22'))
})

test('quarter transitions: standing before the first day, on it, at the end and between quarters', () => {
  const dates = instructionalDates(QUARTER.start, QUARTER.end, QUARTER.daysOff)
  const entries: Entry[] = dates.map((d, i) => ({ id: `e${i}`, itemId: `i${i}`, kind: 'lesson', origin: 'curriculum', label: `L${i + 1}`, position: i + 1, plannedDate: d, sameDay: false, status: 'planned', completedOn: null, publishedAt: null }))
  const dec22 = standing(entries, '2026-12-22')
  assert.equal(dec22.today.length, 0); assert.equal(dec22.next?.label, 'L1'); assert.equal(dec22.behind, 0)
  const jan4 = standing(entries, '2027-01-04')
  assert.equal(jan4.today.length, 0, 'teacher workday: no lesson today'); assert.equal(jan4.next?.plannedDate, '2027-01-05')
  const jan5 = standing(entries, '2027-01-05')
  assert.equal(jan5.today[0]?.label, 'L1'); assert.equal(jan5.previous, null)
  const end = standing(entries, '2027-03-10')
  assert.equal(end.today[0]?.label, `L${dates.length}`); assert.equal(end.next, null)
  const between = standing(entries, '2027-03-12')
  assert.equal(between.today.length, 0); assert.equal(between.next, null); assert.equal(between.behind, dates.length, 'nothing marked taught: all past entries are behind')
  // Lesson selector defaults: before the quarter → first upcoming day; remembered choices expire at midnight.
  const items: DayItem[] = dates.slice(0, 3).map((d, i) => ({ id: `${i}`, key: `k${i}`, sequence: i + 1, kind: 'lesson', dayNumber: i + 1, title: `L${i + 1}`, plannedDate: d }))
  assert.equal(defaultDay(items, '2026-12-22', null, []), 'k0')
  assert.equal(defaultDay(items, '2027-01-04', null, []), 'k0')
  assert.equal(defaultDay(items, '2027-01-06', null, []), 'k1')
  assert.equal(rememberedKey(rememberValue('k2', '2027-01-04'), '2027-01-05'), null)
})

async function setup() {
  const db = await freshDb()
  const [tr] = await db.query<{ id: string }>("select id from app_users where username='demo.teacher'")
  const teacher = { id: tr.id, role: 'teacher' } as SessionUser
  const { id } = await db.tx(q => previewImport(q, teacher, 'Fixture.xlsx', buildFixtureWorkbook()))
  const r = await db.tx(q => applyImport(q, teacher, { importId: id, quarter: { name: 'Fixture Quarter', ...QUARTER }, grades: ['6th', '7th', '8th'], rows: {}, retire: [] }))
  const classes = await db.query<{ id: string; campaign_grade: string }>('select id::text, campaign_grade from classrooms where teacher_id = $1', [teacher.id])
  for (const c of classes) await db.tx(q => createPlan(q, teacher, c.id, r.quarterId))
  await db.query("update seasons set starts_on='2027-01-04', ends_on='2027-03-12' where status='active'")
  return { db, teacher, classes }
}

for (const [label, now, today, first] of [
  ['December 22, 2026 (acceptance testing)', '2026-12-22T15:00:00Z', '2026-12-22', 'next'],
  ['January 4, 2027 (teacher workday)', '2027-01-04T14:00:00Z', '2027-01-04', 'next'],
  ['January 5, 2027 (first instructional day)', '2027-01-05T14:00:00Z', '2027-01-05', 'today'],
] as const) {
  test(`pinned clock · ${label}: pacing, calendar and Cookbook agree on "today"`, async () => {
    pin(now)
    const { db, teacher, classes } = await setup()
    try {
      const eighth = classes.find(c => c.campaign_grade === '8th')!
      const plan = await loadPlan(db, teacher, eighth.id)
      assert.equal(plan.today, today)
      if (first === 'today') assert.equal(plan.standing!.today[0]?.plannedDate, '2027-01-05')
      else { assert.equal(plan.standing!.today.length, 0); assert.equal(plan.standing!.next?.plannedDate, '2027-01-05') }
      const cal = (await academicCalendar(db, teacher))!
      assert.equal(cal.today, today)
      const cb = (await cookbookView(db, teacher, '8th'))!
      assert.equal(cb.today, today)
      assert.ok(cb.sequence.every(s => s.movable), 'nothing taught yet')
      // Marking Jan 4 as a teacher workday: allowed before it, refused once it has passed.
      const input = { changes: [{ day: '2027-01-04', kind: 'teacher-workday', label: 'Workday' }] }
      if (today < '2027-01-04' || today === '2027-01-04') {
        const p = await db.tx(q => planAcademicCalendar(q, teacher, input))
        assert.ok(p.token)
      } else await assert.rejects(db.tx(q => planAcademicCalendar(q, teacher, input)), /past/)
    } finally { await db.close(); mock.timers.reset() }
  })
}

test('pinned clock · a closure on the first day moves lesson 1 to Wednesday (Wednesday schedule) without touching history', async () => {
  pin('2027-01-04T14:00:00Z')
  const { db, teacher, classes } = await setup()
  try {
    const eighth = classes.find(c => c.campaign_grade === '8th')!
    const input = { changes: [{ day: '2027-01-05', kind: 'weather-closure', label: 'Ice' }] }
    const p = await db.tx(q => planAcademicCalendar(q, teacher, input))
    await db.tx(q => planAcademicCalendar(q, teacher, input, true, p.token))
    const [first] = await db.query<{ planned_date: string }>(`select planned_date::text from pacing_entries where classroom_id=$1 order by position limit 1`, [eighth.id])
    assert.equal(first.planned_date, '2027-01-06')
    assert.equal(sessionWindow(p1, '2027-01-06').type, 'wednesday', 'the moved lesson meets on the Wednesday schedule')
  } finally { await db.close(); mock.timers.reset() }
})
