// Sprint 18 · Mission Timer model (pure). The server stores the end time while running and the remaining time while
// paused; every device derives the countdown from the server clock. Nothing here touches Bell Work.
export const TIMER_PRESETS = [1, 2, 3, 5, 10, 15, 20, 30] as const
export const TIMER_MAX_MS = 180 * 60_000
export type TimerRow = { state: 'idle' | 'running' | 'paused'; duration_ms: number; ends_at: string | Date | null; remaining_ms: number; label: string; sound: boolean; version: number }
export type TimerView = { state: 'idle' | 'running' | 'paused' | 'finished'; durationMs: number; remainingMs: number; endsAt: string | null; label: string; sound: boolean; version: number }
export type TimerOp =
  | { op: 'start'; ms: number; label?: string; sound?: boolean }
  | { op: 'pause' } | { op: 'resume' } | { op: 'reset' }
  | { op: 'extend'; ms: number }
  | { op: 'settings'; label?: string; sound?: boolean }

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
