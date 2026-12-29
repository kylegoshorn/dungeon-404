// Academic Calendar redesign, Stage A: Off, Two-hour delay, Normal and Automatic for all grades, one grade or one class; date
// ranges; the exact effect on lesson dates and bell times; history; authorization. Fictional data, fixed school clock.
import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import { buildFixtureWorkbook, QUARTER } from './fixtures/pacing-workbook.ts'
import type { SessionUser } from '../src/lib/auth.ts'
import type { Db, Queryable } from '../src/lib/db.ts'
import { previewImport, applyImport } from '../src/lib/curriculum/import.ts'
import { createPlan } from '../src/lib/curriculum/pacing.ts'
import { gradeItems, lockGradeDay } from '../src/lib/curriculum/grade-display.ts'
import { academicCalendar, planAcademicCalendar, type CalendarInput } from '../src/lib/calendar/academic.ts'
import { closedClasses } from '../src/lib/calendar/day-settings.ts'
import { applyChanges, classDay, exceptionFor, lessonClosures, type CalendarException, type ExceptionChange } from '../src/lib/calendar/academic-model.ts'
import { classSchedule, setSchoolDay } from '../src/lib/bell-work/school-day.ts'
import { bellPreview } from '../src/lib/bell-work/school-day-model.ts'

const pin = (at: string) => mock.timers.enable({ apis: ['Date'], now: Date.parse(at) })
type Cls = { id: string; campaign_grade: string; name: string; period: string }
async function setup(at = '2027-01-04T15:00:00Z') {
  pin(at)
  const db = await freshDb()
  const [tr] = await db.query("select teacher_id as id from classrooms where campaign_grade='8th' and period='1'")
  const teacher = { id: tr.id, role: 'teacher' } as SessionUser
  await db.query("update seasons set starts_on='2026-12-01', ends_on='2027-06-30' where status='active'")
  await db.query("insert into classrooms(name,grade,period,campaign_grade,teacher_id) select '8th Grade · Extra', '8th', '2', '8th', $1 where not exists (select 1 from classrooms where campaign_grade='8th' and period='2')", [teacher.id])
  await db.query("insert into classrooms(name,grade,period,campaign_grade,teacher_id) values ('6th Grade · Extra','6th','6','6th',$1)", [teacher.id])
  const { id } = await db.tx(q => previewImport(q, teacher, 'Fixture.xlsx', buildFixtureWorkbook()))
  const r = await db.tx(q => applyImport(q, teacher, { importId: id, quarter: { name: 'Fixture Quarter', ...QUARTER }, grades: ['6th', '7th', '8th'], rows: {}, retire: [] }))
  const classes = await db.query<Cls>('select id::text, campaign_grade, name, period::text from classrooms where teacher_id=$1 and active order by campaign_grade, period', [teacher.id])
  for (const c of classes) await db.tx(q => createPlan(q, teacher, c.id, r.quarterId))
  const of = (g: string) => classes.filter(c => c.campaign_grade === g)
  const save = async (input: CalendarInput) => { const p = await db.tx(q => planAcademicCalendar(q, teacher, input)); return db.tx(q => planAcademicCalendar(q, teacher, input, true, p.token)) }
  const set = (day: string, kind: string | null, scope: object = {}, label = '') => save({ changes: [{ day, kind, label, ...scope }] })
  const lessons = async (c: Cls) => (await db.query<{ d: string | null; label: string; id: string }>("select id::text, planned_date::text as d, label from pacing_entries where classroom_id=$1 and status <> 'skipped' order by position", [c.id]))
  const on = async (c: Cls, day: string) => (await lessons(c)).filter(l => l.d === day).map(l => l.label)
  const override = async (c: Cls, day: string) => { const s = await classSchedule(db, c); return s && Object.hasOwn(s.overrides, day) ? s.overrides[day] : undefined }
  const state = async (c: Cls, day: string) => { const cal = (await db.tx(q => academicCalendar(q, teacher)))!; return classDay(cal.classDays.find(x => x.id === c.id)!, day, cal.exceptions).state }
  const quarterOff = async () => (await db.query<{ o: string[] }>('select days_off as o from curriculum_quarters where id=$1', [r.quarterId]))[0].o
  return { db, teacher, classes, of, save, set, lessons, on, override, state, quarterOff, quarterId: r.quarterId as string }
}
const done = async (db: Db) => { mock.timers.reset(); await db.close() }
const audited = (db: Queryable) => db.query("select metadata from audit_log where action='calendar.exceptions' order by created_at")

