// QA ONLY: start the local fictional server at a chosen instant (FAKE_NOW, ISO) while the clock keeps running, so
// schedule-dependent behaviour (automatic class selection) can be checked in a browser. Refuses to load unless this
// is the local demo with no hosted database configured.
if (process.env.FAKE_NOW) {
  if (process.env.DATABASE_URL || process.env.DEMO_MODE !== 'true' || process.env.VERCEL) throw Error('clock-shift is for the local fictional demo only')
  const target = Date.parse(process.env.FAKE_NOW); if (!Number.isFinite(target)) throw Error('FAKE_NOW must be an ISO instant')
  const offset = target - Date.now(), Real = Date
  class Shifted extends Real { constructor(...a) { if (a.length === 0) super(Real.now() + offset); else super(...a) } static now() { return Real.now() + offset } static parse(s) { return Real.parse(s) } static UTC(...a) { return Real.UTC(...a) } }
  globalThis.Date = Shifted
}
