// The order of one box opening, without React, so every path is tested (tests/loot-flow.test.ts).
// The server decides and records the item (engine.openBox); this only decides what is on screen and when.
export type Stage = 'opening' | 'retrieving' | 'signal' | 'reveal'
export type Answer<T> = { ok: true; data: T } | { ok: false; error: string }
export type Outcome<T> = { kind: 'revealed'; data: T; skipped: boolean } | { kind: 'refused'; error: string } | { kind: 'lost' }

/** One Skip button for the whole opening: it ends the current pause and every later one. Pressing it again does nothing. */
export function createSkip() {
  let skipped = false
  const waiting = new Set<() => void>()
  return {
    get skipped() { return skipped },
    skip() { if (skipped) return; skipped = true; for (const w of [...waiting]) w() },
    pause(ms: number) {
      return new Promise<void>(res => {
        if (skipped || ms <= 0) return res()
        const done = () => { clearTimeout(t); waiting.delete(done); res() }
        const t = setTimeout(done, ms)
        waiting.add(done)
      })
    },
  }
}
export type Skip = ReturnType<typeof createSkip>

/** Longest wait for the server. The box is safe after that: the server never rolls the same box twice. */
export const ANSWER_LIMIT_MS = 20000

export async function openingFlow<T extends { alreadyOpened: boolean }>(o: {
  request: () => Promise<Answer<T>>
  openMs: number
  /** Extra suspense for this result, in ms (0 = none). */
  signalMs: (data: T) => number
  show: (stage: Stage, data: T | null) => void
  skip: Skip
  limitMs?: number
}): Promise<Outcome<T>> {
  let answered = false, limit: ReturnType<typeof setTimeout> | undefined
  o.show('opening', null)
  // A dropped connection (rejected request) or no answer at all must end the opening, never leave it on screen.
  const answer = Promise.race([
    Promise.resolve().then(o.request).catch(() => null),
    new Promise<null>(res => { limit = setTimeout(() => res(null), o.limitMs ?? ANSWER_LIMIT_MS) }),
  ]).then(r => { answered = true; clearTimeout(limit); return r })
  await o.skip.pause(o.openMs)
  if (!answered) o.show('retrieving', null) // skipped (or slow network): no animation, just the wait
  const r = await answer
  if (!r) return { kind: 'lost' }
  if (!r.ok) return { kind: 'refused', error: r.error }
  const ms = r.data.alreadyOpened ? 0 : o.signalMs(r.data)
  if (ms > 0 && !o.skip.skipped) { o.show('signal', r.data); await o.skip.pause(ms) }
  o.show('reveal', r.data)
  return { kind: 'revealed', data: r.data, skipped: o.skip.skipped }
}