test('rules: a narrower setting wins; a wider one replaces every narrower one of the day', () => {
  const gradeOf = (id: string) => ({ a: '7th', b: '8th' })[id]
  const e = (kind: string, scope: object = {}) => ({ day: '2027-01-07', kind, label: '', customType: null, ...scope }) as CalendarException
  const c = (kind: string | null, scope: object = {}) => ({ day: '2027-01-07', kind, ...scope }) as ExceptionChange
  const list = [e('school-closure'), e('normal', { grade: '7th' }), e('two-hour-delay', { classroomId: 'a' })]
  assert.equal(exceptionFor(list, '2027-01-07', '7th', 'a')!.kind, 'two-hour-delay')
  assert.equal(exceptionFor(list, '2027-01-07', '7th', 'x')!.kind, 'normal')
  assert.equal(exceptionFor(list, '2027-01-07', '8th', 'b')!.kind, 'school-closure')
  assert.deepEqual(applyChanges(list, [c('two-hour-delay')], gradeOf).map(x => x.kind), ['two-hour-delay'], 'all grades means all grades')
  assert.deepEqual(applyChanges(list, [c(null, { grade: '7th' })], gradeOf).map(x => x.kind), ['school-closure'], 'automatic for a grade also clears its classes')
  assert.equal(applyChanges(list, [c(null, { classroomId: 'a' })], gradeOf).length, 2)
  // Lesson dates: everyone off belongs to the quarter, some grades off to those grades, one class off to nobody.
  assert.deepEqual([...lessonClosures([e('holiday')]).quarter], ['2027-01-07'])
  const some = lessonClosures([e('holiday'), e('normal', { grade: '6th' })])
  assert.deepEqual([some.quarter.size, some.byGrade['6th'].size, some.byGrade['7th'].size, some.byGrade['8th'].size], [0, 0, 1, 1])
  assert.deepEqual(Object.values(lessonClosures([e('holiday', { classroomId: 'a' })]).byGrade).map(s => s.size), [0, 0, 0])
})

test('all grades: Off moves every lesson one school day, Normal beats the Wednesday late start, Automatic restores both', async () => {
  const w = await setup()
  try {
    const before = Object.fromEntries(await Promise.all(w.classes.map(async c => [c.id, await w.lessons(c)])))
    await w.set('2027-01-07', 'non-instructional', {}, 'ILEARN')
    for (const c of w.classes) {
      assert.deepEqual(await w.on(c, '2027-01-07'), [], c.name)
      assert.deepEqual((await w.on(c, '2027-01-08')), before[c.id].filter((l: { d: string }) => l.d === '2027-01-07').map((l: { label: string }) => l.label), c.name)
      assert.equal(await w.state(c, '2027-01-07'), 'off')
    }
    assert.ok((await w.quarterOff()).includes('2027-01-07'))
    // 13 January is a Wednesday.
    const eighth = w.of('8th')[0], late = bellPreview(await classSchedule(w.db, eighth), '2027-01-13')
    await w.set('2027-01-13', 'normal')
    const normal = bellPreview(await classSchedule(w.db, eighth), '2027-01-13'), tuesday = bellPreview(await classSchedule(w.db, eighth), '2027-01-12')
    assert.ok(late.ok && normal.ok && tuesday.ok)
    assert.notEqual(normal.bell.slice(11), late.bell.slice(11)); assert.equal(normal.bell.slice(11), tuesday.bell.slice(11), 'standard times on a Wednesday')
    assert.deepEqual([await w.state(eighth, '2027-01-13'), await w.state(eighth, '2027-01-20'), await w.state(w.of('6th')[0], '2027-01-13')], ['normal', 'late-start', 'normal'])
    await w.save({ changes: [{ day: '2027-01-07', kind: null }, { day: '2027-01-13', kind: null }] })
    for (const c of w.classes) assert.deepEqual(await w.lessons(c), before[c.id], c.name + ' is back to its first dates')
    assert.equal(await w.override(eighth, '2027-01-07'), undefined); assert.equal(await w.override(eighth, '2027-01-13'), undefined)
    assert.deepEqual(await w.quarterOff(), QUARTER.daysOff)
    const cal = (await w.db.tx(q => academicCalendar(q, w.teacher)))!
    assert.equal(cal.exceptions.length, 0); assert.deepEqual(cal.history.map(h => h.kind).sort(), ['non-instructional', 'normal'], 'removed settings stay as history')
  } finally { await done(w.db) }
})

