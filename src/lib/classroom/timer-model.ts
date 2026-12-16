// Sprint 18 · Mission Timer model (pure). The server stores the end time while running and the remaining time while
// paused; every device derives the countdown from the server clock. Nothing here touches Bell Work.
export const TIMER_PRESETS = [1, 2, 3, 5, 10, 15, 20, 30] as const
export const TIMER_MAX_MS = 180 * 60_000
export type TimerRow = { state: 'idle' | 'running' | 'paused'; duration_ms: number; ends_at: string | Date | null; remaining_ms: number; label: string; sound: boolean; version: number }
export type TimerView = { state: 'idle' | 'running' | 'paused' | 'finished'; durationMs: number; remainingMs: number; endsAt: string | null; label: string; sound: boolean; version: number }
export type TimerOp =
  | { op: 'start'; ms: number; label?: string; sound?: boolean }
  // End at an exact school-clock time today (America/Indiana/Indianapolis), e.g. 1:30 PM. The server computes the end
  // from its own clock; a time that has already passed is refused (never silently moved to tomorrow).
  | { op: 'until'; at: string; label?: string; sound?: boolean }
  | { op: 'pause' } | { op: 'resume' } | { op: 'reset' }
  | { op: 'extend'; ms: number }
  | { op: 'settings'; label?: string; sound?: boolean }

export const SCHOOL_ZONE = 'America/Indiana/Indianapolis'
/** "1:30 PM", "1:30pm", "13:30" or "1:30" + an explicit AM/PM → "13:30". Null when it is not a clear time. */
export function parseClockTime(text: string, ampm: 'AM' | 'PM' | '' = ''): string | null {
  const m = /^\s*(\d{1,2})(?::(\d{2}))?\s*(a\.?m?\.?|p\.?m?\.?)?\s*$/i.exec(text ?? '')
  if (!m) return null
  const h = Number(m[1]), min = m[2] == null ? 0 : Number(m[2])
  if (min > 59) return null
  const half = m[3] ? (m[3][0].toUpperCase() === 'P' ? 'PM' : 'AM') : ampm
  let hour: number
  if (half) { if (h < 1 || h > 12) return null; hour = (h % 12) + (half === 'PM' ? 12 : 0) }
  else if (m[2] != null && (h === 0 || (h >= 13 && h <= 23))) hour = h // unambiguous 24-hour time
  else return null // "1:30" or "1" with no AM/PM could mean either; ask instead of guessing
  return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`
}
/** The instant a school-clock time ("HH:MM") falls on, on the given school date. */
export function schoolClockInstant(day: string, hhmm: string): Date {
  const target = Date.parse(`${day}T${hhmm}:00Z`); let guess = target
  for (let i = 0; i < 3; i++) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: SCHOOL_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(guess)).map(x => [x.type, x.value]))
    guess += target - Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`)
  }
  return new Date(guess)
}
export const schoolDay = (now: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: SCHOOL_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
export const schoolClock = (d: Date | string) => new Date(d).toLocaleTimeString('en-US', { timeZone: SCHOOL_ZONE, hour: 'numeric', minute: '2-digit' })

export const IDLE: TimerRow = { state: 'idle', duration_ms: 0, ends_at: null, remaining_ms: 0, label: '', sound: false, version: 0 }
const ms = (d: string | Date | null) => d == null ? 0 : new Date(d).getTime()

export function viewTimer(r: TimerRow, now: Date): TimerView {
  const base = { durationMs: r.duration_ms, label: r.label, sound: r.sound, version: r.version }
  if (r.state === 'running') {
    const left = Math.max(0, ms(r.ends_at) - now.getTime())
    return { ...base, state: left === 0 ? 'finished' : 'running', remainingMs: left, endsAt: new Date(ms(r.ends_at)).toISOString() }
  }
  if (r.state === 'paused') return { ...base, state: 'paused', remainingMs: r.remaining_ms, endsAt: null }
  return { ...base, state: 'idle', remainingMs: 0, endsAt: null }
}

const cleanLabel = (s: unknown) => typeof s === 'string' ? s.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 80) : undefined
const validMs = (n: unknown, min = 1000) => {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > TIMER_MAX_MS) throw new Error(`Choose a time between ${min / 1000} seconds and ${TIMER_MAX_MS / 60_000} minutes.`)
  return Math.round(n / 1000) * 1000
}

