// Automatic achievements: normal visits finish the days, without a scheduled service and without the teacher's page.
// The clock is always given, so these tests do not depend on the day they run. Fictional data only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getConfig } from '../src/lib/game/engine.ts'
import { catchUp, catchUpAfterVisit, classRows, inClass, LEASE_MINUTES, momentOf, MOST_TRIES, openJobs, schoolDay } from '../src/lib/achievements/catch-up.ts'
import { lockedSettings, writeSettings } from '../src/lib/achievements/engine.ts'
import { setSwitches } from '../src/lib/achievements/control.ts'
import { SWITCHES } from '../src/lib/achievements/texts.ts'
import { schoolInstant } from '../src/lib/bell-work/schedule.ts'
import { addDays } from '../src/lib/calendar/academic-model.ts'
import { END, ours, WEEKS, world, type World } from './helpers-achievements.ts'

const D = (week: number, day = 0) => WEEKS[week - 1][day], T = (day: string, time: string) => schoolInstant(day, time)
const SCHEDULE = { types: { standard: { start: '09:00', end: '09:45' }, wednesday: { start: '09:00', end: '09:45' } }, defaultType: 'standard', wednesdayType: 'wednesday', overrides: {}, holidays: [] }
/** One class with a schedule from 9:00 to 9:45; the demonstration classes are closed. */
async function school(grade: '6th' | '7th' | '8th' = '8th', size = 2, alone = true) {
  const w = await world(grade, size)
  if (alone) await w.db.query('update classrooms set active = false where id <> $1', [w.room])
  await w.db.query("update seasons set starts_on = '2026-10-12', ends_on = '2026-12-18' where id <> $1", [w.season]) // the demonstration quarter is over
  await w.db.query('insert into classroom_schedules(classroom_id, config, updated_by) values ($1,$2::jsonb,$3)', [w.room, JSON.stringify(SCHEDULE), w.teacher.id])
  await w.on(SWITCHES, true); await w.db.tx(async q => writeSettings(q, { ...await lockedSettings(q, 'update'), since: '2026-12-20T12:00:00.000Z' }))
  /** A visit at the given time. The history is dated with the same clock. */
  const visit = async (day: string, time = '10:30', budget?: number) => {
    const r = await catchUp(w.db, T(day, time), budget); await w.db.query("update audit_log set created_at = $1 where action = 'achievements.run' and created_at > now() - interval '1 minute'", [T(day, time)]); return r
  }
  return { w, visit }
}
const mine = async (w: World, i = 0) => ours(await w.earned(w.students[i]))

test('switched off: a visit does nothing at all', async () => {
  const w = await world('8th', 1)
  try {
    await w.xp(w.students[0], 'Great question', D(1)); const [before] = await w.db.query('select (select count(*) from audit_log)::int as a, (select count(*) from login_attempts)::int as l')
    assert.equal(await catchUp(w.db, T(D(1), '18:00')), null); await catchUpAfterVisit(w.db); assert.deepEqual((await w.db.query('select (select count(*) from audit_log)::int as a, (select count(*) from login_attempts)::int as l'))[0], before); assert.deepEqual(await mine(w), [])
  } finally { await w.close() }
})

test('never while Bell Work is open, never during the class, once afterwards', async () => {
  const { w, visit } = await school()
  try {
    await w.xp(w.students[0], 'Great question', D(1)) // recognized in class today
    for (const time of ['08:44', '08:58', '09:04']) assert.equal(await visit(D(1), time), null, `${time}: Bell Work`)
    assert.equal(await visit(D(1), '09:30'), null, 'the class is in session'); assert.deepEqual(await mine(w), [])
    const r = await visit(D(1), '09:50'); assert.deepEqual([r?.classroomId, r?.through, r?.awarded, r?.done, r?.final], [w.room, D(1), 1, true, false]); assert.deepEqual(await mine(w), ['ach-great-question'])
    for (const time of ['09:51', '12:00', '20:00']) assert.equal(await visit(D(1), time), null, 'this day is done')
  } finally { await w.close() }
})

test('grade 6 has no Bell Work, and its own period is still left alone', async () => {
  const { w, visit } = await school('6th', 1)
  try {
    await w.xp(w.students[0], 'Great question', D(1)); for (const time of ['09:00', '09:30', '09:44']) assert.equal(await visit(D(1), time), null, time); assert.equal((await visit(D(1), '09:50'))!.awarded, 1)
  } finally { await w.close() }
})

