'use client'
// Free-tier friendly polling (Vercel Hobby counts every request). One request at a time; the delay is
// re-read after each poll so callers can slow down when nothing is happening; polling stops while the
// tab is hidden (a Chromebook tab in the background costs nothing) and runs immediately when it returns.
// `wake` event names let another component ask for an immediate poll (e.g. the H.A.L.L. feed noticing a
// Live Checkpoint). Clocks and countdowns stay client-side and never poll.
import { useEffect, useRef } from 'react'

export type PollDelay = number | (() => number)

export function usePoll(fn: () => unknown | Promise<unknown>, delay: PollDelay, opts: { wake?: string; enabled?: boolean; immediate?: boolean } = {}) {
  const fnRef = useRef(fn), delayRef = useRef(delay)
  fnRef.current = fn; delayRef.current = delay
  const enabled = opts.enabled ?? true, wake = opts.wake, immediate = opts.immediate ?? true
  useEffect(() => {
    if (!enabled) return
    let alive = true, busy = false, timer: ReturnType<typeof setTimeout> | undefined
    const next = () => { const d = delayRef.current; return typeof d === 'function' ? d() : d }
    const schedule = () => { clearTimeout(timer); if (alive && !document.hidden) timer = setTimeout(run, Math.max(1000, next())) }
    const run = async () => {
      if (!alive || busy) return
      if (document.hidden) return // resumes on visibilitychange
      busy = true; clearTimeout(timer)
      try { await fnRef.current() } catch { /* keep last state; next poll retries */ }
      busy = false
      schedule()
    }
    const onVisible = () => { if (!document.hidden) void run(); else clearTimeout(timer) }
    document.addEventListener('visibilitychange', onVisible)
    const onWake = () => void run()
    if (wake) window.addEventListener(wake, onWake)
    if (immediate) void run(); else schedule()
    return () => { alive = false; clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); if (wake) window.removeEventListener(wake, onWake) }
  }, [enabled, wake, immediate])
}

/** Ask every poller listening for `name` to poll now. */
export function wakePollers(name: string) {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(name))
}

export const CHECKPOINT_WAKE = 'd404:checkpoint'
