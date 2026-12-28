// School years with four quarters (Stage A): dates may be missing, order and overlaps are checked, a connected curriculum
// quarter has one set of dates, and saving never starts a season, a quarter transition, a reset or a reward. Fictional data.
import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { freshDb } from './helpers.ts'
import { buildFixtureWorkbook, QUARTER } from './fixtures/pacing-workbook.ts'
import type { SessionUser } from '../src/lib/auth.ts'
import { previewImport, applyImport } from '../src/lib/curriculum/import.ts'
import { createPlan } from '../src/lib/curriculum/pacing.ts'
import { academicCalendar, planAcademicCalendar } from '../src/lib/calendar/academic.ts'
import { schoolYearName, schoolYearOf, validateSlots, type QuarterSlot } from '../src/lib/calendar/academic-model.ts'

const slots = (...d: [string | null, string | null][]): QuarterSlot[] => [0, 1, 2, 3].map(i => ({ number: i + 1, start: d[i]?.[0] ?? null, end: d[i]?.[1] ?? null, curriculumQuarterId: null }))
async function setup(at = '2027-01-04T15:00:00Z') {
  mock.timers.enable({ apis: ['Date'], now: Date.parse(at) })
  const db = await freshDb()
  const [tr] = await db.query("select id from app_users where username='demo.teacher'"), teacher = { id: tr.id, role: 'teacher' } as SessionUser
  const { id } = await db.tx(q => previewImport(q, teacher, 'Fixture.xlsx', buildFixtureWorkbook()))
  const r = await db.tx(q => applyImport(q, teacher, { importId: id, quarter: { name: 'Fixture Quarter', ...QUARTER }, grades: ['6th', '7th', '8th'], rows: {}, retire: [] }))
  for (const c of await db.query('select id from classrooms where teacher_id=$1', [teacher.id])) await db.tx(q => createPlan(q, teacher, c.id, r.quarterId))
  const years = async (u = teacher) => (await db.tx(q => academicCalendar(q, u)))!.schoolYears!
  const now = async (y: number) => (await years()).find(x => x.startYear === y)?.slots ?? slots()
  const save = async (startYear: number, next: QuarterSlot[], expected?: QuarterSlot[]) => {
    const input = { schoolYear: { startYear, slots: next, expected: expected ?? await now(startYear) } }, p = await db.tx(q => planAcademicCalendar(q, teacher, input))
    return db.tx(q => planAcademicCalendar(q, teacher, input, true, p.token))
  }
  return { db, teacher, quarterId: r.quarterId as string, years, now, save }
}

test('rules: names, missing dates, real dates, order, overlaps and the school year itself', () => {
  assert.equal(schoolYearName(2026), '2026–2027 School Year')
  assert.deepEqual(['2026-06-30', '2026-07-01', '2027-01-05', '2027-06-30'].map(schoolYearOf), [2025, 2026, 2026, 2026])
  assert.ok(validateSlots(2026, slots())); assert.ok(validateSlots(2026, slots([null, null], [null, null], ['2027-01-05', null])), 'a start without an end')
  assert.throws(() => validateSlots(2026, slots(['2026-13-01', null])), /valid start date/)
  assert.throws(() => validateSlots(2026, slots(['2026-10-01', '2026-08-01'])), /end date must be after/)
  assert.throws(() => validateSlots(2026, slots(['2026-08-01', '2026-10-09'], ['2026-10-09', '2026-12-18'])), /without overlapping/)
  assert.throws(() => validateSlots(2026, slots(['2027-01-05', '2027-03-12'], [null, null], ['2026-10-12', '2026-12-18'])), /Quarter 3 starts on 2026-10-12, but Quarter 1 ends/, 'a missing quarter in between does not hide a wrong order')
  assert.throws(() => validateSlots(2026, slots(['2025-08-01', '2025-10-01'])), /outside the 2026–2027 School Year/)
  assert.throws(() => validateSlots(2026, slots().slice(1)), /four quarters/); assert.throws(() => validateSlots(1.5, slots()), /valid school year/)
  assert.throws(() => validateSlots(2026, slots().map(s => ({ ...s, curriculumQuarterId: 'same', start: null, end: null }))), /only once/)
})

test('four slots are saved with missing dates, edited later, and an earlier school year stays', async () => {
  const w = await setup()
  try {
    assert.deepEqual(await w.years(), [], 'no dates are invented')
    await w.save(2026, slots(['2026-08-05', '2026-10-09'], ['2026-10-12', '2026-12-18'], ['2027-01-05', '2027-03-12']))
    const [y] = await w.years(); assert.equal(y.name, '2026–2027 School Year'); assert.deepEqual(y.slots.map(s => [s.start, s.end])[3], [null, null])
    const ids = async () => (await w.db.query('select id::text, number from academic_year_quarters order by number')).map(r => r.id), first = await ids()
    await w.save(2026, y.slots.map(s => (s.number === 4 ? { ...s, start: '2027-03-15', end: '2027-05-27' } : s)))
    assert.deepEqual(await ids(), first, 'a quarter keeps its identity when its dates change')
    await w.save(2027, slots(['2027-08-04', '2027-10-08']))
    assert.deepEqual((await w.years()).map(x => [x.startYear, x.slots.filter(s => s.start).length]), [[2026, 4], [2027, 1]])
    await assert.rejects(w.save(2027, slots(['2027-07-01', '2027-10-08']), slots()), /another window/)
    await assert.rejects(w.save(2025, slots([null, null], [null, null], [null, null], ['2026-04-01', '2026-07-31'].map(d => d) as [string, string]).map(s => s.number === 4 ? { ...s, end: '2026-07-31', start: '2026-07-01' } : s).map(s => ({ ...s, })), slots()).then(() => w.save(2026, slots(['2026-07-15', '2026-10-09']))), /overlaps Quarter 4 of the 2025–2026/)
  } finally { mock.timers.reset(); await w.db.close() }
})

