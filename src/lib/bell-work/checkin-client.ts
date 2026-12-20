/** Keep a single check-in in flight. A failed network request leaves the caller's selection intact. */
export function createCheckinSubmitter<T extends {ok: boolean}>(send: (reason: string) => Promise<T>) {
  let pending = false
  return async (reason: string): Promise<{kind: 'result'; result: T} | {kind: 'network'} | {kind: 'pending'}> => {
    if (pending) return {kind: 'pending'}
    pending = true
    try { return {kind: 'result', result: await send(reason)} }
    catch { return {kind: 'network'} }
    finally { pending = false }
  }
}
