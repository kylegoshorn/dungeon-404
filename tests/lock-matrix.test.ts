// Every change of the day, the calendar, the lesson plan and the class lists against every other one, at the same moment. The first
// one is stopped behind each lock or first write of its own code until the second one waits or is done; then it goes on. Required:
// no deadlock, no database error for the teacher, and the same end as if the two had run one after the other. The one other end that is
// allowed: one side is refused in plain words ("look again") and exactly the other side's work is saved. Fictional data.
// Needs two connections (TEST_DATABASE_URL, disposable PostgreSQL 17). MATRIX_ONLY=<name>[,<name>] limits it, MATRIX_LOG=1 prints each pair.
import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import { holds, matrixWorld, OPEN, OPS, type Base, type Op, type W } from './fixtures/calendar-ops.ts'
import type { Queryable } from '../src/lib/db.ts'

const skip = process.env.TEST_DATABASE_URL ? false : 'needs two PostgreSQL connections', LOG = Boolean(process.env.MATRIX_LOG), ONLY = process.env.MATRIX_ONLY?.split(',')

/** Everything that matters after a pair, without row ids and the time of saving. */
async function ended({ db }: W) {
  const one = async (sql: string) => JSON.stringify(await db.query(sql))
  return Object.fromEntries(await Promise.all(Object.entries({
    plans: "select classroom_id c, item_id i, origin, kind, label, row_number() over (partition by classroom_id order by position, id) n, planned_date::text d, status, published_at is not null p, bell_session_id is not null s from pacing_entries order by 1, 6",
    makeups: 'select m.classroom_id, e.item_id, m.planned_for::text, m.removed_at is null live, m.prepared_at is not null p from pacing_class_makeups m join pacing_entries e on e.id = m.entry_id order by 1, 2, 3, 4',
    lessons: 'select id, sequence from curriculum_items order by id', quarters: 'select id, days_off from curriculum_quarters order by id', schedules: 'select classroom_id, config from classroom_schedules order by 1',
    calendar: "select * from (select (to_jsonb(x) - array['id','created_at','updated_at','removed_at']) || jsonb_build_object('removed', removed_at is not null) j from academic_calendar_exceptions x union all select (to_jsonb(x) - array['id','created_at','updated_at','removed_at']) || jsonb_build_object('removed', removed_at is not null) from academic_day_overrides x) y order by j::text",
    sessions: 'select classroom_id, instructional_date::text d, opens_at, deadline, closes_at, snapshot from bell_sessions order by 1, 2',
    roster: 'select s.classroom_id c, s.instructional_date::text d, r.student_id, r.deadline, r.closes_at, r.disposition from bell_roster r join bell_sessions s on s.id = r.session_id left join app_users u on u.id = r.student_id where u.username not like \'%-%\' or true order by 1, 2, 3',
    answers: 'select student_id, response, deadline, status from bell_responses order by 1', displays: "select classroom_id, published_source->>'title' t, published_source->'body'->>'agenda' a from classroom_lessons order by 1",
    students: 'select s.classroom_id c, count(*) n from students s join app_users u on u.id = s.user_id and u.active group by 1 order by 1', closed: 'select classroom_id, day::text, reopened_at is null and superseded_at is null live from bell_day_closures order by 1, 2, 3',
  }).map(async ([k, sql]) => [k, await one(sql)]))) as Record<string, string>
}
/** A newly approved student gets a new id in every run: only that they are on the list counts, not under which id. */
const sameList = (roster: string, known: Set<string>) => (JSON.parse(roster) as { student_id: string }[]).map(r => JSON.stringify(known.has(r.student_id) ? r : { ...r, student_id: 'new' })).sort()
type Out = { ok: boolean; code?: string; message?: string }
const attempt = (p: Promise<unknown>): Promise<Out> => p.then(() => ({ ok: true }), e => ({ ok: false, code: (e as { code?: string }).code, message: (e as Error).message }))
const waits = (w: W) => w.db.query<{ n: number }>("select count(*)::int n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'").then(r => Number(r[0].n) > 0)

async function collide(w: W, base: Base, A: Op, B: Op, serial: { ab: string; ba: string; onlyA: string; onlyB: string }, runA: (q: Queryable) => Promise<unknown>, runB: (q: Queryable) => Promise<unknown>, at: number) {
  await w.restore(base); let open!: () => void, reached!: () => void, n = 0; const go = new Promise<void>(r => { open = r }), held = new Promise<void>(r => { reached = r }), seen = new Set<string>()
  const watched = (q: Queryable): Queryable => ({ ...q, query: async (sql: string, args: unknown[] = []) => { const r = await q.query(sql, args), h = holds(sql, args); if (h && !seen.has(h)) { seen.add(h); if (n++ === at) { reached(); await go } } return r } }) as Queryable
  const one = attempt(w.db.tx(q => runA(watched(q)))); await Promise.race([held, one]); if (n <= at) { await one; open(); return null }
  let done = false; const two = attempt(w.db.tx(q => runB(q))).finally(() => { done = true }); for (let i = 0; i < 400 && !done && !(await waits(w)); i++) await new Promise(r => setTimeout(r, 2))
  open(); const [x, y] = await Promise.all([one, two]), after = await ended(w), end = key(w, after, x, y), where = `${base}: ${A.name} (held behind lock ${at + 1}) / ${B.name}`
  const bad = [x, y].filter(o => o.code).map(o => `${o.code} ${o.message}`)
  return { where, x, y, bad, same: end === serial.ab || end === serial.ba, again: x.ok !== y.ok && key(w, after) === (x.ok ? serial.onlyA : serial.onlyB), end }
}
const key = (w: W, e: Record<string, string>, a?: Out, b?: Out) => JSON.stringify([a?.ok, b?.ok, { ...e, roster: sameList(e.roster, w.known) }])

