/** Clear a draft only after the server confirms a successful save. */
export async function submitWithDraft<T extends {ok:boolean}>(send:()=>Promise<T>, clear:()=>void):Promise<T | null> {
  try {
    const result = await send()
    if (result.ok) { try { clear() } catch {} }
    return result
  } catch { return null }
}

/** Shared iPads must not retain another student's drafts after sign-out. */
export function clearBellDrafts(storage: Pick<Storage, 'length' | 'key' | 'removeItem'>): void {
  for (let i = storage.length - 1; i >= 0; i--) {
    const key = storage.key(i)
    if (key?.startsWith('d404:bell-draft:')) storage.removeItem(key)
  }
}

/** Keep edits made while an earlier submission was in flight. */
export function clearSubmittedDraft(storage: Pick<Storage, 'getItem' | 'removeItem'>, key: string, submitted: string): void {
  if (storage.getItem(key) === submitted) storage.removeItem(key)
}