test('Bell Work of any other class blocks a run too, planned or opened by hand', async () => {
  const { w, visit } = await school()
  try {
    const [other] = await w.db.query("insert into classrooms(name, grade, period, campaign_grade, teacher_id) values ('Second fictional class','7th','8','7th',$1) returning id", [w.teacher.id])
    await w.db.query('insert into classroom_schedules(classroom_id, config, updated_by) values ($1,$2::jsonb,$3)', [other.id, JSON.stringify({ ...SCHEDULE, types: { standard: { start: '10:40', end: '11:20' }, wednesday: { start: '10:40', end: '11:20' } } }), w.teacher.id])
    assert.equal(await visit(D(1), '10:30'), null, 'the other class can already open its Bell Work')
    await w.db.query('delete from classroom_schedules where classroom_id = $1', [other.id]); await w.db.query('update classrooms set active = false where id = $1', [other.id])
    await w.db.query("insert into bell_sessions(classroom_id, season_id, instructional_date, snapshot, opens_at, deadline, closes_at, created_by) values ($1,$2,$3,'{}',$4,$5,$6,$7)", [other.id, w.season, D(1), T(D(1), '10:20'), T(D(1), '10:35'), T(D(1), '11:00'), w.teacher.id])
    for (const time of ['10:19', '10:30', '10:38', '10:59', '11:01']) assert.equal(await visit(D(1), time), null, `${time}: an answer can still be handed in`); assert.ok(await visit(D(1), '11:03'), 'closed: now it runs')
  } finally { await w.close() }
})

test('nobody opened the application for days: one single visit catches up on everything', async () => {
  const { w, visit } = await school()
  try {
    await visit(D(1), '10:00'); for (const day of WEEKS[1]) { await w.bell(day, { [w.students[0]]: { answer: 'on time' } }); await w.check(day, { [w.students[0]]: 3, [w.students[1]]: 0 }) }
    const r = await visit(D(3), '07:00'); assert.equal(r!.through, addDays(D(3), -1), 'today is not over yet'); const list = await mine(w); assert.ok(list.includes('ach-bell-full-week') && list.includes('ch-steady-week')); assert.equal(await visit(D(3), '07:05'), null)
    assert.equal((await visit(D(3), '10:00'))!.through, D(3))
  } finally { await w.close() }
})

test('many visits at once: one of them works, and the same student never gets anything twice', async () => {
  const { w } = await school('8th', 4)
  try {
    for (const s of w.students) await w.xp(s, 'Great question', D(1)); const now = T(D(1), '10:00')
    const all = await Promise.all(Array.from({ length: 10 }, () => catchUp(w.db, now))); assert.equal(all.filter(Boolean).length, 1); assert.equal(all.find(Boolean)!.awarded, 4)
    assert.equal((await w.db.query("select 1 from audit_log where action = 'achievements.run'")).length, 1)
  } finally { await w.close() }
})

test('a visit that breaks off is replaced after a few minutes; one that keeps failing rests until the next day', async t => {
  const { w, visit } = await school(); t.mock.method(console, 'error', () => {})
  try {
    await w.xp(w.students[0], 'Great question', D(1))
    await w.db.query("create function fail_all() returns trigger language plpgsql as $$ begin raise exception 'fictional connection loss'; end $$"); await w.db.query('create trigger fail_all before insert on achievements_earned for each row execute function fail_all()')
    const first = await visit(D(1), '10:00'); assert.deepEqual([first!.failed, first!.done], [1, false]); assert.equal(await visit(D(1), '10:01'), null, 'somebody may still be working on it')
    for (let i = 1; i < MOST_TRIES; i++) assert.equal((await visit(D(1), `10:${String(i * (LEASE_MINUTES + 1)).padStart(2, '0')}`))!.failed, 1); assert.equal(await visit(D(1), '13:00'), null, 'enough for today')
    await w.db.query('drop trigger fail_all on achievements_earned'); assert.equal((await visit(D(1, 1), '10:00'))!.awarded, 1, 'the next day finishes it'); assert.deepEqual(await mine(w), ['ach-great-question'])
  } finally { await w.close() }
})

