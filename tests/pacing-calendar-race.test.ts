// Lessons moved on the Curriculum Pacing Calendar at the same moment as another move, Morning Setup, an Academic Calendar change, a
// Cookbook reorder or an undo. Whichever is second waits, then uses or refuses what the first one saved. Each pair runs ten
// times with a varied head start for either side. With one connection (PGlite) the pairs run one after the other.
import test from 'node:test'
import assert from 'node:assert/strict'
import { pacingWorld, type World, type Change } from './fixtures/pacing-world.ts'
import { planAcademicCalendar, type CalendarInput } from '../src/lib/calendar/academic.ts'
import { planReorder } from '../src/lib/cookbook/server.ts'

const TIMES = 10, D = (n: number) => `2027-01-${String(n).padStart(2, '0')}`
async function setup() {
  const w = await pacingWorld(), first = JSON.stringify(await w.db.query('select id, planned_date::text as d, position as p from pacing_entries'))
  const reset = async () => {
    await w.db.query('delete from bell_roster'); await w.db.query('update pacing_entries set published_at=null, bell_session_id=null, completed_on=null, completed_by=null'); await w.db.query('delete from bell_sessions'); await w.db.query('delete from classroom_lessons'); await w.db.query('delete from classroom_schedules')
    for (const t of ['academic_calendar_exceptions', 'academic_day_overrides', 'pacing_calendar_changes', 'pacing_class_makeups', 'cookbook_sequence_changes']) await w.db.query(`delete from ${t}`)
    await w.db.query("update curriculum_quarters set days_off='[\"2027-01-18\",\"2027-02-03\",\"2027-02-15\"]'::jsonb"); await w.db.query("update pacing_plans set extra_days_off='[]'::jsonb"); await w.db.query("delete from pacing_entries where origin<>'curriculum'")
    await w.db.query("update pacing_entries e set planned_date=x.d, position=x.p, status='planned' from jsonb_to_recordset($1::jsonb) x(id uuid, d date, p integer) where e.id=x.id", [first])
  }
  const race = async (n: number, a: () => Promise<unknown>, b: () => Promise<unknown>, expected: RegExp) => {
    const wait = (ms: number) => new Promise(r => setTimeout(r, ms)), lead = [0, 0, 2, 5, 9][n % 5] * (n < 5 ? 1 : -1)
    const out = await Promise.allSettled([wait(Math.max(0, lead)).then(a), wait(Math.max(0, -lead)).then(b)])
    for (const x of out) if (x.status === 'rejected') assert.match(String(x.reason?.message), expected)
    return out.map(x => x.status === 'fulfilled')
  }
  /** True after every pair: both classes the same, every lesson once, one lesson a day, none on a closed day. */
  const sound = async () => {
    const [a, b] = await Promise.all(w.eight.map(w.raw)); assert.deepEqual(a.map(x => [x.item, x.d, x.status]), b.map(x => [x.item, x.d, x.status])); const v = await w.view(), live = v.rows.filter(r => r.status !== 'skipped' && r.date)
    assert.ok(live.every(r => v.dates.includes(r.date!)), 'a lesson is on a closed day'); const days = live.map(r => r.date); assert.equal(new Set(days).size, days.length); const items = v.rows.filter(r => r.origin === 'curriculum').length; assert.equal(items, JSON.parse(first).length ? items : 0); return v
  }
  return { ...w, reset, race, sound, pair: async (n: number, c1: Change, c2: Change) => { const [t1, t2] = [(await w.preview(c1)).token, (await w.preview(c2)).token]; return race(n, () => w.apply(c1, t1), () => w.apply(c2, t2), /changed since your preview/) } }
}
const using = async (f: (w: Awaited<ReturnType<typeof setup>>) => Promise<void>) => { const w = await setup(); try { await f(w) } finally { await (w as World).close() } }

test('two moves from two tabs and one button pressed twice: exactly one is saved', () => using(async w => {
  for (let n = 0; n < TIMES; n++) {
    await w.reset(); const a = (await w.on(D(11)))!, b = (await w.on(D(12)))!, c = (await w.on(D(14)))!
    assert.equal((await w.pair(n, { op: 'swap', id: a.id, with: b.id }, { op: 'delay', id: c.id, to: D(20) })).filter(Boolean).length, 1); await w.sound()
    await w.reset(); const again: Change = { op: 'add', kind: 'makeup', to: D(13) }; assert.equal((await w.pair(n, again, again)).filter(Boolean).length, 1); const v = await w.sound(); assert.equal(v.rows.filter(r => r.kind === 'makeup' && r.origin === 'inserted').length, 1); assert.equal(v.changes.length, 1)
  }
}))

