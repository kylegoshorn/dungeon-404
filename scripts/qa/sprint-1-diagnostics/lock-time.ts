// How long one student is locked, with a full school year of fictional records.
//   TEST_DATABASE_URL=postgres://… node --experimental-strip-types --no-warnings scripts/qa/sprint-1-diagnostics/lock-time.ts 8th
import { world, WEEKS, END } from '../../../tests/helpers-achievements.ts'
import { bellWork } from '../../../src/lib/achievements/bell-guard.ts'
import { settleClass } from '../../../src/lib/achievements/engine.ts'
import { SWITCHES } from '../../../src/lib/achievements/texts.ts'
const w = await world(process.argv[2] as '8th', 30)
await w.on(SWITCHES, true)
await w.db.query(`insert into bell_sessions(classroom_id, season_id, instructional_date, snapshot, opens_at, deadline, closes_at, created_by) select $1,$2,d::date,'{}',d+interval '13 hours',d+interval '13 hours 10 minutes',d+interval '14 hours',$3 from generate_series('2024-01-01'::timestamptz,'2026-11-30','1 day') d`, [w.room, w.season, w.teacher.id])
await w.db.query('insert into bell_roster(session_id, student_id, classroom_id, deadline, closes_at) select b.id, s, b.classroom_id, b.deadline, b.closes_at from bell_sessions b cross join unnest($1::uuid[]) s on conflict do nothing', [w.students])
for (const day of WEEKS.flat()) { await w.bell(day, Object.fromEntries(w.students.map(s => [s, { answer: 'on time' as const }]))) }
for (const d of WEEKS) await w.check(d[0], Object.fromEntries(w.students.map(s => [s, 3])))
await w.db.query('analyze')
const [n] = await w.db.query('select (select count(*) from bell_roster) as roster, (select count(*) from bell_sessions) as sessions'); console.log(n)
let max = 0, sum = 0, k = 0, guard = 0
const t0 = Date.now(), c = await w.context(END), t1 = Date.now(); let began = 0
const r = await settleClass(w.db, c, { beforeAward: async () => { if (began) { const d = Date.now() - began; max = Math.max(max, d); sum += d; k++ } began = Date.now() }, bell: async (q, s) => { const b = Date.now(), x = await bellWork(q, { ahead: 0 }, [], s); guard = Math.max(guard, Date.now() - b); return x } })
console.log({ grade: process.argv[2], awarded: r.awarded, left: r.left, contextMs: t1 - t0, wholeMs: Date.now() - t1, studentAvg: Math.round(sum / k), studentMax: max, guardMax: guard }); await w.close()
