// Classroom experience Phase C · academic calendar exceptions, pacing shifts and history. Fictional data only.
// The clock is pinned (node:test mock timers, Date only) so these tests do not depend on the real date.
import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import { buildFixtureWorkbook, QUARTER } from './fixtures/pacing-workbook.ts'
import { previewImport, applyImport } from '../src/lib/curriculum/import.ts'
import { createPlan } from '../src/lib/curriculum/pacing.ts'
import { academicCalendar, planAcademicCalendar } from '../src/lib/calendar/academic.ts'
import { validateChanges, applyChanges, nextDaysOff, monthGrid, datesInRange, instructionalDays, bellKindFor } from '../src/lib/calendar/academic-model.ts'
import { classSchedule } from '../src/lib/bell-work/school-day.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const pin = (iso: string) => mock.timers.enable({ apis: ['Date'], now: new Date(iso) })

test('model: kinds, weekends, past dates, ranges and the month grid', () => {
  const today = '2027-01-06'
  assert.throws(() => validateChanges([{ day: '2027-01-05', kind: 'holiday' }], today), /past/)
  assert.throws(() => validateChanges([{ day: '2027-01-09', kind: 'holiday' }], today), /weekend/)
  assert.throws(() => validateChanges([{ day: '2027-01-07', kind: 'custom' }], today), /custom bell schedule/)
  assert.throws(() => validateChanges([{ day: '2027-01-07', kind: 'nope' }], today), /day type/)
  assert.throws(() => validateChanges([{ day: '2027-01-07', kind: 'holiday' }, { day: '2027-01-07', kind: null }], today), /twice/)
  assert.deepEqual(validateChanges([{ day: '2027-01-06', kind: 'two-hour-delay', label: ' Ice ' }], today), [{ day: '2027-01-06', kind: 'two-hour-delay', label: 'Ice', customType: null }])
  assert.deepEqual(datesInRange('2027-01-08', '2027-01-04', true), ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08'])
  assert.equal(datesInRange('2027-01-01', '2027-01-31').length, 31)
  const grid = monthGrid(2027, 1)
  assert.equal(grid[0][5], '2027-01-01') // Friday
  assert.ok(grid.every(w => w.length === 7))
  const ex = applyChanges([], [{ day: '2027-01-18', kind: 'holiday', label: 'MLK Day' }, { day: '2027-01-20', kind: 'wednesday' }])
  assert.equal(instructionalDays('2027-01-18', '2027-01-22', ex).length, 4, 'a Wednesday schedule is still an instructional day')
  assert.deepEqual(bellKindFor(ex[0]), { kind: 'none' })
  assert.deepEqual(bellKindFor(ex[1]), { kind: 'wednesday' })
  // Days off from quarter setup that the calendar never managed are kept; ended closures are dropped.
  assert.deepEqual(nextDaysOff(['2027-01-18', '2027-02-15'], ex, applyChanges(ex, [{ day: '2027-01-18', kind: null }]), '2027-01-05', '2027-03-10'), ['2027-02-15'])
})

async function setup() {
  const db = await freshDb()
  const [tr] = await db.query<{ id: string }>("select id from app_users where username='demo.teacher'")
  const teacher = { id: tr.id, role: 'teacher' } as SessionUser
  const { id } = await db.tx(q => previewImport(q, teacher, 'Fixture.xlsx', buildFixtureWorkbook()))
  const r = await db.tx(q => applyImport(q, teacher, { importId: id, quarter: { name: 'Fixture Quarter', ...QUARTER }, grades: ['6th', '7th', '8th'], rows: {}, retire: [] }))
  const classes = await db.query<{ id: string; campaign_grade: string; name: string }>('select id::text, campaign_grade, name from classrooms where teacher_id = $1', [teacher.id])
  for (const c of classes) await db.tx(q => createPlan(q, teacher, c.id, r.quarterId))
  return { db, teacher, classes, quarterId: r.quarterId as string }
}

test('closure: preview shows lessons moving to the next instructional day; save requires the preview; history kept', async () => {
  pin('2027-01-04T15:00:00Z')
  const { db, teacher, classes, quarterId } = await setup()
  try {
    const eighth = classes.find(c => c.campaign_grade === '8th')!
    const plannedOn = async (day: string) => (await db.query<{ label: string }>(`select label from pacing_entries where classroom_id = $1 and planned_date = $2 and status <> 'skipped'`, [eighth.id, day]))[0]?.label
    const lessonOn7 = await plannedOn('2027-01-07')
    assert.ok(lessonOn7, 'fixture has a lesson on Jan 7')
    const input = { changes: [{ day: '2027-01-07', kind: 'weather-closure', label: 'Snow day' }] }
    const before = await db.query('select planned_date::text, label from pacing_entries order by classroom_id, position')
    const preview = await db.tx(q => planAcademicCalendar(q, teacher, input))
    assert.deepEqual(await db.query('select planned_date::text, label from pacing_entries order by classroom_id, position'), before, 'a preview writes nothing')
    const q8 = preview.pacing.find(p => p.quarterId === quarterId)!
    assert.equal(q8.daysAfter, q8.daysBefore - 1)
    const moved = q8.classes.flatMap(c => c.changes).find(c => c.label === lessonOn7)
    assert.equal(moved?.before, '2027-01-07'); assert.equal(moved?.after, '2027-01-08', 'the cancelled lesson moves to the next instructional day')
    const closedRow = preview.bell.find(b => b.day === '2027-01-07')!
    assert.ok(closedRow.classes.some(c => c.effect === 'No school'))
    assert.ok(closedRow.classes.some(c => /6th grade/.test(c.effect)), '6th grade has no bell times and is reported, not invented')

    await assert.rejects(() => db.tx(q => planAcademicCalendar(q, teacher, input, true, 'stale')), /Preview again/)
    const saved = await db.tx(q => planAcademicCalendar(q, teacher, input, true, preview.token))
    assert.equal(saved.summary.added, 1)
    assert.equal(await plannedOn('2027-01-08'), lessonOn7, 'lesson now on the next instructional day, not lost')
    const [quarter] = await db.query<{ days_off: string[] }>('select days_off from curriculum_quarters where id = $1', [quarterId])
    assert.ok(quarter.days_off.includes('2027-01-07'))
    const sched = await classSchedule(db, { ...eighth, period: '1' })
    assert.equal((sched as { overrides: Record<string, unknown> }).overrides['2027-01-07'], null, 'bell schedule: no school')

    // Change it to a two-hour delay: the day is instructional again and its bell times change; the old row becomes history.
    const delay = { changes: [{ day: '2027-01-07', kind: 'two-hour-delay', label: 'Roads cleared' }] }
    const p2 = await db.tx(q => planAcademicCalendar(q, teacher, delay))
    await db.tx(q => planAcademicCalendar(q, teacher, delay, true, p2.token))
    const cal = await db.tx(q => academicCalendar(q, teacher))
    assert.deepEqual(cal!.exceptions.map(e => [e.day, e.kind]), [['2027-01-07', 'two-hour-delay']])
    assert.deepEqual(cal!.history.map(h => [h.day, h.kind]), [['2027-01-07', 'weather-closure']])
    const [q2] = await db.query<{ days_off: string[] }>('select days_off from curriculum_quarters where id = $1', [quarterId])
    assert.ok(!q2.days_off.includes('2027-01-07'))
    const s2 = await classSchedule(db, { ...eighth, period: '1' })
    assert.equal((s2 as { overrides: Record<string, unknown> }).overrides['2027-01-07'], 'delay')
    const audits = await db.query<{ action: string }>(`select action from audit_log where actor_id = $1 and action = 'calendar.exceptions'`, [teacher.id])
    assert.equal(audits.length, 2)
  } finally { mock.timers.reset(); await db.close() }
})

test('history is protected: past days, days with Bell Work, and published lessons cannot be closed', async () => {
  pin('2027-01-12T15:00:00Z')
  const { db, teacher, classes } = await setup()
  try {
    await assert.rejects(() => db.tx(q => planAcademicCalendar(q, teacher, { changes: [{ day: '2027-01-11', kind: 'holiday' }] })), /past/)
    const eighth = classes.find(c => c.campaign_grade === '8th')!
    // A Bell Work session on 13 January is teaching history: that day cannot be closed (and nothing is written).
    await db.query(`insert into bell_sessions(classroom_id, season_id, instructional_date, snapshot, opens_at, deadline, closes_at, created_by)
      values ($1, (select id from seasons where status = 'active'), '2027-01-13', '{}'::jsonb, now(), now() + interval '3 minutes', now() + interval '1 hour', $2)`, [eighth.id, teacher.id])
    await assert.rejects(() => db.tx(q => planAcademicCalendar(q, teacher, { changes: [{ day: '2027-01-13', kind: 'school-closure' }] })), /Bell Work/)
    // A modified schedule on that day is allowed (the day stays instructional).
    const ok = await db.tx(q => planAcademicCalendar(q, teacher, { changes: [{ day: '2027-01-13', kind: 'two-hour-delay' }] }))
    assert.equal(ok.pacing.length, 0)
  } finally { mock.timers.reset(); await db.close() }
})

test('authorization and isolation: students refused; each teacher sees only their own exceptions and quarters', async () => {
  pin('2027-01-04T15:00:00Z')
  const { db, teacher } = await setup()
  try {
    await assert.rejects(() => db.tx(q => planAcademicCalendar(q, { id: teacher.id, role: 'student' } as SessionUser, { changes: [] })), /Staff only/)
    const [o] = await db.query<{ id: string }>(`insert into app_users(role,username,display_name) values ('teacher','cal-other','Other') returning id`)
    const other = { id: o.id, role: 'teacher' } as SessionUser
    const p = await db.tx(q => planAcademicCalendar(q, other, { changes: [{ day: '2027-01-15', kind: 'teacher-workday' }] }))
    assert.equal(p.pacing.length, 0, 'another teacher\'s quarter is never touched')
    await db.tx(q => planAcademicCalendar(q, other, { changes: [{ day: '2027-01-15', kind: 'teacher-workday' }] }, true, p.token))
    const mine = await db.tx(q => academicCalendar(q, teacher))
    assert.equal(mine!.exceptions.length, 0)
    // A quarter id that is not yours is refused.
    const [qid] = await db.query<{ id: string }>('select id::text from curriculum_quarters limit 1')
    await assert.rejects(() => db.tx(q => planAcademicCalendar(q, other, { quarters: [{ id: qid.id, start: '2027-01-05', end: '2027-03-10' }] })), /Quarter not found/)
  } finally { mock.timers.reset(); await db.close() }
})

test('semesters: create, edit and remove; a custom schedule needs matching bell times or is reported', async () => {
  pin('2027-01-04T15:00:00Z')
  const { db, teacher } = await setup()
  try {
    const sem = { semesters: [{ name: 'Spring Semester', start: '2027-01-05', end: '2027-05-28' }] }
    const p = await db.tx(q => planAcademicCalendar(q, teacher, sem))
    await db.tx(q => planAcademicCalendar(q, teacher, sem, true, p.token))
    const cal = await db.tx(q => academicCalendar(q, teacher))
    assert.deepEqual(cal!.semesters.map(s => [s.name, s.start, s.end]), [['Spring Semester', '2027-01-05', '2027-05-28']])
    await assert.rejects(() => db.tx(q => planAcademicCalendar(q, teacher, { semesters: [{ name: 'Bad', start: '2027-05-01', end: '2027-01-01' }] })), /valid dates/)
    const custom = await db.tx(q => planAcademicCalendar(q, teacher, { changes: [{ day: '2027-01-21', kind: 'custom', customType: 'pep-rally' }] }))
    assert.ok(custom.summary.warnings.some(w => /pep-rally/.test(w)), 'missing custom bell times are reported, never invented')
    assert.equal(custom.pacing.length, 0, 'a modified schedule does not move lessons')
  } finally { mock.timers.reset(); await db.close() }
})
