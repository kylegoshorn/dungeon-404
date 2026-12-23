// What the student's Live Checkpoint overlay shows. Pure, so the rules (when it may cover the page, when it must let go) are tested.
export type OverlayBoard = { id: string; status: string; round: number; attempt: number }
export type OverlayItem = { board: OverlayBoard; own: { attempt: number } | null }
export type OverlayView =
  | { kind: 'hidden' }
  | { kind: 'waiting'; id: string }        // chosen by the teacher, not launched: prompt only
  | { kind: 'answer'; index: number }      // open and unanswered: covers the page, no dismiss control
  | { kind: 'done'; reason: 'answered' | 'expired' | 'cancelled' } // finished: always has a way back
  | { kind: 'offline' }                    // cannot reach the school server and the time is up: lets go

export const boardKey = (b: OverlayBoard) => `${b.id}:${b.round}:${b.attempt}`
export const answered = (i: OverlayItem) => i.own?.attempt === i.board.attempt
export function overlayView(s: { items: OverlayItem[]; waitingId: string | null; minimized: string | null; facing: string | null; pick?: number; lostAndExpired?: boolean }): OverlayView {
  const open = s.items.map((item, index) => ({ item, index })).filter(x => x.item.board.status === 'open' && !answered(x.item))
  if (open.length) {
    if (s.lostAndExpired) return { kind: 'offline' }
    return { kind: 'answer', index: (open.find(x => x.index === s.pick) ?? open[0]).index }
  }
  // `facing` is the question this device was just answering. It ends in words, then the student returns to their page.
  if (s.facing) {
    const last = s.items.find(i => boardKey(i.board) === s.facing)
    return { kind: 'done', reason: !last ? 'cancelled' : answered(last) ? 'answered' : 'expired' }
  }
  if (s.waitingId && s.waitingId !== s.minimized) return { kind: 'waiting', id: s.waitingId }
  return { kind: 'hidden' }
}