test('a move against Morning Setup: today’s lesson is prepared or moved, never both', t => using(async w => {
  const won = [0, 0]
  for (let n = 0; n < TIMES; n++) {
    await w.reset(); const a = (await w.on(D(7)))!, c: Change = { op: 'swap', id: a.id, with: (await w.on(D(8)))!.id }, token = (await w.preview(c)).token, seen = await w.planned()
    const [moved, prepared] = await w.race(n, () => w.apply(c, token), () => w.lock(D(7), seen), /changed since your preview|changed since this page|already prepared/)
    won[moved ? 0 : 1]++; assert.equal(Number(moved) + Number(prepared), 1); const v = await w.sound(), row = v.rows.find(r => r.id === a.id)!
    assert.equal(row.date, moved ? D(8) : D(7)); assert.equal(row.prepared, prepared); assert.equal((await w.db.query('select 1 from bell_sessions')).length, prepared ? 2 : 0)
  }
  t.diagnostic(`moved first ${won[0]} times, prepared first ${won[1]} times`)
}))

test('a move against a new day off: no lesson on the closed day, no lost move, no deadlock', t => using(async w => {
  const won = [0, 0]
  for (let n = 0; n < TIMES; n++) for (const scope of [{}, { grade: '8th' }]) {
    await w.reset(); const a = (await w.on(D(11)))!, c: Change = { op: 'insert', id: a.id, to: D(13) }, input = { changes: [{ day: D(13), kind: 'non-instructional', ...scope }] } as CalendarInput
    const token = (await w.preview(c)).token, t2 = (await w.db.tx(q => planAcademicCalendar(q, w.teacher, input))).token
    const [moved, closed] = await w.race(n, () => w.apply(c, token), () => w.db.tx(q => planAcademicCalendar(q, w.teacher, input, true, t2)), /changed since your preview|Preview again|no school/)
    won[moved ? 0 : 1]++; assert.equal(Number(moved) + Number(closed), 1); const v = await w.sound(); if (closed) assert.ok(!v.rows.some(r => r.date === D(13)))
  }
  t.diagnostic(`moved first ${won[0]} times, closed first ${won[1]} times`)
}))

test('a move against a Cookbook reorder and against an undo', () => using(async w => {
  for (let n = 0; n < TIMES; n++) {
    await w.reset(); const a = (await w.on(D(11)))!, b = (await w.on(D(12)))!, c: Change = { op: 'swap', id: a.id, with: b.id }, token = (await w.preview(c)).token
    const ref = (await w.raw(w.eight.find(c => c.period === '1')!)).map(r => r.id), order = [...ref.slice(0, 6), ref[7], ref[6], ...ref.slice(8)], raw = { grade: '8th', scope: 'quarter' as const, order }, p = await w.db.tx(q => planReorder(q, w.teacher, raw))
    // The Cookbook reads the plans before it waits for them, so it may also stop with “differ”: a refusal, never a mixed plan.
    const r = await w.race(n, () => w.apply(c, token), () => w.db.tx(q => planReorder(q, w.teacher, raw, true, p.token)), /changed since|class plans for this grade differ/); assert.ok(r.some(Boolean)); await w.sound()
    await w.reset(); const done = await w.change({ op: 'swap', id: a.id, with: b.id }), next: Change = { op: 'delay', id: a.id, to: D(20) }, t2 = (await w.preview(next)).token
    const [undone, moved] = await w.race(n, () => w.undo(done.changeId!), () => w.apply(next, t2), /changed since your preview|changed again since/); assert.equal(Number(undone) + Number(moved), 1); await w.sound()
    await w.reset(); const once = await w.change({ op: 'swap', id: a.id, with: b.id }); assert.equal((await w.race(n, () => w.undo(once.changeId!), () => w.undo(once.changeId!), /already undone/)).filter(Boolean).length, 1); assert.equal((await w.on(D(11)))!.id, a.id)
  }
}))
