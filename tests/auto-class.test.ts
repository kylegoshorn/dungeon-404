// Phase G · one authoritative schedule for automatic class selection (Teach Live, CFU, Broadcast, displays).
// Explicit dates with a pinned clock; fictional demo classes (8th P1 standard 09:15–10:00, Wednesday 09:55–10:30,
// delay 10:40–11:10; 7th P3 standard 11:27–12:12). America/Indiana/Indianapolis.
import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import { autoClass, currentPeriod } from '../src/lib/classroom/current-period.ts'
import { chooseClass } from '../src/lib/classroom/class-choice.ts'
import { defaultSchedule } from '../src/lib/bell-work/schedule.ts'

async function world() {
  const db = await freshDb()
  // Keep the seeded season (and its calendar) around the fixed test dates, independent of the real date.
  await db.query("update seasons set starts_on='2026-11-30', ends_on='2027-06-04' where status='active'")
  const classes = await db.query("select c.* from classrooms c join app_users u on u.id=c.teacher_id where u.username='demo.teacher' order by c.name")
  const eighth = classes.find(c => c.campaign_grade === '8th')!, seventh = classes.find(c => c.campaign_grade === '7th')!
  await db.query("update season_calendars set config=jsonb_set(config,'{holidays}','[]'::jsonb) where config ? 'holidays'")
  return { db, classes, eighth, seventh }
}
const at = async (iso: string, fn: () => Promise<void>) => { mock.timers.enable({ apis: ['Date'], now: new Date(iso) }); try { await fn() } finally { mock.timers.reset() } }
const pick = async (db: Awaited<ReturnType<typeof world>>['db'], classes: never[] | Record<string, unknown>[], iso: string) => autoClass(db, classes as never, new Date(iso))

test('standard Tuesday: in session, passing time picks the next class, after the last class nothing', async () => {
  const { db, classes, eighth, seventh } = await world()
  try {
    const a = await pick(db, classes, '2027-01-05T14:20:00Z') // 09:20 ET
    assert.equal(a.state, 'in session'); assert.equal(a.row?.id, eighth.id); assert.equal(a.start, '2027-01-05T14:15:00.000Z'); assert.equal(a.end, '2027-01-05T15:00:00.000Z')
    const b = await pick(db, classes, '2027-01-05T14:05:00Z') // 09:05 ET
    assert.equal(b.state, 'next'); assert.equal(b.row?.id, eighth.id)
    const c = await pick(db, classes, '2027-01-05T15:10:00Z') // 10:10 ET
    assert.equal(c.state, 'next'); assert.equal(c.row?.id, seventh.id); assert.equal(c.start, '2027-01-05T16:27:00.000Z')
    assert.equal((await pick(db, classes, '2027-01-05T17:30:00Z')).state, 'none') // 12:30 ET
  } finally { await db.close() }
})

test('Wednesday schedule, two-hour delay, weekend and DST use the same schedule source', async () => {
  const { db, classes, eighth } = await world()
  try {
    assert.equal((await pick(db, classes, '2027-01-06T14:20:00Z')).state, 'next') // Wed 09:20: class starts 09:55
    const wed = await pick(db, classes, '2027-01-06T15:00:00Z')
    assert.equal(wed.state, 'in session'); assert.equal(wed.type, 'wednesday'); assert.equal(wed.row?.id, eighth.id)
    for (const c of classes) { const s = defaultSchedule(String(c.campaign_grade), String(c.period)); if (!s) continue; s.overrides = { '2027-01-07': 'delay' }; await db.query('insert into classroom_schedules(classroom_id,config) values($1,$2) on conflict(classroom_id) do update set config=excluded.config', [c.id, JSON.stringify(s)]) }
    const early = await pick(db, classes, '2027-01-07T14:20:00Z') // 09:20 on a delay day: 8th starts 10:40
    assert.equal(early.state, 'next'); assert.equal(early.start, '2027-01-07T15:40:00.000Z'); assert.equal(early.type, 'delay')
    assert.equal((await pick(db, classes, '2027-01-07T15:45:00Z')).state, 'in session')
    assert.equal((await pick(db, classes, '2027-01-09T14:20:00Z')).state, 'none') // Saturday
    const dst = await pick(db, classes, '2027-03-16T13:20:00Z') // 09:20 EDT (UTC-4) after the spring change
    assert.equal(dst.state, 'in session'); assert.equal(dst.start, '2027-03-16T13:15:00.000Z')
  } finally { await db.close() }
})

test('overlapping classes are never guessed', async () => {
  const { db, classes, seventh } = await world()
  try {
    const s = defaultSchedule('7th', String(seventh.period))!; s.types.standard = { start: '09:30', end: '10:30' }
    await db.query('insert into classroom_schedules(classroom_id,config) values($1,$2) on conflict(classroom_id) do update set config=excluded.config', [seventh.id, JSON.stringify(s)])
    const a = await pick(db, classes, '2027-01-05T14:40:00Z')
    assert.equal(a.state, 'overlap'); assert.equal(a.row, null)
    assert.equal(await currentPeriod(db, classes as never, new Date('2027-01-05T14:40:00Z')), null)
  } finally { await db.close() }
})

test('manual override, pinned automatic choice and return to automatic', async () => {
  const { db, classes, eighth, seventh } = await world()
  try {
    await at('2027-01-05T14:20:00Z', async () => {
      const fallback = async () => null
      const manual = await chooseClass(db, classes as never, { c: String(seventh.id) }, fallback)
      assert.equal(manual.mode, 'manual'); assert.equal(manual.cls?.id, seventh.id); assert.equal(manual.changed, false)
      const automatic = await chooseClass(db, classes as never, {}, fallback)
      assert.equal(automatic.mode, 'auto'); assert.equal(automatic.cls?.id, eighth.id)
      // An open page pinned to 7th while 8th is in session: offer the switch, never switch by itself.
      const pinned = await chooseClass(db, classes as never, { c: String(seventh.id), auto: '1' }, fallback)
      assert.equal(pinned.mode, 'auto'); assert.equal(pinned.cls?.id, seventh.id); assert.equal(pinned.changed, true)
      const unknown = await chooseClass(db, classes as never, { c: '00000000-0000-4000-8000-000000000000' }, fallback)
      assert.equal(unknown.cls?.id, eighth.id, 'an unauthorized or unknown id is ignored')
    })
    await at('2027-01-05T17:30:00Z', async () => {
      const r = await chooseClass(db, classes as never, {}, async () => seventh)
      assert.equal(r.mode, 'fallback'); assert.equal(r.cls?.id, seventh.id)
    })
  } finally { await db.close() }
})
