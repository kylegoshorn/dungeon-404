// Sprint 18 · Independent pacing per class period. Pure scheduling logic (no database), so it is easy to test
// and every change can be previewed before it is applied.
//
// Rules:
//  • Completed, skipped and published entries are history: their date and status never change.
//  • Nothing is completed automatically because a date passed; a teacher marks it.
//  • A change re-lays only the entries after the point of change, onto the class's instructional dates
//    (quarter weekdays minus quarter days off minus this class's own closures). Earlier entries keep their dates.
//  • An entry that no longer fits before the quarter ends keeps its place in the sequence with no date
//    ("overflow") and a warning. Curriculum is never deleted.
export type PacingKind = 'lesson' | 'makeup' | 'boss' | 'project' | 'flex' | 'activity' | 'review'
export type Entry = {
  id: string; itemId: string | null; kind: PacingKind; origin: 'curriculum' | 'inserted' | 'repeat'; label: string
  position: number; plannedDate: string | null; sameDay: boolean; status: 'planned' | 'completed' | 'skipped'
  completedOn: string | null; publishedAt: string | null
}
export const frozen = (e: Entry) => e.status !== 'planned' || Boolean(e.publishedAt)

/** Place `entries` (already in sequence order) from index `from` onward onto `dates`. Returns new dates by id. */
export function relay(entries: Entry[], from: number, dates: string[], requested: Record<string, string> = {}): Map<string, string | null> {
  const out = new Map<string, string | null>(entries.map(e => [e.id, e.plannedDate]))
  const pinned = new Set(entries.filter(e => frozen(e) && e.status !== 'skipped' && e.plannedDate).map(e => e.plannedDate!))
  // The cursor is the last date used before the point of change.
  let cursor: string | null = null
  for (let i = from - 1; i >= 0; i--) { const e = entries[i]; if (e.status !== 'skipped' && out.get(e.id)) { cursor = out.get(e.id)!; break } }
  let prevDate: string | null = cursor
  for (let i = from; i < entries.length; i++) {
    const e = entries[i]
    if (e.status === 'skipped') continue
    if (frozen(e)) { if (e.plannedDate) { cursor = e.plannedDate > (cursor ?? '') ? e.plannedDate : cursor; prevDate = e.plannedDate } continue }
    if (e.sameDay && prevDate) { out.set(e.id, prevDate); continue }
    const want = requested[e.id]
    const next: string | undefined = dates.find(d => (cursor == null || d > cursor) && !pinned.has(d) && (!want || d >= want))
    out.set(e.id, next ?? null)
    if (next) { cursor = next; prevDate = next } else prevDate = null
  }
  return out
}

export type Change = { id: string; label: string; before: string | null; after: string | null }
export type Preview = { entries: Entry[]; changes: Change[]; overflow: Entry[]; warnings: string[] }
const describe = (e: Entry) => e.label || e.kind
export function finish(before: Entry[], after: Entry[], dates: string[]): Preview {
  const old = new Map(before.map(e => [e.id, e.plannedDate]))
  const changes = after.filter(e => old.has(e.id) ? old.get(e.id) !== e.plannedDate : true).map(e => ({ id: e.id, label: describe(e), before: old.get(e.id) ?? null, after: e.plannedDate }))
  const overflow = after.filter(e => e.status === 'planned' && !e.publishedAt && !e.plannedDate)
  const warnings: string[] = []
  if (overflow.length) warnings.push(`${overflow.length} planned ${overflow.length === 1 ? 'entry no longer fits' : 'entries no longer fit'} before the quarter ends. Nothing was removed; convert flex or optional days, or skip deliberately.`)
  const last = dates.at(-1)
  for (const e of after) if (e.plannedDate && last && e.plannedDate > last) warnings.push(`${describe(e)} is after the quarter ends.`)
  return { entries: after, changes, overflow, warnings }
}
const ordered = (entries: Entry[]) => [...entries].sort((a, b) => a.position - b.position)
const renumber = (entries: Entry[]) => entries.map((e, i) => ({ ...e, position: i + 1 }))
function apply(entries: Entry[], from: number, dates: string[], requested?: Record<string, string>) {
  const dated = relay(entries, from, dates, requested)
  return entries.map(e => ({ ...e, plannedDate: dated.get(e.id) ?? null }))
}
const find = (entries: Entry[], id: string) => {
  const i = entries.findIndex(e => e.id === id)
  if (i < 0) throw Error('That pacing entry is not in this class plan.')
  return i
}
const guard = (e: Entry, what: string) => { if (frozen(e)) throw Error(`${describe(e)} is ${e.status === 'planned' ? 'published' : e.status}; history cannot be ${what}.`) }

export type Op =
  | { op: 'complete'; id: string; on: string }
  | { op: 'repeat'; id: string; newId: string }
  | { op: 'postpone'; id: string }
  | { op: 'skip'; id: string }
  | { op: 'insert'; afterId: string | null; kind: 'flex' | 'makeup' | 'review'; label: string; newId: string }
  | { op: 'move'; id: string; to: string }
  | { op: 'to-flex'; id: string }
  | { op: 'closure'; date: string }
  | { op: 'reorder'; order: string[]; /** The days of the listed entries, when several classes share them. */ days?: (string | null)[] }

/** Index of the first entry that may be reordered: everything after the last completed, skipped or published entry. */
export function movableFrom(entries: Entry[]) {
  const o = ordered(entries)
  let last = -1
  o.forEach((e, i) => { if (frozen(e)) last = i })
  return last + 1
}

