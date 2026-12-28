// Curriculum Pacing Calendar · pure rules (no database). Two things the class plan rules (pacing-model.ts) do not cover:
// moving lessons on a calendar without disturbing the others, and an honest answer to "are we ahead or behind?".
//
//  • The class plan (pacing_entries) stays the only order and the only dates. Nothing here is a second curriculum.
//  • Completed, skipped and prepared lessons are history: they never move, and nothing moves onto their day.
//  • Lessons that share a day move together. Days the teacher left open stay open unless a push needs them.
import { finish, frozen, type Entry, type PacingKind, type Preview } from './pacing-model.ts'

/** Lessons taught on one day (usually one). */
export type Block = { ids: string[]; date: string | null; fixed: boolean }
export const live = (entries: Entry[]) => [...entries].sort((a, b) => a.position - b.position).filter(e => e.status !== 'skipped')
export function blocks(entries: Entry[]): Block[] {
  const out: Block[] = []
  for (const e of live(entries)) {
    const last = out[out.length - 1]
    if (last && e.plannedDate && last.date === e.plannedDate) { last.ids.push(e.id); last.fixed ||= frozen(e) }
    else out.push({ ids: [e.id], date: e.plannedDate, fixed: frozen(e) })
  }
  return out
}

export type BoardOp =
  | { op: 'place'; id: string; to: string }
  | { op: 'swap'; id: string; with: string }
  | { op: 'insert'; id: string; to: string }
  | { op: 'delay'; id: string; to: string }
  /** Teach the lesson on a makeup, flex or review day, which then leaves the plan (skipped, not deleted). */
  | { op: 'use'; id: string; to: string }
  | { op: 'repeat'; id: string; to: string; newId: string }
  | { op: 'add'; kind: 'makeup' | 'review' | 'flex'; label: string; to: string; newId: string }
  | { op: 'skip'; id: string; close: boolean }

const name = (e: Entry) => e.label || e.kind
const ADDED: Record<'makeup' | 'review' | 'flex', string> = { makeup: 'Makeup day', review: 'Review day', flex: 'Flex day' }

