// QA / REHEARSAL ONLY: start the local fictional server at a chosen instant (FAKE_NOW, ISO) while the clock keeps
// running, so schedule-dependent behaviour can be checked and rehearsed. Refuses to load unless this is the local
// demo with no hosted database configured. It is a Node preload, never imported by the application, so no build
// contains it. It also installs the control that src/lib/rehearsal/clock.ts uses to move the clock without a restart.
if (process.env.FAKE_NOW) {
  if (process.env.DATABASE_URL || process.env.DEMO_MODE !== 'true' || process.env.VERCEL) throw Error('clock-shift is for the local fictional demo only')
  const target = Date.parse(process.env.FAKE_NOW); if (!Number.isFinite(target)) throw Error('FAKE_NOW must be an ISO instant')
  const Real = Date
  let offset = target - Real.now(), frozen = null, epoch = Real.now() // grows across restarts too, so an open page always recognises the newer state
  const now = () => frozen ?? Real.now() + offset
  class Shifted extends Real { constructor(...a) { if (a.length === 0) super(now()); else super(...a) } static now() { return now() } static parse(s) { return Real.parse(s) } static UTC(...a) { return Real.UTC(...a) } }
  globalThis.Date = Shifted
  globalThis.__d404RehearsalClock = {
    read: () => ({ now: now(), paused: frozen !== null, epoch }),
    set(ms) { if (!Number.isFinite(ms)) throw Error('Not an instant'); if (frozen === null) offset = ms - Real.now(); else frozen = ms; epoch++ },
    pause() { if (frozen === null) { frozen = now(); epoch++ } },
    resume() { if (frozen !== null) { offset = frozen - Real.now(); frozen = null; epoch++ } },
  }
}