test('one grade: only its lessons and bell times change; the other grades keep theirs; its classes stay aligned', async () => {
  const w = await setup()
  try {
    const [six, six2] = w.of('6th'), seven = w.of('7th'), eight = w.of('8th'), was = await Promise.all([...seven, ...eight].map(w.lessons)), six0 = await w.lessons(six)
    await w.set('2027-01-07', 'non-instructional', { grade: '6th' }, 'Field trip')
    assert.deepEqual(await Promise.all([...seven, ...eight].map(w.lessons)), was)
    assert.deepEqual(await w.on(six, '2027-01-07'), []); assert.deepEqual((await w.lessons(six)).map(l => l.d), (await w.lessons(six2)).map(l => l.d))
    assert.ok(!(await w.quarterOff()).includes('2027-01-07'), 'the shared quarter still has school that day')
    assert.deepEqual([await w.state(six, '2027-01-07'), await w.state(eight[0], '2027-01-07')], ['off', 'automatic'])
    assert.deepEqual([...await closedClasses(w.db, w.classes.map(c => ({ ...c, teacher_id: w.teacher.id })), '2027-01-07')].sort(), [six.id, six2.id].sort())
    // 8th grade: a delay for the grade, with one class back to normal.
    await w.set('2027-01-14', 'two-hour-delay', { grade: '8th' }); await w.set('2027-01-14', 'normal', { classroomId: eight[0].id })
    assert.deepEqual([await w.override(eight[0], '2027-01-14'), await w.override(eight[1], '2027-01-14'), await w.override(seven[0], '2027-01-14')], ['standard', 'delay', undefined])
    // Everyone off, then only 6th grade meets: the closure moves from the quarter to the other grades' plans.
    await w.set('2027-01-21', 'holiday'); await w.set('2027-01-21', 'normal', { grade: '6th' })
    assert.deepEqual([(await w.on(six, '2027-01-21')).length, (await w.on(seven[0], '2027-01-21')).length, (await w.on(eight[0], '2027-01-21')).length], [1, 0, 0])
    assert.deepEqual([await w.state(six, '2027-01-21'), await w.state(eight[1], '2027-01-21')], ['normal', 'off'])
    await w.save({ changes: [{ day: '2027-01-07', kind: null, grade: '6th' }, { day: '2027-01-21', kind: null }] })
    assert.deepEqual(await w.lessons(six), six0, 'Automatic for all grades also removes the grade setting')
    assert.deepEqual(await Promise.all([...seven, ...eight].map(w.lessons)), was)
  } finally { await done(w.db) }
})

test('one class: its Bell Work is off, the shared lesson dates stay, and the preview says which lesson it still needs', async () => {
  const w = await setup()
  try {
    const [a, b] = w.of('8th'), before = await w.lessons(a), [lesson] = await w.on(a, '2027-01-07')
    const p = await w.db.tx(q => planAcademicCalendar(q, w.teacher, { changes: [{ day: '2027-01-07', kind: 'non-instructional', classroomId: b.id }] }))
    assert.deepEqual(p.needs, [{ name: b.name, day: '2027-01-07', label: lesson }]); assert.equal(p.pacing.length, 0)
    assert.deepEqual(p.bell[0].classes.map(c => c.name), [b.name], 'no other class is in the preview')
    await w.set('2027-01-07', 'non-instructional', { classroomId: b.id })
    assert.deepEqual([await w.lessons(a), await w.lessons(b)].map(l => l.map(x => x.d)), [before, before].map(l => l.map(x => x.d)))
    assert.deepEqual([await w.override(a, '2027-01-07'), await w.override(b, '2027-01-07')], [undefined, null])
  } finally { await done(w.db) }
})