/** The plan after one change on the calendar, without saving anything. `dates` are the class's school days. */
export function boardOp(input: Entry[], dates: string[], today: string, op: BoardOp): Preview {
  const before = [...input].sort((a, b) => a.position - b.position), byId = new Map(before.map(e => [e.id, e]))
  const all = blocks(before), blockOf = (id: string) => {
    const b = all.find(x => x.ids.includes(id))
    if (!b) throw Error('That lesson is not in this plan any more. Reload the calendar.')
    return b
  }
  const dateOf = new Map<Block, string | null>(all.map(b => [b, b.date]))
  const at = (d: string) => all.find(b => dateOf.get(b) === d)
  const day = (d: string) => {
    if (d < today) throw Error('Past days are teaching history. Choose today or a later day.')
    if (!dates.includes(d)) throw Error('There is no school for this grade on that day.')
    return d
  }
  const free = (b: Block, what: string) => {
    if (!b.fixed) return b
    const e = b.ids.map(id => byId.get(id)!).find(frozen)!
    throw Error(`${name(e)} is ${e.status === 'planned' ? 'already prepared for class' : e.status} and cannot be ${what}. Use Teach again for another day.`)
  }
  /** Put `b` on `d`; a lesson already there goes to the next school day, and so on until an open day takes the last one. */
  const push = (b: Block, d: string) => {
    let moving: Block | null = b, to: string | undefined = d
    while (moving) {
      const taken: Block | undefined = to ? all.find(x => x !== moving && dateOf.get(x) === to) : undefined
      if (taken?.fixed) { to = dates.find(x => x > to!); continue }
      dateOf.set(moving, to ?? null)
      moving = to ? taken ?? null : null
      if (moving) to = dates.find(x => x > to!)
    }
  }
  const landing = (d: string) => { const b = at(day(d)); if (b?.fixed) free(b, 'moved'); return b }
  let after = before.map(e => ({ ...e }))
  const add = (e: Entry) => { after.push(e); byId.set(e.id, e); const b: Block = { ids: [e.id], date: null, fixed: false }; all.push(b); dateOf.set(b, null); return b }

  switch (op.op) {
    case 'place': {
      const b = free(blockOf(op.id), 'moved'), there = landing(op.to)
      if (there === b) throw Error('That lesson is already on this day.')
      if (there) throw Error('That day already has a lesson. Choose what should happen to it.')
      dateOf.set(b, op.to); break
    }
    case 'swap': {
      const a = free(blockOf(op.id), 'moved'), b = free(blockOf(op.with), 'moved')
      if (a === b) throw Error('Choose two different lessons to swap.')
      if (!a.date || !b.date || a.date < today || b.date < today) throw Error('Only two upcoming lessons with a date can be swapped.')
      dateOf.set(a, b.date); dateOf.set(b, a.date); break
    }
    case 'insert': {
      const b = free(blockOf(op.id), 'moved'), there = landing(op.to)
      if (there === b) throw Error('That lesson is already on this day.')
      if (there && b.date && b.date >= today && b.date < op.to) {
        // Later: the lessons in between each move one place earlier, into the day this lesson leaves.
        let slot = b.date
        for (const x of all.filter(x => x !== b && !x.fixed && x.date && x.date > b.date! && x.date <= op.to).sort((p, q) => p.date!.localeCompare(q.date!))) { dateOf.set(x, slot); slot = x.date! }
        dateOf.set(b, op.to)
      } else { dateOf.set(b, null); push(b, op.to) }
      break
    }
    case 'use': {
      const b = free(blockOf(op.id), 'moved'), there = landing(op.to)
      if (there === b) throw Error('That lesson is already on this day.')
      if (!there || !there.ids.every(id => ROOM.includes(byId.get(id)!.kind))) throw Error('That day is not a makeup, flex or review day.')
      const room = new Set(there.ids)
      after = after.map(x => (room.has(x.id) ? { ...x, status: 'skipped' } : x)); there.ids = []; dateOf.set(there, null); dateOf.set(b, op.to)
      break
    }
    case 'delay': {
      const b = free(blockOf(op.id), 'moved'), i = all.indexOf(b)
      day(op.to)
      if (b.date && op.to <= b.date) throw Error('Choose a later day to move this lesson and everything after it.')
      // The order stays the same. A later lesson only moves when the one before it needs its day.
      let cursor = ''
      const held = new Set(all.filter(x => x.fixed && x.date).map(x => x.date!))
      for (const x of all.slice(i)) {
        if (x.fixed) continue
        if (x !== b && !x.date) continue
        const from = x === b ? op.to : x.date!, next = dates.find(d => d > cursor && d >= from && d >= today && !held.has(d))
        dateOf.set(x, next ?? null); cursor = next ?? '9999'
      }
      break
    }
    case 'repeat': {
      const e = byId.get(op.id)
      if (!e) throw Error('That lesson is not in this plan any more. Reload the calendar.')
      landing(op.to)
      push(add({ ...e, id: op.newId, origin: 'repeat', label: `Repeat: ${name(e).replace(/^Repeat: /, '')}`, position: before.length + 1, status: 'planned', completedOn: null, publishedAt: null, sameDay: false, plannedDate: null }), op.to)
      break
    }
    case 'add': {
      landing(op.to)
      push(add({ id: op.newId, itemId: null, kind: op.kind, origin: 'inserted', label: op.label || ADDED[op.kind], position: before.length + 1, plannedDate: null, sameDay: false, status: 'planned', completedOn: null, publishedAt: null }), op.to)
      break
    }
    case 'skip': {
      const e = byId.get(op.id)
      if (!e || e.status === 'skipped') throw Error('That lesson is not in this plan any more. Reload the calendar.')
      if (frozen(e)) throw Error(`${name(e)} is ${e.status === 'planned' ? 'already prepared for class' : e.status} and cannot be skipped.`)
      const b = blockOf(op.id)
      after = after.map(x => (x.id === op.id ? { ...x, status: 'skipped' } : x))
      b.ids = b.ids.filter(id => id !== op.id)
      if (op.close && !b.ids.length && b.date && b.date >= today) {
        // Later lessons each move up one place, up to the next open day. Days left open further on stay open.
        let slot = b.date
        for (const d of dates.filter(d => d > b.date!)) { const x = all.find(x => x !== b && x.date === d); if (!x) break; if (x.fixed) continue; dateOf.set(x, slot); slot = d }
      }
      break
    }
  }
  const dated = new Map<string, string | null>()
  for (const b of all) for (const id of b.ids) dated.set(id, dateOf.get(b) ?? null)
  after = after.map(e => (dated.has(e.id) ? { ...e, plannedDate: dated.get(e.id)! } : e))
  return finish(before, inDateOrder(after), dates)
}

/** Positions follow the dates; entries without a date (and skipped ones) keep their place after the lesson before them. */
export function inDateOrder(entries: Entry[]): Entry[] {
  let carry = ''
  const keyed = [...entries].sort((a, b) => a.position - b.position).map((e, i) => { const key = e.plannedDate ?? carry; if (e.plannedDate) carry = e.plannedDate; return { e, i, key } })
  let prev: string | null = null
  return keyed.sort((a, b) => a.key.localeCompare(b.key) || a.i - b.i).map(({ e }, i) => {
    const sameDay = e.sameDay && (e.status === 'skipped' || (e.plannedDate != null && e.plannedDate === prev))
    if (e.status !== 'skipped') prev = e.plannedDate
    return { ...e, sameDay, position: i + 1 }
  })
}

