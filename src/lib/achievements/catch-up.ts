// The automatic achievements catch up by themselves. There is no scheduled service and no page the teacher has to open: any normal
// visit of a signed-in student or teacher may finish the day of ONE class, after its own page is already on the way.
//
//   • A class is done once for each day, after its period is over, and again when the switches change.
//   • Never while anybody can hand in Bell Work (bell-guard.ts) and never during the class's own period. Asked again for every student.
//   • One evaluation at a time in the whole school, one class for each, six seconds at most with all waiting included.
//   • What is left, because of the time, a busy student or Bell Work, is finished by a later visit.
//   • Claims are only for thrift: exactly-once awards come from engine.ts.
import type { Db, Queryable } from '../db.ts'
import { audit, GameError, getConfig } from '../game/engine.ts'
import { periodWindows, type PeriodWindow } from '../classroom/current-period.ts'
import { SCHOOL_ZONE, schoolDate } from '../season/calendar.ts'
import { addDays } from '../calendar/academic-model.ts'
import { readSeasons, settledFrom, type SeasonInfo } from './evidence.ts'
import { bellWork, BELL_LEAD_MS, BELL_TAIL_MS, type Clock, type Planned } from './bell-guard.ts'
import { bounded, gaveWay } from './bounded.ts'
import { classContext, settleClass, type Moment, type RunResult } from './engine.ts'
import type { AchievementSettings } from './settings.ts'

const MINUTE = 60_000
/** Without a schedule the day of a class is over at this hour. */ const DAY_OVER_HOUR = 16
/** After this many days an ended quarter is left alone. */ const LONGEST_WRAP_UP = 45
export const BUDGET_MS = 6_000, LEASE_MINUTES = 5, MOST_TRIES = 5
/** Longest single read while nothing is locked. */ const READ_MS = 1_500
/** A broken-off evaluation gives its place free after this time. */ export const RUNNER_SECONDS = 30

