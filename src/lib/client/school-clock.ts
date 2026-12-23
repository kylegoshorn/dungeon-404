// One browser clock for everything that shows school time. Server pages pass the instant they were rendered
// (serverNow); this counts on from there, so a wrong device clock, or a rehearsal set to another day, never shows.
// While a rehearsal clock is paused (local sandbox only) time stands still here too.
let paused = false, rehearsal: { now: number; at: number; epoch: number } | null = null
/** Called only by the rehearsal banner, which exists only in the local sandbox. */
export function setRehearsalNow(s: { now: number; paused: boolean; epoch: number }) {
  if (rehearsal && s.epoch < rehearsal.epoch) return false // an answer from before the last change
  paused = s.paused; rehearsal = { now: s.now, at: Date.now(), epoch: s.epoch }
  return true
}
/** Milliseconds of school time since `clientAt` (a Date.now() reading). */
export const sinceClient = (clientAt: number, clientNow = Date.now()) => paused ? 0 : Math.max(0, clientNow - clientAt)
/** A reader for "school time now", anchored to one server instant. */
export function schoolClock(serverNow: string | number) {
  const base = typeof serverNow === 'number' ? serverNow : Date.parse(serverNow), at = Date.now()
  return () => base + sinceClient(at)
}
/** Fired when the rehearsal clock changes, so pages ask the server again instead of waiting for their next poll. */
export const CLOCK_CHANGED = 'd404:clock-changed'
/** "Now" for timers that live only in this browser: the device clock, or the simulated clock during a rehearsal. */
export const deviceNow = () => rehearsal ? rehearsal.now + sinceClient(rehearsal.at) : Date.now()