/** Apply an operation; returns the next stored row. Throws a teacher-readable message for an impossible step. */
export function applyTimer(r: TimerRow, op: TimerOp, now: Date): TimerRow {
  const v = viewTimer(r, now), t = now.getTime(), next = { ...r, version: r.version + 1 }
  switch (op.op) {
    case 'start': {
      const d = validMs(op.ms)
      return { ...next, state: 'running', duration_ms: d, remaining_ms: 0, ends_at: new Date(t + d).toISOString(), label: cleanLabel(op.label) ?? r.label, sound: typeof op.sound === 'boolean' ? op.sound : r.sound }
    }
    case 'until': {
      const hhmm = typeof op.at === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(op.at) ? op.at : null
      if (!hhmm) throw new Error('Enter a time such as 1:30 PM.')
      const end = schoolClockInstant(schoolDay(now), hhmm), left = end.getTime() - t
      if (left < 1000) throw new Error(`${schoolClock(end)} has already passed today (it is ${schoolClock(now)}). Choose a later time.`)
      if (left > TIMER_MAX_MS) throw new Error(`${schoolClock(end)} is more than ${TIMER_MAX_MS / 60_000} minutes away. Choose an earlier time.`)
      // The exact intended end is stored as-is (not rounded); duration is what was left when it was set.
      return { ...next, state: 'running', duration_ms: Math.ceil(left / 1000) * 1000 > TIMER_MAX_MS ? TIMER_MAX_MS : Math.ceil(left / 1000) * 1000, remaining_ms: 0, ends_at: end.toISOString(), label: cleanLabel(op.label) ?? r.label, sound: typeof op.sound === 'boolean' ? op.sound : r.sound }
    }
    case 'pause':
      if (v.state !== 'running') throw new Error('The timer is not running.')
      return { ...next, state: 'paused', remaining_ms: v.remainingMs, ends_at: null }
    case 'resume':
      if (v.state !== 'paused') throw new Error('The timer is not paused.')
      return { ...next, state: 'running', ends_at: new Date(t + r.remaining_ms).toISOString(), remaining_ms: 0 }
    case 'extend': {
      const add = validMs(op.ms)
      if (v.state === 'idle') throw new Error('Start the timer first.')
      if (v.state === 'paused') return { ...next, remaining_ms: Math.min(TIMER_MAX_MS, r.remaining_ms + add), duration_ms: Math.min(TIMER_MAX_MS, r.duration_ms + add) }
      // Running or finished: extend from what is left (a finished timer restarts with the added time).
      const left = Math.min(TIMER_MAX_MS, v.remainingMs + add)
      return { ...next, state: 'running', ends_at: new Date(t + left).toISOString(), duration_ms: Math.min(TIMER_MAX_MS, Math.max(r.duration_ms + add, left)) }
    }
    case 'reset':
      return { ...IDLE, label: r.label, sound: r.sound, version: next.version }
    case 'settings':
      return { ...next, label: cleanLabel(op.label) ?? r.label, sound: typeof op.sound === 'boolean' ? op.sound : r.sound }
  }
  throw new Error('Unknown timer action.')
}

/** H.A.L.L.'s classroom-safe lines for the projector, chosen by phase. Deterministic per version so it never flickers. */
const LINES = {
  idle: ['Mission clock standing by. Awaiting orders.', 'Timer idle. I am patient. Mostly.', 'Clock calibrated. Ready when your teacher is.'],
  running: ['Mission clock is live. Stay on task, crawlers.', 'The clock is ticking. So is my patience module.', 'Focus mode engaged. I believe in you. Statistically.', 'Eyes on the mission. The clock is watching.'],
  last: ['Final minute. Finish strong.', 'Sixty seconds. Wrap it up, crawlers.', 'Last minute on the clock. Save your work.'],
  paused: ['Mission clock paused. Hold position.', 'Time frozen. Even I am impressed.', 'Paused. Listen for your next instructions.'],
  finished: ['Time! Mission clock complete.', 'Clock has expired. Eyes up front, crawlers.', 'That is time. Pencils, keyboards and voices down.'],
} as const
export function hallTimerLine(v: TimerView): { text: string; mood: 'neutral' | 'amused' | 'excited' | 'suspicious' | 'dramatic' } {
  const phase = v.state === 'running' && v.remainingMs <= 60_000 ? 'last' : v.state
  const pool = LINES[phase]
  const mood = phase === 'finished' ? 'dramatic' : phase === 'last' ? 'excited' : phase === 'paused' ? 'suspicious' : phase === 'running' ? 'amused' : 'neutral'
  return { text: pool[v.version % pool.length], mood }
}
export const formatClock = (msLeft: number) => {
  const s = Math.ceil(msLeft / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`
}