async function matrix(bases: Base[], workers: number) {
  const worlds = await Promise.all(Array.from({ length: workers }, matrixWorld))
  const jobs: { base: Base; a: Op; b: Op }[] = [], problems: string[] = [], stats = { pairs: 0, runs: 0, again: 0, refused: new Map<string, number>() }
  try {
    if (bases.includes('opened')) for (const w of worlds) await w.now(OPEN)
    const before = new Map(await Promise.all(worlds.map(async w => [w, JSON.stringify(await w.fixed())] as const)))
    for (const base of bases) { const ops = OPS.filter(o => o.bases.includes(base) && (!ONLY || ONLY.includes(o.name))); for (const a of ops) for (const b of OPS.filter(o => o.bases.includes(base))) jobs.push({ base, a, b }) }
    await Promise.all(worlds.map(async w => {
      const ready = new Map<string, (q: Queryable) => Promise<unknown>>(), get = async (base: Base, o: Op) => { const k = base + o.name; if (!ready.has(k)) { await w.restore(base); ready.set(k, await o.ready(w)); await w.restore(base); const alone = await attempt(w.db.tx(q => ready.get(k)!(q))); if (!alone.ok && !(base === 'opened' && /opened|Bell Work|started/i.test(alone.message!)) && !(base === 'day off' && o.name === 'undo a lesson move' && /was changed again since/.test(alone.message!))) problems.push(`${base}: ${o.name} alone: ${alone.message}`); const now = await w.fixed(), was = JSON.parse(before.get(w)!) as { t: string; h: string }[], more = now.filter((r, i) => r.h !== was[i].h).map(r => r.t); if (more.length) throw Error(`${base}: ${o.name} also writes ${more.join(', ')}`) } return ready.get(k)! }
      for (let j = jobs.shift(); j; j = jobs.shift()) {
        const { base, a, b } = j, ra = await get(base, a), rb = await get(base, b), serially = async (f: typeof ra, g: typeof ra) => { await w.restore(base); const x = await attempt(w.db.tx(q => f(q))), only = await ended(w), y = await attempt(w.db.tx(q => g(q))); return { x, y, only, e: await ended(w) } }
        const ab = await serially(ra, rb), ba = await serially(rb, ra), serial = { ab: key(w, ab.e, ab.x, ab.y), ba: key(w, ba.e, ba.y, ba.x), onlyA: key(w, ab.only), onlyB: key(w, ba.only) }; stats.pairs++
        for (let at = 0; ; at++) { const r = await collide(w, base, a, b, serial, ra, rb, at); if (!r) break; stats.runs++; for (const m of r.bad) problems.push(`${r.where}: ${m}`)
          for (const o of [r.x, r.y]) if (!o.ok && !o.code) stats.refused.set(o.message!, (stats.refused.get(o.message!) ?? 0) + 1)
          if (!r.same && r.again) stats.again++
          if (!r.bad.length && !r.same && !r.again) { const [, , e] = JSON.parse(r.end), other = [serial.ab, serial.ba].map(s => { const [x, y, f] = JSON.parse(s); return `${x}/${y} ${Object.keys(f).filter(k => JSON.stringify(f[k]) !== JSON.stringify(e[k])).join('+') || 'same rows'}` }); problems.push(`${r.where}: ended ${r.x.ok}/${r.y.ok} ${[r.x.message, r.y.message].filter(Boolean).join(' | ')}; one after the other: ${other.join(', ')}`) }
          if (LOG) console.log(`${r.where}: ${r.x.ok ? 'saved' : r.x.message} / ${r.y.ok ? 'saved' : r.y.message}`) }
      }
    }))
    for (const w of worlds) assert.equal(JSON.stringify(await w.fixed()), before.get(w), 'no other table was written')
  } finally { for (const w of worlds) await w.db.close(); mock.timers.reset() }
  console.log(`# ${bases.join(', ')}: ${stats.pairs} pairs, ${stats.runs} controlled collisions, ${stats.again} asked the second teacher to look again, ${problems.length} problems`); for (const [m, n] of [...stats.refused].sort((x, y) => y[1] - x[1])) console.log(`#   refused ${n} times: ${m}`)
  if (process.env.MATRIX_LOG) for (const p of problems) console.log('PROBLEM ' + p)
  assert.deepEqual(problems.slice(0, 40), [], `${problems.length} problems`)
}
const BASES = (process.env.MATRIX_BASES?.split(',') ?? ['morning', 'prepared', 'day off', 'opened']) as Base[]
for (const base of BASES) test(`${base}: every pair of changes, held behind every lock`, { skip }, () => matrix([base], Number(process.env.MATRIX_WORKERS ?? 4)))
