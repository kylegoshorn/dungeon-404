// PROGRESSION PLANNING · test harness around the pure rules. NOT part of the application and never run against a hosted database.
// It shows that weeks, victories and XP bookings happen exactly once with the application's existing ledger and XP engine.
import { createHash } from 'node:crypto'
import type { Db, Queryable } from '../../../src/lib/db.ts'
import { awardXp } from '../../../src/lib/game/engine.ts'
import { bookings, type Kind, type Opportunity, type Result, type Results } from './available.ts'
import { victoryKey } from './boss.ts'
import { dueWeekEvents, type Override, type QuarterCalendar } from './weeks.ts'

/** DRAFT of the only two new tables this plan needs. Created inside the test database only; there is no migration file. */
export const DRAFT_TABLES = `
  create table xp_opportunities (
    id uuid primary key default gen_random_uuid(),
    classroom_id uuid not null references classrooms(id) on delete cascade,
    season_id uuid not null references seasons(id) on delete cascade,
    kind text not null check (kind in ('assignment','project','mini-challenge','quiz','typing','exit')),
    title text not null check (char_length(title) between 1 and 200),
    belongs_to date not null, max_points numeric(7,2) not null check (max_points >= 0),
    source text not null, external_ref text not null, cancelled_at timestamptz, created_at timestamptz not null default now(),
    unique (classroom_id, season_id, source, external_ref));
  create table xp_results (
    opportunity_id uuid not null references xp_opportunities(id) on delete cascade,
    student_id uuid not null references students(user_id) on delete cascade,
    status text not null check (status in ('pending','excused','graded')), points numeric(7,2), booked integer not null default 0,
    updated_at timestamptz not null default now(), primary key (opportunity_id, student_id),
    check ((status = 'graded') = (points is not null)));`

const uuid = (text: string) => { const h = createHash('sha256').update(text).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}` }
export type Column = { ref: string; kind: Kind; title: string; day: string; max: number; scores: Record<string, number | 'EX' | null> }

/**
 * One file, one class: columns with their maximum, one cell per student. A number is a grade, EX is excused, an empty cell is
 * "not graded yet". Reading the same file again, in two tabs or after a lost answer, books nothing twice.
 */
export async function importColumns(db: Db, classroomId: string, seasonId: string, actor: string, runId: string, columns: Column[]) {
  return db.tx(async q => {
    await q.query("select pg_advisory_xact_lock(hashtextextended('xp-opportunities:'||$1,0))", [classroomId])
    const roster = (await q.query<{ id: string }>('select user_id as id from students where classroom_id = $1 order by user_id for update', [classroomId])).map(r => r.id)
    for (const c of columns) {
      const [o] = await q.query<{ id: string }>(`insert into xp_opportunities(classroom_id, season_id, kind, title, belongs_to, max_points, source, external_ref) values ($1,$2,$3,$4,$5,$6,'canvas-file',$7)
        on conflict (classroom_id, season_id, source, external_ref) do update set title = excluded.title, max_points = excluded.max_points returning id`, [classroomId, seasonId, c.kind, c.title, c.day, c.max, c.ref])
      for (const id of roster) if (id in c.scores) {
        const v = c.scores[id], status = v === null ? 'pending' : v === 'EX' ? 'excused' : 'graded'
        await q.query(`insert into xp_results(opportunity_id, student_id, status, points) values ($1,$2,$3,$4) on conflict (opportunity_id, student_id) do update set status = excluded.status, points = excluded.points, updated_at = now()`,
          [o.id, id, status, status === 'graded' ? v : null])
      }
    }
    let booked = 0
    for (const id of roster) {
      const { all, results, already } = await read(q, seasonId, id), list = bookings(all, results, already), sum = list.reduce((n, x) => n + x.delta, 0)
      for (const x of list) await q.query('update xp_results set booked = $3 where opportunity_id = $1 and student_id = $2', [x.id, id, x.to])
      // One entry and one message per student and file, not one per assignment. The engine accepts at most 500 XP per entry.
      for (let left = sum, part = 0; left !== 0; part++) { const delta = Math.max(-500, Math.min(500, left)); left -= delta; booked += delta
        await awardXp(q, { studentId: id, delta, reason: `Class work, ${list.length} ${list.length === 1 ? 'grade' : 'grades'}`, category: 'class-work', actorId: actor, requestId: uuid(`${runId}:${id}:${part}`) }) }
    }
    return { booked }
  })
}
export async function read(q: Queryable, seasonId: string, studentId: string) {
  const rows = await q.query(`select o.id, o.kind, o.max_points as max, o.cancelled_at is not null as cancelled, r.status, r.points, r.booked from xp_opportunities o join xp_results r on r.opportunity_id = o.id where o.season_id = $1 and r.student_id = $2 order by o.id`, [seasonId, studentId])
  const all: Opportunity[] = rows.map(r => ({ id: r.id, kind: r.kind, week: 1, max: Number(r.max), cancelled: r.cancelled }))
  const results: Results = Object.fromEntries(rows.map(r => [r.id, (r.status === 'graded' ? { status: 'graded', points: Number(r.points) } : { status: r.status }) as Result]))
  return { all, results, already: Object.fromEntries(rows.map(r => [r.id, Number(r.booked)])) as Record<string, number> }
}

/** Opens and closes the weeks that are due, with the ledger the application already has. `on` is called once per real event. */
export async function runWeeks(db: Db, seasonId: string, grade: string, calendar: QuarterCalendar, today: string, override: Override = null) {
  return db.tx(async q => {
    await q.query("select pg_advisory_xact_lock(hashtextextended('calendar:'||$1||':'||$2,0))", [seasonId, grade])
    const ledger = (await q.query<{ k: string }>('select event_key as k from season_deliveries where season_id = $1 and grade = $2', [seasonId, grade])).map(r => r.k), fired: string[] = []
    for (const e of dueWeekEvents(calendar, today, ledger, override)) {
      const [row] = await q.query('insert into season_deliveries(season_id, grade, event_key, detail) values ($1,$2,$3,$4::jsonb) on conflict do nothing returning event_key', [seasonId, grade, e.key, JSON.stringify({ week: e.week, type: e.type })])
      if (row) fired.push(e.key)
    }
    return fired
  })
}
/** Records a class victory. True only for the one call that really recorded it, so only that one may reward or announce. */
export async function recordVictory(q: Queryable, seasonId: string, grade: string, classroomId: string, module: 1 | 2 | 3) {
  return (await q.query('insert into season_deliveries(season_id, grade, event_key, detail) values ($1,$2,$3,$4::jsonb) on conflict do nothing returning event_key', [seasonId, grade, victoryKey(classroomId, module), JSON.stringify({ module, classroomId })])).length === 1
}
