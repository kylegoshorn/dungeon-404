// The automatic achievements catch up by themselves. There is no scheduled service and no page the teacher has to open: any normal
// visit of a signed-in student or teacher may finish the day of ONE class, after its own page is already on the way.
//
//   • A class is done once for each day, after its period is over, and again when the switches change.
//   • Never while Bell Work is open for any class and never during the class's own period.
//   • One class for each look, a few seconds at most; what is left is finished by a later visit.
//   • A claim keeps two visits from doing the same work. It is only for thrift: exactly-once awards come from engine.ts.
import type { Db, Queryable } from '../db.ts'
import { audit, GameError, getConfig } from '../game/engine.ts'
import { periodWindows, type PeriodWindow } from '../classroom/current-period.ts'
import { SCHOOL_ZONE, schoolDate } from '../season/calendar.ts'
import { addDays } from '../calendar/academic-model.ts'
import { readSeasons, settledFrom, type SeasonInfo } from './evidence.ts'
import { classContext, settleClass, startApprovedQuarter, type Moment, type RunResult } from './engine.ts'
import type { AchievementSettings } from './settings.ts'

const MINUTE = 60_000
/** Without a schedule the day of a class is over at this hour. */ const DAY_OVER_HOUR = 16
/** After this many days an ended quarter is left alone. */ const LONGEST_WRAP_UP = 45
export const BUDGET_MS = 6_000, LEASE_MINUTES = 5, MOST_TRIES = 5

export type SchoolDay = { now: Date; today: string; windows: Map<string, PeriodWindow>; /** Bell Work is open, or about to open, for at least one class */ bellOpen: boolean }
type ClassRow = { id: string; name: string; campaign_grade: string; period: string | null; active: boolean }
export async function schoolDay(q: Queryable, classes: ClassRow[], now: Date): Promise<SchoolDay> {
  const today = schoolDate(now), t = now.getTime(), windows = await periodWindows(q, classes.filter(c => c.active), now)
  const planned = windows.some(w => w.row.campaign_grade !== '6th' && t >= w.start - 17 * MINUTE && t <= w.start + 5 * MINUTE)
  const [open] = await q.query(`select 1 from bell_sessions where instructional_date between $1::date - 1 and $1::date + 1 and $2::timestamptz between opens_at - interval '2 minutes' and deadline + interval '2 minutes' limit 1`, [today, now])
  return { now, today, windows: new Map(windows.map(w => [w.id, w])), bellOpen: planned || !!open }
}
const schoolHour = (now: Date) => Number(new Intl.DateTimeFormat('en-US', { timeZone: SCHOOL_ZONE, hour: '2-digit', hourCycle: 'h23' }).format(now))
export const inClass = (d: SchoolDay, classroomId: string) => { const w = d.windows.get(classroomId), t = d.now.getTime(); return !!w && t >= w.start - 17 * MINUTE && t < w.end + 2 * MINUTE }
/** Today counts for a class once its period is over. */
export function momentOf(d: SchoolDay, classroomId: string): Moment {
  const w = d.windows.get(classroomId), over = w ? d.now.getTime() >= w.end + 2 * MINUTE : schoolHour(d.now) >= DAY_OVER_HOUR
  return { through: over ? d.today : addDays(d.today, -1), today: d.today }
}

export const classRows = (q: Queryable) => q.query<ClassRow>('select id, name, campaign_grade, period::text as period, active from classrooms order by active desc, name, id')

type Job = { classroomId: string; season: SeasonInfo; moment: Moment; final: boolean }
/** Every class and quarter that still has a day to finish. */
export async function openJobs(q: Queryable, a: AchievementSettings, d: SchoolDay, classes: ClassRow[]): Promise<Job[]> {
  const seasons = (await readSeasons(q, 6)).filter(s => s.active || (!!s.endsOn && !!a.since && schoolDate(new Date(a.since)) <= s.endsOn && addDays(s.endsOn, LONGEST_WRAP_UP) >= d.today))
  const marks = await q.query<{ classroom: string; season: string; through: string; version: string; final: boolean }>(`select entity_id as classroom, metadata->>'season' as season, metadata->>'through' as through, metadata->>'version' as version, coalesce((metadata->>'final')::boolean, false) as final
    from audit_log where action = 'achievements.run' and created_at > $1::timestamptz - interval '${LONGEST_WRAP_UP} days'`, [d.now])
  const jobs: Job[] = []
  for (const season of seasons) for (const c of classes) {
    if (season.active && !c.active) continue
    const moment = momentOf(d, c.id), final = !!season.endsOn && d.today >= settledFrom(season.endsOn), mine = marks.filter(m => m.classroom === c.id && m.season === season.id)
    const done = mine.some(m => (final ? m.final : m.through >= moment.through) && (m.version === String(a.version) || !season.active))
    if (!done) jobs.push({ classroomId: c.id, season, moment, final })
  }
  return jobs
}