// ---------------------------------------------------------------- ahead or behind

/** Makeup, review and flex days are breathing room: they are planned and shown, but they are not lessons to keep up with. */
export const ROOM: PacingKind[] = ['makeup', 'flex', 'review']
const lesson = (e: Entry) => e.origin === 'curriculum' && !ROOM.includes(e.kind)

/**
 * The original plan on today's school calendar: every original teaching day in its original order, on the first school day
 * that is not earlier than its original date and not used by the day before it. A closed day moves the original plan with
 * it, so a closure is never counted as falling behind.
 */
export function originalOnCalendar(original: { id: string; date: string | null }[], dates: string[]): Map<string, string | null> {
  const out = new Map<string, string | null>(original.map(o => [o.id, null])), days = [...new Set(original.map(o => o.date).filter((d): d is string => Boolean(d)))].sort()
  let cursor = ''
  for (const d of days) {
    const next = dates.find(x => x > cursor && x >= d) ?? null
    for (const o of original) if (o.date === d) out.set(o.id, next)
    cursor = next ?? '9999'
  }
  return out
}

export type Pace = {
  /** Lessons (without makeup, review and flex days) in the plan, skipped ones not counted. */
  total: number; completed: number; remaining: number; skipped: number
  /** Lessons the original plan expects before today, and up to and including today, on the current school calendar. */
  expectedBefore: number; expected: number
  /** Positive: ahead. Negative: behind. Zero: on pace. Today's lesson never counts as late. */
  difference: number
  /** School days the original plan lost to the calendar so far, and in the whole quarter. */
  closedSoFar: number; closed: number
  /** When the last lesson was planned originally, is scheduled now, and will be reached if every coming lesson day is used. */
  originalFinish: string | null; scheduledFinish: string | null; projectedFinish: string | null
  /** Lessons that no longer fit in the quarter when taught one school day at a time. */
  unfit: number
}
/** `original` gives each curriculum entry's date in the pacing guide; `dates` are this class's school days. */
export function pace(entries: Entry[], original: Map<string, string | null>, dates: string[], today: string): Pace {
  const list = live(entries), mine = list.filter(lesson), all = entries.filter(e => e.origin === 'curriculum').sort((a, b) => a.position - b.position)
  const due = originalOnCalendar(all.map(e => ({ id: e.id, date: original.get(e.id) ?? null })), dates)
  const dated = mine.filter(e => original.get(e.id))
  const completed = mine.filter(e => e.status === 'completed').length
  const upTo = (f: (d: string) => boolean) => dated.filter(e => { const d = due.get(e.id); return d != null && f(d) }).length
  const expectedBefore = upTo(d => d < today), expected = upTo(d => d <= today)
  const difference = completed < expectedBefore ? completed - expectedBefore : completed > expected ? completed - expected : 0
  const guideDays = [...new Set(all.map(e => original.get(e.id)).filter((d): d is string => Boolean(d)))], open = new Set(dates)
  // The next lessons one after another: never before today, never earlier than scheduled; makeup and flex days may be used.
  let cursor = '', last: string | null = null, unfit = 0, shared: { was: string | null; now: string | null } | null = null
  for (const e of mine.filter(e => e.status === 'planned')) {
    if (shared && e.plannedDate && shared.was === e.plannedDate) { if (!shared.now) unfit++; continue }
    const want = e.plannedDate && e.plannedDate > today ? e.plannedDate : today, now = dates.find(d => d > cursor && d >= want) ?? null
    shared = { was: e.plannedDate, now }
    if (now) { cursor = now; last = now } else { cursor = '9999'; unfit++ }
  }
  const latest = (xs: (string | null | undefined)[]) => xs.filter((d): d is string => Boolean(d)).sort().at(-1) ?? null
  return {
    total: mine.length, completed, remaining: mine.length - completed, skipped: entries.filter(e => e.status === 'skipped' && lesson(e)).length, expectedBefore, expected, difference,
    closedSoFar: guideDays.filter(d => !open.has(d) && d <= today).length, closed: guideDays.filter(d => !open.has(d)).length,
    originalFinish: latest(dated.map(e => original.get(e.id))), scheduledFinish: latest(mine.map(e => e.plannedDate)),
    projectedFinish: last ?? latest(mine.map(e => e.completedOn ?? e.plannedDate)), unfit,
  }
}
export const paceText = (p: Pick<Pace, 'difference'>) => (p.difference === 0 ? 'On pace' : `${Math.abs(p.difference)} ${Math.abs(p.difference) === 1 ? 'lesson' : 'lessons'} ${p.difference > 0 ? 'ahead' : 'behind'}`)
