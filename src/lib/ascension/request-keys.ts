// Ascension request idempotency (independent review L-1). No server or Next.js imports: used by the student panel
// (client) and by the server's replay check, so both compare payloads the same way.
//
// A request id names ONE intended change: (kind, the progress version it was made against, the canonical payload).
//   * An identical retry (same kind, same version, same payload) reuses the id, so a lost response replayed by the
//     student is applied exactly once (the server replays the recorded result).
//   * A different allocation or evolution choice, or the same choice made again after the version moved (a deliberate
//     second "+1 STR"), gets a NEW id, so it is never mistaken for, or refused as, a reuse of an earlier request.
//   * The version stays in the request, so a change made from stale data is still refused by the server.
import { ATTRIBUTE_KEYS, type Attributes } from './attributes.ts'

export type AscensionRequestKind = 'allocate' | 'appearance'

/** JSON with object keys sorted at every depth; arrays keep their order. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>
    return `{${Object.keys(o).sort().filter(k => o[k] !== undefined).map(k => `${JSON.stringify(k)}:${canonical(o[k])}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

/** The six attributes in a fixed shape (what the server records as the allocation input). */
export const allocationInput = (a: Attributes) => Object.fromEntries(ATTRIBUTE_KEYS.map(k => [k, a[k]])) as Attributes

export function requestSignature(kind: AscensionRequestKind, version: number, input: unknown) {
  return `${kind}|${version}|${canonical(input)}`
}

/**
 * Per-page store of request ids keyed by signature. `keyFor` returns the same id for an identical attempt until
 * `settle` is called after a definitive answer from the server (success or refusal); a lost response (thrown error)
 * keeps the id so pressing the button again replays it safely.
 */
export function createRequestKeys(newId: () => string = () => crypto.randomUUID()) {
  const ids = new Map<string, string>()
  return {
    keyFor(kind: AscensionRequestKind, version: number, input: unknown) {
      const sig = requestSignature(kind, version, input)
      let id = ids.get(sig)
      if (!id) { id = newId(); ids.set(sig, id) }
      return id
    },
    settle(kind: AscensionRequestKind, version: number, input: unknown) { ids.delete(requestSignature(kind, version, input)) },
    get size() { return ids.size },
  }
}
