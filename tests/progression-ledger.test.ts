// PROGRESSION PLANNING · exactly once, corrections and simultaneous runs against a real database (fictional data only).
// With TEST_DATABASE_URL every call has its own connection to PostgreSQL 17; in memory the same calls run one after the other.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { undoXp } from '../src/lib/game/engine.ts'
import { DRAFT_TABLES, importColumns, read, recordVictory, runWeeks, type Column } from './prepared/progression/ledger.ts'
import { progress } from './prepared/progression/available.ts'
import { Q3 } from './prepared/progression/curriculum.ts'
import { world } from './helpers-achievements.ts'

async function ready() {
  const w = await world('6th', 4); await w.db.exec(DRAFT_TABLES)
  const xp = async (i: number) => (await w.db.query<{ xp: number }>('select xp from students where user_id = $1', [w.students[i]]))[0].xp
  const col = (ref: string, max: number, scores: (number | 'EX' | null)[], kind: Column['kind'] = 'assignment'): Column => ({ ref, kind, title: `Fictional ${ref}`, day: '2027-01-08', max, scores: Object.fromEntries(scores.map((s, i) => [w.students[i], s])) })
  const load = (columns: Column[], run: string = crypto.randomUUID()) => importColumns(w.db, w.room, w.season, w.teacher.id, run, columns)
  const entries = async (i: number) => (await w.db.query<{ n: number }>("select count(*)::int as n from xp_events where student_id = $1 and category = 'class-work'", [w.students[i]]))[0].n
  return { w, xp, col, load, entries }
}

test('a gradebook file: one XP per point, empty cells stay open, EX leaves the share', async () => {
  const { w, xp, col, load, entries } = await ready()
  try {
    await load([col('A', 30, [27, 30, null, 'EX']), col('P', 50, [41.5, null, 20, 'EX'], 'project'), col('X', 10, [10, 9, 10, null], 'exit')])
    assert.deepEqual(await Promise.all([0, 1, 2, 3].map(xp)), [27 + 42 + 10, 30, 20 + 10, 0])
    const view = async (i: number) => { const r = await read(w.db, w.season, w.students[i]); return progress(r.all, r.results) }
    assert.deepEqual([(await view(1)).available, (await view(1)).pending, (await view(3)).percent, (await view(3)).pending], [40, 50, null, 10])
    assert.equal(await entries(0), 1, 'one message for the whole file, not one per assignment')
  } finally { await w.db.close() }
})

test('the same file again, a late grade, a better grade and a lower grade', async () => {
  const { w, xp, col, load, entries } = await ready()
  try {
    const one = [col('A', 30, [20, 20, 20, 20])]; await load(one); await load(one); await load(one)
    assert.deepEqual([await xp(0), await entries(0)], [20, 1])
    await load([col('A', 30, [28, 12, null, 'EX']), col('B', 10, [10, 10, 10, 10])])
    assert.deepEqual(await Promise.all([0, 1, 2, 3].map(xp)), [38, 22, 30, 30], 'up, down, reopened and excused: only a new grade changes XP')
  } finally { await w.db.close() }
})

test('the teacher takes an entry back by hand: the next file does not bring it back', async () => {
  const { w, xp, col, load } = await ready()
  try {
    const file = [col('A', 30, [30, 30, 30, 30])]; await load(file)
    const [e] = await w.db.query("select id::text from xp_events where student_id = $1 and category = 'class-work'", [w.students[0]]); await w.db.tx(q => undoXp(q, e.id, w.teacher.id)); await load(file)
    assert.deepEqual([await xp(0), await xp(1)], [0, 30])
  } finally { await w.db.close() }
})

test('eight files at the same moment book every point once', async () => {
  const { w, xp, col, load, entries } = await ready()
  try {
    const file = [col('A', 30, [30, 24, 18, 6]), col('B', 100, [100, 90, 80, 70], 'project')], run = crypto.randomUUID()
    // Half of the files have their columns in the other order: without one lock per class they would wait for each other forever.
    const turned = [...file].reverse()
    const all = await Promise.allSettled(Array(8).fill(0).map((_, i) => load(i % 2 ? turned : file, i < 4 ? run : undefined)))
    assert.ok(all.every(r => r.status === 'fulfilled'), JSON.stringify(all.filter(r => r.status === 'rejected').map(r => String((r as PromiseRejectedResult).reason))))
    assert.deepEqual(await Promise.all([0, 1, 2, 3].map(xp)), [130, 114, 98, 76]); assert.equal(await entries(0), 1)
  } finally { await w.db.close() }
})

test('weeks: ten simultaneous runs and a server that slept through three Mondays', async () => {
  const { w } = await ready()
  try {
    const go = (day: string) => runWeeks(w.db, w.season, '6th', Q3, day)
    const first = (await Promise.all(Array.from({ length: 10 }, () => go('2027-01-05')))).flat(); assert.deepEqual(first, ['week-1-opening'])
    assert.deepEqual(await go('2027-01-25'), ['week-1-closing', 'week-2-opening', 'week-2-closing', 'week-3-opening', 'week-3-closing', 'week-4-opening']); assert.deepEqual(await go('2027-01-25'), [])
    const rest = (await Promise.all(Array.from({ length: 10 }, () => go('2027-03-15')))).flat(); assert.equal(new Set(rest).size, rest.length); assert.ok(rest.includes('completion-summary'))
    assert.equal((await w.db.query<{ n: number }>('select count(*)::int as n from season_deliveries where season_id = $1', [w.season]))[0].n, 21)
  } finally { await w.db.close() }
})

test('a class victory is recorded by exactly one of ten requests, separately for every class', async () => {
  const { w } = await ready()
  try {
    const [other] = await w.db.query("insert into classrooms(name, grade, period, campaign_grade, teacher_id) values ('Other fictional class','6th','8','6th',$1) returning id", [w.teacher.id])
    const won = await Promise.all(Array.from({ length: 10 }, () => w.db.tx(q => recordVictory(q, w.season, '6th', w.room, 1)))); assert.equal(won.filter(Boolean).length, 1)
    assert.equal(await w.db.tx(q => recordVictory(q, w.season, '6th', other.id, 1)), true, 'the other class has its own battle'); assert.equal(await w.db.tx(q => recordVictory(q, w.season, '6th', w.room, 2)), true)
  } finally { await w.db.close() }
})
