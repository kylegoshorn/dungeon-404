import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSkip, openingFlow, type Answer, type Stage } from '../src/lib/loot/flow.ts'

type D = { alreadyOpened: boolean; item: string }
const later = <T>(ms: number, v: T) => new Promise<T>(r => setTimeout(() => r(v), ms))
function start(o: { answer?: () => Promise<Answer<D>>; openMs?: number; signal?: number; limitMs?: number } = {}) {
  const skip = createSkip(), seen: Stage[] = []; let calls = 0
  const t0 = performance.now()
  const done = openingFlow<D>({ request: () => { calls++; return (o.answer ?? (() => later(5, { ok: true, data: { alreadyOpened: false, item: 'x' } } as Answer<D>)))() }, openMs: o.openMs ?? 30, signalMs: () => o.signal ?? 0, show: s => seen.push(s), skip, limitMs: o.limitMs }).then(r => ({ r, ms: performance.now() - t0 }))
  return { skip, seen, done, calls: () => calls }
}
test('the full animation shows each stage once', async () => {
  const f = start({ signal: 20 }), { r } = await f.done
  assert.deepEqual(f.seen, ['opening', 'signal', 'reveal']); assert.equal(r.kind, 'revealed'); assert.equal(f.calls(), 1)
})
test('Skip shows the item as soon as it is known and drops every later stage, including the signal', async () => {
  const f = start({ openMs: 60000, signal: 60000 }); await later(15, 0); f.skip.skip()
  const { r, ms } = await f.done
  assert.deepEqual(f.seen, ['opening', 'reveal']); assert.ok(r.kind === 'revealed' && r.skipped); assert.ok(ms < 1000)
})
test('Skip before the server answered: the animation ends at once, then the item appears; rapid taps change nothing', async () => {
  const f = start({ openMs: 60000, signal: 60000, answer: () => later(80, { ok: true, data: { alreadyOpened: false, item: 'x' } } as Answer<D>) })
  for (let i = 0; i < 10; i++) f.skip.skip()
  await later(10, 0); assert.deepEqual(f.seen, ['opening', 'retrieving'], 'visible answer to the tap without waiting for the network')
  for (let i = 0; i < 10; i++) f.skip.skip()
  await f.done; assert.deepEqual(f.seen, ['opening', 'retrieving', 'reveal']); assert.equal(f.calls(), 1, 'one request')
})
test('Skip during the signal shows the item at once', async () => {
  const f = start({ openMs: 1, signal: 60000 }); while (!f.seen.includes('signal')) await later(5, 0); f.skip.skip(); await f.done; assert.equal(f.seen.at(-1), 'reveal')
})
test('a dropped connection, a silent server and a refusal all end the opening', async () => {
  assert.deepEqual((await start({ openMs: 1, answer: () => Promise.reject(new Error('Failed to fetch')) }).done).r, { kind: 'lost' })
  assert.deepEqual((await start({ openMs: 1, limitMs: 30, answer: () => new Promise(() => {}) }).done).r, { kind: 'lost' })
  assert.deepEqual((await start({ openMs: 1, answer: async () => ({ ok: false, error: 'Box not found' }) }).done).r, { kind: 'refused', error: 'Box not found' })
})
test('a box that was already opened is shown without suspense', async () => {
  const f = start({ openMs: 1, signal: 60000, answer: async () => ({ ok: true, data: { alreadyOpened: true, item: 'x' } }) }); await f.done
  assert.deepEqual(f.seen.filter(s => s !== 'retrieving'), ['opening', 'reveal'])
})