/** Compute the plan after `op`, without saving anything. */
export function previewOp(input: Entry[], dates: string[], op: Op): Preview {
  const before = ordered(input)
  let after = before.map(e => ({ ...e }))
  switch (op.op) {
    case 'complete': {
      const i = find(after, op.id), e = after[i]
      if (e.status !== 'planned') throw Error(`${describe(e)} is already ${e.status}.`)
      after[i] = { ...e, status: 'completed', completedOn: op.on }
      break
    }
    case 'repeat': {
      const i = find(after, op.id), e = after[i]
      const copy: Entry = { ...e, id: op.newId, origin: 'repeat', label: `Repeat: ${describe(e)}`, status: 'planned', completedOn: null, publishedAt: null, sameDay: false, plannedDate: null }
      after.splice(i + 1, 0, copy)
      after = apply(renumber(after), i + 1, dates)
      break
    }
    case 'postpone': {
      const i = find(after, op.id), e = after[i]
      guard(e, 'postponed')
      if (!e.plannedDate) throw Error('This entry has no date to postpone.')
      const next = dates.find(d => d > e.plannedDate!)
      after = apply(after, i, dates, next ? { [e.id]: next } : {})
      break
    }
    case 'skip': {
      const i = find(after, op.id), e = after[i]
      guard(e, 'skipped')
      after[i] = { ...e, status: 'skipped' }
      after = apply(after, i, dates)
      break
    }
    case 'insert': {
      const i = op.afterId ? find(after, op.afterId) + 1 : 0
      const e: Entry = { id: op.newId, itemId: null, kind: op.kind, origin: 'inserted', label: op.label || ({ flex: 'Flex day', makeup: 'Makeup day', review: 'Review day' })[op.kind], position: 0, plannedDate: null, sameDay: false, status: 'planned', completedOn: null, publishedAt: null }
      after.splice(i, 0, e)
      after = apply(renumber(after), i, dates)
      break
    }
    case 'move': {
      const i = find(after, op.id), e = after[i]
      guard(e, 'moved')
      if (!dates.includes(op.to)) throw Error(`${op.to} is not an instructional day for this class.`)
      after.splice(i, 1)
      // Moving later: it goes after everything already on or before the target date; moving earlier: before it.
      const later = e.plannedDate != null && op.to > e.plannedDate
      let j = after.findIndex(x => x.status !== 'skipped' && x.plannedDate != null && (later ? x.plannedDate > op.to : x.plannedDate >= op.to))
      if (j < 0) j = after.length
      const taken = after.find(x => frozen(x) && x.status !== 'skipped' && x.plannedDate === op.to)
      if (taken) throw Error(`${op.to} already holds ${describe(taken)}, which is ${taken.status === 'planned' ? 'published' : taken.status}.`)
      after.splice(j, 0, { ...e, sameDay: false })
      after = renumber(after)
      after = apply(after, Math.min(i, j), dates, { [e.id]: op.to })
      break
    }
    case 'to-flex': {
      const i = find(after, op.id), e = after[i]
      guard(e, 'converted')
      after[i] = { ...e, kind: 'flex', label: `Flex day (was: ${describe(e)})` }
      break
    }
    case 'reorder': {
      // Only the upcoming part of the sequence (after the last taught, skipped or published entry) can be reordered.
      // Entry identities never change: Bell Work, CFU links, resources, notes and history stay attached.
      const start = movableFrom(after), tail = after.slice(start)
      const ids = new Set(tail.map(e => e.id))
      if (op.order.length !== tail.length || new Set(op.order).size !== op.order.length || op.order.some(id => !ids.has(id)))
        throw Error('Only upcoming lessons can be reordered, and every upcoming lesson must be listed once. Refresh and try again.')
      const byId = new Map(tail.map(e => [e.id, e]))
      const next = op.order.map((id, k) => { const e = byId.get(id)!; return k > 0 && tail[k - 1]?.id === op.order[k - 1] && tail[k]?.id === id ? e : { ...e, sameDay: false } })
      const first = next.findIndex((e, k) => e.id !== tail[k].id)
      after = renumber([...after.slice(0, start), ...next])
      if (op.days) { const day = new Map(op.order.map((id, k) => [id, op.days![k]])); after = after.map(e => (day.has(e.id) ? { ...e, plannedDate: day.get(e.id)! } : e)) }
      else if (first >= 0) after = apply(after, start + first, dates)
      break
    }
    case 'closure': {
      // A closure shifts every planned entry on or after that date by one instructional day.
      const i = after.findIndex(x => x.status === 'planned' && !x.publishedAt && x.plannedDate != null && x.plannedDate >= op.date)
      if (i >= 0) after = apply(after, i, dates, { [after[i].id]: after[i].plannedDate! })
      break
    }
  }
  return finish(before, renumber(after), dates)
}

/** Where a class is: the entry for `today`, the ones around it, and how far ahead or behind it runs. */
export function standing(input: Entry[], today: string) {
  const entries = ordered(input).filter(e => e.status !== 'skipped')
  const todays = entries.filter(e => e.plannedDate === today)
  const past = entries.filter(e => e.plannedDate && e.plannedDate < today)
  const behind = past.filter(e => e.status === 'planned')
  const ahead = entries.filter(e => e.status === 'completed' && e.plannedDate && e.plannedDate > today)
  const nextIdx = entries.findIndex(e => e.plannedDate != null && e.plannedDate > today)
  const prev = [...past].reverse()[0] ?? null
  const upcoming = entries.filter(e => e.plannedDate != null && e.plannedDate > today).slice(0, 5)
  return { today: todays, previous: prev, next: nextIdx >= 0 ? entries[nextIdx] : null, upcoming, behind: behind.length, ahead: ahead.length }
}