test('a visit without time does nothing and leaves everything for the next one', async () => {
  const { w, visit } = await school('8th', 3)
  try {
    for (const s of w.students) await w.xp(s, 'Great question', D(1))
    assert.equal(await visit(D(1), '10:00', -1), null, 'no time at all'); assert.deepEqual((await w.db.query("select 1 from login_attempts where bucket like 'achievements:%'")), [], 'and no claim that others would wait for'); assert.equal((await visit(D(1), '10:00'))!.awarded, 3, 'at once, without waiting')
  } finally { await w.close() }
})

test('a changed switch is applied by the next visit, not only tomorrow', async () => {
  const { w, visit } = await school()
  try {
    await w.db.tx(q => setSwitches(q, w.admin, { badges: { 'ach-great-question': false } })); await w.xp(w.students[0], 'Great question', D(1)); assert.equal((await visit(D(1), '10:00'))!.awarded, 0); assert.equal(await visit(D(1), '10:10'), null)
    await w.db.tx(q => setSwitches(q, w.admin, { badges: { 'ach-great-question': true } })); assert.equal((await visit(D(1), '10:20'))!.awarded, 1)
  } finally { await w.close() }
})

test('without a schedule the day is over in the late afternoon; every active class gets its turn, one for each visit', async () => {
  const { w, visit } = await school('8th', 1, false)
  try {
    await w.db.query('delete from classroom_schedules'); await w.db.query("update classrooms set period = '9'")
    const d = await schoolDay(w.db, await classRows(w.db), T(D(1), '15:59')); assert.equal(d.windows.size, 0); assert.equal(momentOf(d, w.room).through, addDays(D(1), -1)); assert.equal(momentOf({ ...d, now: T(D(1), '16:00') }, w.room).through, D(1)); assert.equal(inClass(d, w.room), false)
    const active = (await classRows(w.db)).filter(c => c.active).length, seen = new Set<string>(); assert.ok(active > 1)
    for (let i = 0; i < active; i++) seen.add((await visit(D(1), '17:00'))!.classroomId); assert.equal(seen.size, active); assert.equal(await visit(D(1), '17:00'), null)
  } finally { await w.close() }
})

test('after the quarter: corrections of two weeks count, then the quarter is settled once and left alone', async () => {
  const { w, visit } = await school('6th', 1)
  try {
    const [a] = w.students; for (let i = 1; i <= WEEKS.length; i++) if (i !== 9) await w.typing(i, [a])
    await visit(END, '10:00'); const sealed = async () => (await mine(w)).includes('ach-bell-quarter-complete'); assert.equal(await sealed(), false, 'week 9 is not confirmed yet')
    // The next quarter begins. The old one is still in its two weeks.
    const next = await w.quarter('Quarter 4: Fictional', addDays(END, 5), addDays(END, 70)); await w.typing(9, [a], addDays(END, 7))
    const days = async () => { const out: string[] = []; for (let r = await visit(addDays(END, 8), '10:00'); r; r = await visit(addDays(END, 8), '10:00')) if (r.classroomId === w.room) out.push(r.season === next ? 'new' : r.final ? 'final' : 'old'); return out.sort() }
    assert.deepEqual(await days(), ['new', 'old'], 'both quarters'); assert.equal(await sealed(), true)
    const c = await classRows(w.db), cfg = (await getConfig(w.db)).achievements, jobs = async (day: string) => (await openJobs(w.db, cfg, await schoolDay(w.db, c, T(day, '10:00')), c)).filter(j => j.season.id === w.season && j.classroomId === w.room).map(j => j.final)
    assert.deepEqual(await jobs(addDays(END, 14)), [false]); assert.deepEqual(await jobs(addDays(END, 15)), [true]); while (await visit(addDays(END, 15), '10:00')); assert.deepEqual(await jobs(addDays(END, 16)), [], 'settled'); assert.deepEqual(await jobs(addDays(END, 60)), [])
    // A quarter that was over before the feature was switched on is never looked at.
    await w.db.query("delete from audit_log where action = 'achievements.run'"); assert.deepEqual(await openJobs(w.db, { ...cfg, since: T(addDays(END, 2), '10:00').toISOString() }, await schoolDay(w.db, c, T(addDays(END, 8), '10:00')), c).then(l => l.filter(j => j.season.id === w.season)), [])
  } finally { await w.close() }
})
