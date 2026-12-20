/** Clear a draft only after the server confirms a successful save. */
export async function submitWithDraft<T extends {ok:boolean}>(send:()=>Promise<T>, clear:()=>void):Promise<T | null> {
  try {
    const result = await send()
    if (result.ok) { try { clear() } catch {} }
    return result
  } catch { return null }
}