const bucket = (j: Job, version: number) => `achievements:${j.classroomId}:${j.season.id}:${j.moment.through}:${j.final ? 'final' : 'day'}:${version}`
/** One visit takes the job for a few minutes. A visit that breaks off frees it by itself; a job that keeps failing rests until the next day. */
async function claim(db: Db, key: string, now: Date): Promise<string | null> {
  return db.tx(async q => {
    const [lock] = await q.query<{ ok: boolean }>('select pg_try_advisory_xact_lock(hashtextextended($1, 0)) as ok', [key])
    if (!lock.ok) return null
    const [r] = await q.query<{ recent: number; all: number }>(`select count(*) filter (where attempted_at > $2::timestamptz - interval '${LEASE_MINUTES} minutes')::int as recent, count(*)::int as all from login_attempts where bucket = $1`, [key, now])
    if (r.recent || r.all >= MOST_TRIES) return null
    return (await q.query<{ id: string }>('insert into login_attempts(bucket, attempted_at) values ($1, $2) returning id::text', [key, now]))[0].id
  })
}

export type Report = RunResult & { classroomId: string; season: string; through: string; final: boolean; done: boolean }
export async function runJob(db: Db, a: AchievementSettings, job: Job, budget = BUDGET_MS, actor: string | null = null): Promise<Report | null> {
  const c = await classContext(db, job.classroomId, job.season, job.moment, a)
  if (!c) return null
  const r = await settleClass(db, c, { until: Date.now() + budget }), done = !r.failed && !r.left && !r.stopped
  if (done) await audit(db, actor, 'achievements.run', 'classroom', job.classroomId, { season: job.season.id, through: job.moment.through, version: a.version, final: job.final, awarded: r.awarded, students: r.students })
  return { ...r, classroomId: job.classroomId, season: job.season.id, through: job.moment.through, final: job.final, done }
}

/** Finishes at most one class. Returns null when there was nothing to do or it was not the time for it. */
export async function catchUp(db: Db, now = new Date(), budget = BUDGET_MS): Promise<Report | null> {
  let a = (await getConfig(db)).achievements
  if (!a.on) return null
  const classes = await classRows(db), d = await schoolDay(db, classes, now)
  if (d.bellOpen) return null
  if (a.next && await db.tx(startApprovedQuarter)) a = (await getConfig(db)).achievements
  if (!Object.values(a.badges).some(Boolean)) return null
  for (const job of await openJobs(db, a, d, classes)) {
    if (inClass(d, job.classroomId)) continue
    const id = await claim(db, bucket(job, a.version), now)
    if (!id) continue
    const r = await runJob(db, a, job, budget)
    if (r && r.left && !r.failed) await db.query('delete from login_attempts where id = $1::bigint', [id]) // more to do: the next visit may go on at once
    return r
  }
  return null
}

/** The teacher presses "Check now" for one class. The same run as always, only at once; never while Bell Work is open. */
export async function checkNow(db: Db, classroomId: string, actor: string, now = new Date(), budget = 4 * BUDGET_MS): Promise<Report | null> {
  let a = (await getConfig(db)).achievements
  if (!a.on) throw new GameError('Automatic achievements are off.')
  const classes = await classRows(db), d = await schoolDay(db, classes, now), until = Date.now() + budget
  if (d.bellOpen) throw new GameError('Bell Work is open right now. Try again when it is over. Nothing is lost: every class is also checked by itself.')
  if (a.next && await db.tx(startApprovedQuarter)) a = (await getConfig(db)).achievements
  const season = (await readSeasons(db, 6)).find(s => s.active)
  const jobs = (await openJobs(db, a, d, classes)).filter(j => j.classroomId === classroomId && !j.season.active), done: Report[] = []
  if (season) jobs.push({ classroomId, season, moment: momentOf(d, classroomId), final: !!season.endsOn && d.today >= settledFrom(season.endsOn) })
  for (const job of jobs) { const r = await runJob(db, a, job, Math.max(1, until - Date.now()), actor); if (r) done.push(r) }
  const last = done.at(-1), sum = (k: 'awarded' | 'failed' | 'left') => done.reduce((n, r) => n + r[k], 0)
  return last ? { ...last, awarded: sum('awarded'), failed: sum('failed'), left: sum('left'), done: done.every(r => r.done) } : null
}

// ---------------------------------------------------------------- called by the student and teacher layouts
let nextLook = 0, looking = false
/** Cheap on every page: a look at the clock. At most one look a minute for each server process, and never two at once. */
export async function catchUpAfterVisit(db: Db, now = Date.now()) {
  if (looking || now < nextLook) return
  looking = true; nextLook = now + MINUTE
  try { if (!(await catchUp(db))) nextLook = now + 3 * MINUTE }
  catch (e) { console.error('[achievements] catch-up stopped and will be tried again', (e as Error).message) }
  finally { looking = false }
}