test('a connected curriculum quarter has one set of dates; editing it previews and moves its lessons, and nothing else happens', async () => {
  const w = await setup()
  try {
    const world = async () => JSON.stringify(await Promise.all(['select id, status, starts_on, ends_on from seasons order by id', 'select user_id, xp, level, hp, gold, inventory_version from students order by user_id', 'select count(*) from xp_events', 'select count(*) from season_calendars', 'select id, name from curriculum_quarters order by id', 'select id, label, position, item_id, status, completed_on from pacing_entries order by id']
      .map(s => w.db.query(s).catch(() => w.db.query("select user_id, xp, level from students order by user_id"))))), before = await world()
    const link = (start = QUARTER.start, end = QUARTER.end) => slots([null, null], [null, null], [start, end]).map(s => (s.number === 3 ? { ...s, curriculumQuarterId: w.quarterId } : s))
    await w.save(2026, link())
    const [row] = await w.db.query('select starts_on, ends_on, curriculum_quarter_id::text as q from academic_year_quarters where number=3'); assert.deepEqual([row.starts_on, row.ends_on, row.q], [null, null, w.quarterId])
    const input = { schoolYear: { startYear: 2026, slots: link(QUARTER.start, '2027-03-05'), expected: await w.now(2026) } }, p = await w.db.tx(q => planAcademicCalendar(q, w.teacher, input))
    assert.equal(p.pacing.length, 1); assert.ok(p.pacing[0].classes.some(c => c.overflow > 0), 'a shorter quarter shows the lessons that no longer fit')
    assert.equal((await w.now(2026))[2].end, QUARTER.end, 'a preview writes nothing')
    await w.db.tx(q => planAcademicCalendar(q, w.teacher, input, true, p.token))
    assert.equal((await w.now(2026))[2].end, '2027-03-05'); assert.equal((await w.db.query("select ends_on::text as e from curriculum_quarters where id=$1", [w.quarterId]))[0].e, '2027-03-05')
    await w.save(2026, link())
    assert.equal(await world(), before, 'no season, student, XP, quarter identity or lesson record changed')
    // Disconnecting keeps the quarter and its lessons.
    await w.save(2026, slots([null, null], [null, null], ['2027-01-05', '2027-03-12']))
    assert.equal((await w.db.query('select 1 from curriculum_quarters where id=$1', [w.quarterId])).length, 1); assert.equal(await world(), before)
    await assert.rejects(w.save(2026, link().map(s => (s.number === 3 ? { ...s, end: null } : s))), /needs a start and an end date/)
  } finally { mock.timers.reset(); await w.db.close() }
})

test('a finished curriculum quarter is history: it can be placed in the year, its dates cannot change; other teachers see nothing', async () => {
  const w = await setup()
  try {
    mock.timers.setTime(Date.parse('2027-03-20T15:00:00Z'))
    const link = (end = QUARTER.end) => slots([null, null], [null, null], [QUARTER.start, end]).map(s => (s.number === 3 ? { ...s, curriculumQuarterId: w.quarterId } : s))
    await w.save(2026, link()); await assert.rejects(w.save(2026, link('2027-03-19')), /teaching history/)
    const [o] = await w.db.query("insert into app_users(role,username,display_name) values ('teacher','year-other','Other') returning id"), other = { id: o.id, role: 'teacher' } as SessionUser
    assert.deepEqual(await w.years(other), [])
    await assert.rejects(w.db.tx(q => planAcademicCalendar(q, other, { schoolYear: { startYear: 2026, slots: link(), expected: slots() } })), /Quarter not found/)
    await assert.rejects(w.save(2027, slots(['2027-08-04', '2027-10-08']).map(s => (s.number === 1 ? { ...s, curriculumQuarterId: w.quarterId } : s))), /already connected to the 2026–2027/)
  } finally { mock.timers.reset(); await w.db.close() }
})

test('migration 103 is additive, protected like the other tables, and its rollback refuses while it holds data', { skip: process.env.TEST_DATABASE_URL ? false : 'needs psql and PostgreSQL' }, async () => {
  const w = await setup()
  try {
    const sql = readFileSync('db/migrations/103_school_day_scopes_and_school_years.sql', 'utf8').replace(/--.*$/gm, '')
    assert.doesNotMatch(sql, /\b(drop \w|delete from|update \w+ set|truncate|insert into)/i)
    assert.deepEqual([...sql.matchAll(/alter table (\w+)/g)].map(m => m[1]).sort(), ['academic_day_overrides', 'academic_school_years', 'academic_year_quarters'])
    assert.ok((await w.db.query("select relrowsecurity as on from pg_class where relname in ('academic_day_overrides','academic_school_years','academic_year_quarters')")).every(r => r.on))
    const run = () => { try { return execFileSync('psql', [(w.db as unknown as { url: string }).url, '-X', '-v', 'ON_ERROR_STOP=1', '-f', 'db/ops/rollback-103.sql'], { encoding: 'utf8', stdio: 'pipe' }) } catch (e) { return String((e as { stderr: string }).stderr) } }
    await w.save(2026, slots(['2026-08-05', null])); assert.match(run(), /Refusing: the calendar tables hold data/)
    await w.db.query('delete from academic_school_years'); assert.match(run(), /ROLLBACK 103 DONE/)
    assert.equal((await w.db.tx(q => academicCalendar(q, w.teacher)))!.schoolYears, null)
    assert.equal((await w.db.query("select 1 from schema_migrations where name like '103_%'")).length, 0)
  } finally { mock.timers.reset(); await w.db.close() }
})
