// The rehearsal clock: a teacher can move the simulated time of the LOCAL sandbox without restarting it.
// It cannot exist in production. The control object is installed only by scripts/qa/clock-shift.mjs, a Node preload
// that scripts/rehearsal-sandbox.sh passes on the command line; the application never imports it and no build contains
// it. Even with such an object present, every check in rehearsalClock() must hold, and changes also require the
// embedded local database. Moving the clock changes no student record: it only keeps rehearsal sign-ins alive.
import type { Db } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { assertClassroom } from '../access.ts'
import { GameError } from '../game/engine.ts'
import { classSchedule, bellPreview } from '../bell-work/school-day.ts'
import { planDates } from '../curriculum/pacing.ts'

export type ClockState = { now: number; paused: boolean; epoch: number }
type Control = { read(): ClockState; set(ms: number): void; pause(): void; resume(): void }
type Env = Record<string, string | undefined>

export function rehearsalClock(env: Env = process.env): Control | null {
  if (env.DATABASE_URL || env.VERCEL || env.VERCEL_ENV || env.VERCEL_URL) return null
  if (env.DEMO_MODE !== 'true' || !env.LOCAL_PGLITE_DIR || !env.FAKE_NOW) return null
  const c = (globalThis as { __d404RehearsalClock?: Control }).__d404RehearsalClock
  return c && typeof c.set === 'function' && typeof c.read === 'function' ? c : null
}

export const CLOCK_MOMENTS = {
  'before-open': '5 minutes before Bell Work opens',
  'before-class': '10 minutes before class',
  'class-start': 'Class start',
  'after-cutoff': '1 minute after the on-time cutoff',
  'class-end': 'Class end',
} as const
export type ClockMoment = keyof typeof CLOCK_MOMENTS
export type ClockCommand =
  | { op: 'moment'; classroomId: string; date: string; moment: ClockMoment }
  | { op: 'time'; date: string; time: string }
  | { op: 'advance'; minutes: number }
  | { op: 'pause' } | { op: 'resume' }

const TZ = 'America/Indiana/Indianapolis'
/** A school-local date and time as an instant (correct on both sides of a daylight-saving change). */
export function schoolInstant(date: string, time: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new GameError('Choose a valid date and time')
  const wall = Date.parse(`${date}T${time}:00Z`)
  if (!Number.isFinite(wall) || new Date(wall).toISOString().slice(0, 10) !== date) throw new GameError('Choose a valid date and time')
  const shown = (ms: number) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(ms)).map(x => [x.type, x.value])); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) }
  let at = wall - (shown(wall) - wall)
  at = wall - (shown(at) - at)
  return at
}

export async function moveRehearsalClock(db: Db, user: SessionUser, cmd: ClockCommand, env: Env = process.env): Promise<ClockState> {
  const clock = rehearsalClock(env)
  if (!clock || db.kind !== 'pglite') throw new GameError('The rehearsal clock exists only in the local fictional sandbox.')
  if (!['teacher', 'admin'].includes(user.role)) throw new GameError('Staff authorization required')
  if (cmd.op === 'pause') clock.pause()
  else if (cmd.op === 'resume') clock.resume()
  else {
    let target: number
    if (cmd.op === 'advance') {
      const m = Number(cmd.minutes)
      if (!Number.isInteger(m) || m < 1 || m > 24 * 60) throw new GameError('Advance by 1 minute to 24 hours')
      target = clock.read().now + m * 60_000
    } else if (cmd.op === 'time') target = schoolInstant(cmd.date, cmd.time)
    else if (cmd.op === 'moment' && Object.hasOwn(CLOCK_MOMENTS, cmd.moment)) {
      schoolInstant(cmd.date, '12:00')
      const cls = await assertClassroom(db, user, cmd.classroomId) as { id: string; name: string; campaign_grade: string; period: number | null }
      const config = await classSchedule(db, cls as never)
      if (!config) throw new GameError(`${cls.name} has no Bell Work times. Set an exact time instead.`)
      const w = bellPreview(config, cmd.date, (await planDates(db, String(cls.id)))?.daysOff ?? [])
      if (!w.ok) throw new GameError(`${cls.name} does not meet that day: ${w.reason}`)
      const at = (iso: string, minutes = 0) => Date.parse(iso) + minutes * 60_000
      target = { 'before-open': at(w.opensAt, -5), 'before-class': at(w.bell, -10), 'class-start': at(w.bell), 'after-cutoff': at(w.deadline, 1), 'class-end': at(w.closesAt) }[cmd.moment]
    } else throw new GameError('Unknown clock command')
    const year = new Date(target).getUTCFullYear()
    if (year < 2026 || year > 2028) throw new GameError('Choose a date from 2026 to 2028')
    // Nobody rehearsing should be signed out by the jump. Only sign-ins that are valid right now are extended.
    await db.query('update sessions set expires_at=greatest(expires_at,$1::timestamptz) where expires_at>now()', [new Date(target + 12 * 3600_000).toISOString()])
    clock.set(target)
  }
  return clock.read()
}