test('Morning Setup prepares the classes that meet and leaves out the one that is off; a grade that is off is refused', async () => {
  const w = await setup('2027-01-07T11:30:00Z') // 6:30 in Indianapolis
  try {
    const lock = async (grade: string) => { const [i] = await gradeItems(w.db, w.teacher.id, grade); return w.db.tx(q => lockGradeDay(q, w.teacher, { grade, date: '2027-01-07', itemId: i.id, version: i.version, custom: null })) }
    const [a, b] = w.of('8th')
    await w.set('2027-01-07', 'non-instructional', { classroomId: b.id })
    const r = await lock('8th')
    assert.equal(r.filter(x => x.sessionId).length, 1); assert.equal(r.filter(x => x.off).length, 1)
    assert.deepEqual((await w.db.query("select classroom_id::text as id from bell_sessions where instructional_date='2027-01-07'")).map(x => x.id), [a.id])
    assert.deepEqual(await w.db.query("select 1 from classroom_lessons where classroom_id=$1 and published_source->'body'->>'dailyLockDate'='2027-01-07'", [b.id]), [])
    await w.set('2027-01-07', 'non-instructional', { grade: '6th' })
    await assert.rejects(lock('6th'), /No instruction scheduled today for 6th grade/)
    // 7th grade is not affected. A day whose Bell Work opened cannot be closed any more (day-closure.test.ts has the unopened case).
    assert.ok((await lock('7th')).every(x => !x.off))
    await w.db.query("update bell_sessions set opens_at = clock_timestamp() - interval '1 minute' where instructional_date = '2027-01-07'")
    await assert.rejects(w.set('2027-01-07', 'non-instructional'), /on 2027-01-07 already opened.*teaching history and cannot be closed.*excuse its Bell Work/)
  } finally { await done(w.db) }
})

test('ranges: a break is one save, weekends are refused, a mixed range removes and adds, and past days never change', async () => {
  const w = await setup()
  try {
    const c = w.of('7th')[0], days = ['2027-02-08', '2027-02-09', '2027-02-10', '2027-02-11', '2027-02-12'], count = (await w.lessons(c)).length
    const saved = await w.save({ changes: days.map(day => ({ day, kind: 'break', label: 'Fictional break' })) })
    assert.equal(saved.summary.added, 5); assert.equal((await w.lessons(c)).length, count, 'no lesson is lost')
    assert.equal((await w.lessons(c)).filter(l => l.d && days.includes(l.d)).length, 0)
    const dates = (await w.lessons(c)).map(l => l.d).filter(Boolean) as string[]
    assert.deepEqual(dates, [...dates].sort(), 'the order of the lessons is kept')
    await w.save({ changes: [{ day: days[0], kind: null }, { day: days[1], kind: 'two-hour-delay', label: '' }] })
    assert.deepEqual([(await w.on(c, days[0])).length, (await w.on(c, days[1])).length, (await w.on(c, days[2])).length], [1, 1, 0])
    await assert.rejects(w.set('2027-01-09', 'normal'), /weekend/); await assert.rejects(w.set('2026-12-31', null), /past/)
    await assert.rejects(w.save({ changes: [{ day: '2027-01-20', kind: 'normal' }, { day: '2027-01-20', kind: null }] }), /twice/)
  } finally { await done(w.db) }
})

