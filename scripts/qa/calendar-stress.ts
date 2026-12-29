// Eight teacher tabs at once, no gates and no fixed order: random changes of the day, the calendar, the lesson plan, the Cookbook and
// the class lists (the 25 changes of the lock matrix), in every situation of a school day. Counts what was saved, refused in plain
// words, deadlocked or failed, and after every round checks what must always hold. Fictional data on a disposable PostgreSQL:
//   TEST_DATABASE_URL=… TABS=8 SECONDS_=40 node --experimental-strip-types scripts/qa/calendar-stress.ts
import { mock } from 'node:test'
import { matrixWorld, OPEN, OPS, type Base } from '../../tests/fixtures/calendar-ops.ts'

const TABS = Number(process.env.TABS ?? 8), SECONDS = Number(process.env.SECONDS_ ?? 40), ROUND = 2500
const count: Record<string, { saved: number; refused: number; deadlock: number; other: Record<string, number> }> = {}, broken: string[] = []
const w = await matrixWorld(), end = performance.now() + SECONDS * 1000
let rounds = 0
const one = async (sql: string) => (await w.db.query<{ n: number }>(sql))[0].n
const answersBefore = async () => JSON.stringify(await w.db.query('select student_id, response, deadline from bell_responses order by 1'))
async function invariants(where: string) {
  const bad = async (what: string, sql: string) => { const n = Number(await one(sql)); if (n) broken.push(`${where}: ${what}: ${n}`) }
  await bad('a lesson vanished from a class plan', `select count(*)::int n from pacing_plans p join classrooms c on c.id = p.classroom_id join curriculum_items i on i.grade = c.campaign_grade and i.owner_id = c.teacher_id and i.retired_at is null
    where not exists (select 1 from pacing_entries e where e.classroom_id = p.classroom_id and e.item_id = i.id)`)
  await bad('two lessons share one place in a plan', 'select count(*)::int n from (select 1 from pacing_entries group by classroom_id, position having count(*) > 1) x')
  await bad('two lessons share one place in the curriculum', 'select count(*)::int n from (select 1 from curriculum_items where retired_at is null group by owner_id, grade, sequence having count(*) > 1) x')
  await bad('a class has Bell Work on a day it is off', 'select count(*)::int n from bell_day_closures d join bell_sessions s on s.classroom_id = d.classroom_id and s.instructional_date = d.day where d.reopened_at is null and d.superseded_at is null')
  await bad('a plan points to Bell Work of another class', 'select count(*)::int n from pacing_entries e join bell_sessions s on s.id = e.bell_session_id where s.classroom_id <> e.classroom_id')
  await bad('a student is on the list twice', 'select count(*)::int n from (select 1 from bell_roster group by session_id, student_id having count(*) > 1) x')
  await bad('one class has two live makeups of one lesson', 'select count(*)::int n from (select 1 from pacing_class_makeups where removed_at is null group by entry_id having count(*) > 1) x')
}
try {
  for (; performance.now() < end; rounds++) {
    const base = (['morning', 'prepared', 'day off', 'opened'] as Base[])[rounds % 4], ops = OPS.filter(o => o.bases.includes(base)), stop = Math.min(end, performance.now() + ROUND)
    await w.now(base === 'opened' ? OPEN : '2027-01-07T11:30:00Z'); await w.restore(base); const kept = JSON.parse(await answersBefore()) as { student_id: string }[]
    await Promise.all(Array.from({ length: TABS }, async () => {
      while (performance.now() < stop) {
        const o = ops[Math.floor(Math.random() * ops.length)], c = count[o.name] ??= { saved: 0, refused: 0, deadlock: 0, other: {} }
        // The page is loaded, the teacher waits a moment, then saves: like two tabs opened at the same time.
        try { const run = await o.ready(w); await new Promise(r => setTimeout(r, Math.random() * 15)); await w.db.tx(q => run(q)); c.saved++ }
        catch (e) { const code = (e as { code?: string }).code; if (code === '40P01') c.deadlock++; else if (code && /^[0-9A-Z]{5}$/.test(code)) { c.other[code] = (c.other[code] ?? 0) + 1; if (Object.values(c.other).reduce((n, x) => n + x, 0) < 3) console.error(`${base}: ${o.name}: ${code} ${(e as Error).message}`) } else c.refused++ }
      }
    }))
    await invariants(`round ${rounds + 1} (${base})`)
    const now = JSON.parse(await answersBefore()) as { student_id: string }[]; for (const k of kept) if (!now.some(n => JSON.stringify(n) === JSON.stringify(k))) broken.push(`round ${rounds + 1}: an answer changed`)
  }
} finally { await w.db.close(); mock.timers.reset() }
const all = Object.values(count), sum = (f: (c: typeof all[number]) => number) => all.reduce((n, c) => n + f(c), 0)
const out = { tabs: TABS, seconds: SECONDS, rounds, saved: sum(c => c.saved), refused: sum(c => c.refused), deadlocks: sum(c => c.deadlock), databaseErrors: sum(c => Object.values(c.other).reduce((n, x) => n + x, 0)), broken }
console.log(JSON.stringify({ count, ...out }, null, 1))
if (out.deadlocks || out.databaseErrors || broken.length) process.exitCode = 1
