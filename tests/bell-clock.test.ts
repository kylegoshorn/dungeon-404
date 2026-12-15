// Sprint 19 · Bell Work clock wording for the projector and teacher pages (server-authoritative windows).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bellClock } from '../src/lib/bell-work/clock.ts'
import { defaultSchedule, sessionWindow } from '../src/lib/bell-work/schedule.ts'

test('Bell Work clock: waiting, open, late window, closed — for standard, Wednesday and delay days', () => {
  const c = defaultSchedule('8th', 1)!
  for (const [day, type] of [['2027-01-11', 'standard'], ['2027-01-13', 'wednesday'], ['2027-01-14', 'delay']] as const) {
    const w = sessionWindow(type === 'delay' ? { ...c, overrides: { [day]: 'delay' } } : c, day)
    assert.equal(w.type, type)
    const [o, d, e] = [w.opensAt.getTime(), w.deadline.getTime(), w.closesAt.getTime()]
    assert.equal(d - o, 18 * 60_000) // opens 15 min before the bell; due 3 min after it
    assert.equal(bellClock(o - 61_000, d, o, e).state, 'waiting')
    const open = bellClock(o, d, o, e); assert.equal(open.state, 'open'); assert.equal(open.text, '18:00 until on-time cutoff')
    assert.equal(bellClock(d - 1, d, o, e).state, 'open')
    const late = bellClock(d, d, o, e); assert.equal(late.state, 'late'); assert.match(late.detail, /Late answers accepted until \d+:\d\d (AM|PM)/)
    assert.equal(bellClock(e, d, o, e).state, 'closed')
  }
  // Without window details (older callers) it still reports the cutoff.
  assert.equal(bellClock(10, 5).text, 'On-time cutoff passed')
  // Sixth grade has no invented class times: there is no default schedule to open written Bell Work.
  assert.equal(defaultSchedule('6th', 5), null)
})