test('Automatic also clears what other pages set: a Bell Work page override and an imported day off', async () => {
  const w = await setup()
  try {
    const eight = w.of('8th'), six = w.of('6th')[0]
    await w.db.tx(q => setSchoolDay(q, w.teacher, eight.map(c => c.id), '2027-01-15', 'delay'))
    assert.equal(await w.state(eight[0], '2027-01-15'), 'delay')
    await w.set('2027-01-15', null)
    assert.equal(await w.override(eight[0], '2027-01-15'), undefined)
    // 18 January is a day off in the imported quarter, not a calendar setting.
    assert.equal(await w.state(six, '2027-01-18'), 'off'); assert.deepEqual(await w.on(six, '2027-01-18'), [])
    await w.set('2027-01-18', 'normal', { grade: '6th' })
    assert.equal((await w.on(six, '2027-01-18')).length, 1); assert.equal((await w.on(eight[0], '2027-01-18')).length, 0)
    assert.equal(await w.override(eight[0], '2027-01-18'), null, 'the other grades stay closed, now as a visible setting')
    await w.set('2027-01-18', null)
    assert.ok(!(await w.quarterOff()).includes('2027-01-18')); assert.equal((await w.on(eight[0], '2027-01-18')).length, 1)
    // Nothing to change: nothing is written.
    const p = await w.db.tx(q => planAcademicCalendar(q, w.teacher, { changes: [{ day: '2027-01-22', kind: null }] }))
    assert.deepEqual([p.bell.length, p.pacing.length, p.summary.removed], [0, 0, 0])
  } finally { await done(w.db) }
})

test('ownership: another teacher’s class or grade is refused, and the preview token protects a stale tab', async () => {
  const w = await setup()
  try {
    const [o] = await w.db.query("insert into app_users(role,username,display_name) values ('teacher','scope-other','Other') returning id"), other = { id: o.id, role: 'teacher' } as SessionUser
    const [oc] = await w.db.query("insert into classrooms(name,grade,period,campaign_grade,teacher_id) values ('Other 7th','7th','3','7th',$1) returning id::text", [o.id])
    await assert.rejects(w.set('2027-01-07', 'holiday', { classroomId: oc.id }), /your own classes/)
    await assert.rejects(w.db.tx(q => planAcademicCalendar(q, other, { changes: [{ day: '2027-01-07', kind: 'holiday', grade: '8th' }] })), /your own classes/)
    await assert.rejects(w.set('2027-01-07', 'holiday', { grade: '9th' }), /valid grade/); await assert.rejects(w.set('2027-01-07', 'holiday', { classroomId: 'x' }), /valid class/)
    await assert.rejects(w.set('2027-01-07', 'holiday', { grade: '7th', classroomId: w.of('7th')[0].id }), /not both/)
    await assert.rejects(w.db.tx(q => planAcademicCalendar(q, { id: w.teacher.id, role: 'student' } as SessionUser, { changes: [] })), /Staff only/)
    const input = { changes: [{ day: '2027-01-07', kind: 'normal' }] }, tab = await w.db.tx(q => planAcademicCalendar(q, w.teacher, input))
    await w.set('2027-01-07', 'holiday')
    await assert.rejects(w.db.tx(q => planAcademicCalendar(q, w.teacher, input, true, tab.token)), /Preview again/)
    assert.equal(await w.state(w.classes[0], '2027-01-07'), 'off'); assert.equal((await audited(w.db)).length, 1)
  } finally { await done(w.db) }
})

test('without migration 103 the page keeps the frozen release’s calendar; scoped and Normal days say what is missing', async () => {
  const w = await setup()
  try {
    await w.db.query('drop table academic_year_quarters, academic_school_years, academic_day_overrides')
    await w.set('2027-01-07', 'weather-closure'); assert.equal(await w.state(w.classes[0], '2027-01-07'), 'off')
    await assert.rejects(w.set('2027-01-08', 'normal'), /migration 103/); await assert.rejects(w.set('2027-01-08', 'holiday', { grade: '8th' }), /migration 103/)
    const cal = (await w.db.tx(q => academicCalendar(q, w.teacher)))!
    assert.deepEqual([cal.scopes, cal.schoolYears], [false, null])
  } finally { await done(w.db) }
})
