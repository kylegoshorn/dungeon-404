// Which pictures of a character are visible while others are still on their way. Pure and client-safe, so tests check it without a
// browser. components/character-stage.tsx only draws the result.
//
// Fitted equipment is several pictures: the character without a cap, the hat, the two sides of a cape. They appear together or not at
// all. Until the last one is here, the character keeps what it wore before, or its normal portrait. So nobody sees a head without its
// cap, a hat without a head, or half a cape. A character without fitted equipment never waits.
import type { Placed } from './compose.ts'

/** One complete set of pictures. `file` is what is loaded: the original, or its small copy. */
export type Outfit = { /** Which character, and where it stands. */ at: string; portrait?: string; /** The original of `portrait`. */ full?: string; worn: (Placed & { file: string })[] }
export const filesOf = (o: Outfit) => [o.portrait, ...o.worn.map(w => w.file)].filter((f): f is string => !!f)
export const sameOutfit = (a: Outfit | null, b: Outfit) => !!a && a.at === b.at && filesOf(a).join() === filesOf(b).join()

/** next: what the character should wear. shown: the last complete set, or null. ready: files that are loaded and decoded. standIn: the normal portrait. */
export function visibleOutfit(next: Outfit, shown: Outfit | null, ready: readonly string[], standIn: string | undefined): { now: Outfit; /** Equipment is or was involved, so pictures wait for each other. */ waits: boolean; complete: boolean } {
  const waits = !!next.worn.length || !!shown, complete = !waits || filesOf(next).every(f => ready.includes(f))
  return { waits, complete, now: complete ? next : shown?.at === next.at ? shown : { at: next.at, portrait: standIn, full: standIn, worn: [] } }
}