export type SchoolDay = { now: Date; today: string; windows: Map<string, PeriodWindow>; /** somebody can hand in Bell Work, or can very soon */ bellOpen: boolean; /** periods of today with Bell Work, opened or not */ planned: Planned }
type ClassRow = { id: string; name: string; campaign_grade: string; period: string | null; active: boolean }
export async function schoolDay(q: Queryable, classes: ClassRow[], now: Date): Promise<SchoolDay> {
  const today = schoolDate(now), windows = await periodWindows(q, classes.filter(c => c.active), now)
  // The sessions open 15 minutes before the bell. The whole period counts, because an answer can be handed in until its end.
  const planned = windows.filter(w => w.row.campaign_grade !== '6th').map(w => ({ from: w.start - 15 * MINUTE - BELL_LEAD_MS, to: w.end + BELL_TAIL_MS }))
  return { now, today, windows: new Map(windows.map(w => [w.id, w])), planned, bellOpen: (await bellWork(q, (await clockOf(q, now)).clock, planned)).open }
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

// Claims are rows with a time, so a visit that breaks off frees them by itself.
const bucket = (j: Job, version: number) => `achievements:${j.classroomId}:${j.season.id}:${j.moment.through}:${j.final ? 'final' : 'day'}:${version}`
/** Whoever has this one is evaluating. There is only one evaluation in the whole school, however many visits come at once. */
const RUNNER = 'achievements:runner'
const running = async (q: Queryable, now: Date) => (await q.query(`select 1 from login_attempts where bucket = $1 and attempted_at > $2::timestamptz - interval '${RUNNER_SECONDS} seconds' limit 1`, [RUNNER, now])).length > 0
const drop = (db: Db, id: string) => db.query('delete from login_attempts where id = $1::bigint', [id])
/** The place of the one evaluation, and with `key` one class with it. A class that keeps failing rests until the next day. */
async function claim(db: Db, now: Date, key?: string): Promise<'busy' | 'resting' | { runner: string; job: string | null }> {
  return db.tx(async q => {
    const [lock] = await q.query<{ ok: boolean }>('select pg_try_advisory_xact_lock(hashtextextended($1, 0)) as ok', [RUNNER])
    if (!lock.ok || await running(q, now)) return 'busy'
    const add = async (name: string) => (await q.query<{ id: string }>('insert into login_attempts(bucket, attempted_at) values ($1, $2) returning id::text', [name, now]))[0].id
    if (!key) return { runner: await add(RUNNER), job: null }
    const [r] = await q.query<{ recent: number; all: number }>(`select count(*) filter (where attempted_at > $2::timestamptz - interval '${LEASE_MINUTES} minutes')::int as recent, count(*)::int as all from login_attempts where bucket = $1`, [key, now])
    if (r.recent || r.all >= MOST_TRIES) return 'resting'
    return { runner: await add(RUNNER), job: await add(key) }
  })
}

export type Report = RunResult & { classroomId: string; season: string; through: string; final: boolean; done: boolean }
type Run = { day: SchoolDay; clock: Clock; /** nothing is running any more after this time */ until: number; actor?: string | null }
export async function runJob(db: Db, a: AchievementSettings, job: Job, { day, clock, until, actor = null }: Run): Promise<Report | null> {
  const about = { classroomId: job.classroomId, season: job.season.id, through: job.moment.through, final: job.final }
  const c = await bounded(db, { until: until - READ_MS, statement: READ_MS }, q => classContext(q, job.classroomId, job.season, job.moment, a)).catch(e => { if (gaveWay(e)) return 'later' as const; throw e })
  if (c === 'later') return { awarded: 0, students: 0, failed: 0, left: 1, stopped: false, paused: false, ...about, done: false }
  if (!c) return null
  const r = await settleClass(db, c, { until, bell: (q, student) => bellWork(q, clock, day.planned, student) }), done = !r.failed && !r.left && !r.stopped
  if (done) await audit(db, actor, 'achievements.run', 'classroom', job.classroomId, { season: job.season.id, through: job.moment.through, version: a.version, final: job.final, awarded: r.awarded, students: r.students })
  return { ...r, ...about, done }
}

/** The database clock decides. A test may give its own time; that clock then runs on from there. */
const clockOf = async (q: Queryable, now?: Date): Promise<{ now: Date; clock: Clock }> => {
  const [{ t }] = await q.query<{ t: string }>('select clock_timestamp() as t')
  return now ? { now, clock: { ahead: now.getTime() - new Date(t).getTime() } } : { now: new Date(t), clock: { ahead: 0 } }
}

/** Finishes at most one class. Returns null when there was nothing to do or it was not the time for it. */
export async function catchUp(db: Db, at?: Date, budget = BUDGET_MS): Promise<Report | null> {
  const until = Date.now() + budget
  const ready = await bounded(db, { until, statement: READ_MS }, async q => {
    const a = (await getConfig(q)).achievements
    if (!a.on || !Object.values(a.badges).some(Boolean)) return null
    const { now, clock } = await clockOf(q, at)
    if (await running(q, now)) return null
    const classes = await classRows(q), day = await schoolDay(q, classes, now)
    return day.bellOpen ? null : { a, now, clock, day, jobs: await openJobs(q, a, day, classes) }
  }).catch(e => { if (gaveWay(e)) return null; throw e })
  if (!ready) return null
  const { a, now, clock, day, jobs } = ready
  for (const job of jobs) {
    if (inClass(day, job.classroomId)) continue
    const mine = await claim(db, now, bucket(job, a.version))
    if (mine === 'busy') return null
    if (mine === 'resting') continue
    try {
      const r = await runJob(db, a, job, { day, clock, until })
      if (r && r.left && !r.failed) await drop(db, mine.job!) // more to do: a later visit may go on without waiting
      return r
    } finally { await drop(db, mine.runner) }
  }
  return null
}

const BELL_FIRST = 'Bell Work can still be handed in right now. Try again when it is closed. Nothing is lost: every class is also checked by itself.'
/** The teacher presses "Check now" for one class. The same run with the same limits, only at once; never while Bell Work can be handed in. */
export async function checkNow(db: Db, classroomId: string, actor: string, at?: Date, budget = BUDGET_MS): Promise<Report | null> {
  const a = (await getConfig(db)).achievements
  if (!a.on) throw new GameError('Automatic achievements are off.')
  const { now, clock } = await clockOf(db, at), classes = await classRows(db), day = await schoolDay(db, classes, now)
  if (day.bellOpen) throw new GameError(BELL_FIRST)
  const season = (await readSeasons(db, 6)).find(s => s.active)
  const jobs = (await openJobs(db, a, day, classes)).filter(j => j.classroomId === classroomId && !j.season.active), done: Report[] = []
  if (season) jobs.unshift({ classroomId, season, moment: momentOf(day, classroomId), final: !!season.endsOn && day.today >= settledFrom(season.endsOn) })
  let mine = await claim(db, now)
  for (const end = Date.now() + budget; typeof mine === 'string' && Date.now() < end; mine = await claim(db, new Date(now.getTime() + budget - (end - Date.now())))) await new Promise(r => setTimeout(r, 300))
  if (typeof mine === 'string') throw new GameError('Another class is being checked at this moment. Try again in a few seconds.')
  const until = Date.now() + budget
  try { for (const job of jobs) { const r = await runJob(db, a, job, { day, clock, until, actor }); if (r) done.push(r); if (r?.paused) break } }
  finally { await drop(db, mine.runner) }
  const last = done[0], sum = (k: 'awarded' | 'failed' | 'left') => done.reduce((n, r) => n + r[k], 0)
  return last ? { ...last, awarded: sum('awarded'), failed: sum('failed'), left: sum('left'), paused: done.some(r => r.paused), done: done.every(r => r.done) } : null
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
