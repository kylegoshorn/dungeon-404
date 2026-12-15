// Sprint 19 · Curriculum re-import reconciliation (pure, no database).
//
// After a revised pacing guide is applied to the curriculum, each class period's pacing plan may no longer match it.
// This module compares one class plan with the grade's curriculum and PROPOSES changes. Nothing is applied here; the
// teacher picks which proposals to accept for each class, previews the result and confirms.
//
// Rules (same as pacing-model.ts):
//  • Completed, skipped and published entries are history. Reconciliation never changes their date, status, label or kind.
//  • Nothing is deleted. A lesson retired from the guide is proposed as "skipped" in a class plan (kept in history).
//  • New lessons are placed in guide order. A new lesson that belongs before the class's current progress is placed
//    next (at the first unpublished position) rather than in the past.
//  • Only planned, unpublished entries after the last history entry are re-dated.
//  • Re-running after applying everything proposes nothing (idempotent).
import { frozen, relay, type Entry, type PacingKind } from './pacing-model.ts'

export type PlanItem = { id: string; sequence: number; kind: PacingKind; dayNumber: number | null; title: string; retired: boolean }
export type ProposalType = 'add' | 'retire' | 'update' | 'reorder'
export type Proposal = { id: string; type: ProposalType; label: string; detail: string; entryId?: string; itemId?: string; note?: string }
export type Reconciliation = {
  proposals: Proposal[]
  /** Planned/unpublished entries whose date would change if every proposal in `accepted` were applied. */
  changes: { id: string; label: string; before: string | null; after: string | null }[]
  entries: Entry[]
  overflow: { id: string; label: string }[]
  /** Future instructional dates with nothing scheduled, and planned flex entries that could absorb a lesson. */
  openDates: string[]
  flexEntries: { id: string; label: string; date: string | null }[]
  historyKept: number
  warnings: string[]
}

export const expectedLabel = (it: Pick<PlanItem, 'dayNumber' | 'title'>) => (it.dayNumber != null ? `Day ${it.dayNumber} · ${it.title}` : it.title)
const ordered = (e: Entry[]) => [...e].sort((a, b) => a.position - b.position)
const renumber = (e: Entry[]) => e.map((x, i) => ({ ...x, position: i + 1 }))

/** Index of the last history entry (completed, skipped-and-dated history, or published). New work goes after it. */
function lastFrozenIndex(entries: Entry[]) {
  let k = -1
  entries.forEach((e, i) => { if (frozen(e) && e.status !== 'skipped') k = i })
  return k
}
/** A curriculum entry and the inserted/repeat entries that follow it travel together. */
function blocks(entries: Entry[], from: number) {
  const out: Entry[][] = []
  for (let i = from; i < entries.length; i++) {
    const e = entries[i]
    if (e.origin === 'curriculum' || !out.length) out.push([e]); else out[out.length - 1].push(e)
  }
  return out
}

export function reconcile(input: Entry[], items: PlanItem[], dates: string[], today: string, accepted: 'all' | Set<string> = 'all'): Reconciliation {
  const take = (id: string) => accepted === 'all' || accepted.has(id)
  const byItem = new Map(items.map(it => [it.id, it]))
  let entries = ordered(input).map(e => ({ ...e }))
  const proposals: Proposal[] = []
  const historyKept = entries.filter(frozen).length
  const warnings: string[] = []
  const firstChange: number[] = []

  // 1. Retired from the guide: still planned here → propose skipping it (kept in history, never deleted).
  for (const e of entries) {
    const it = e.itemId ? byItem.get(e.itemId) : undefined
    if (!it?.retired || e.origin !== 'curriculum' || e.status !== 'planned') continue
    if (frozen(e)) { warnings.push(`${e.label} was retired from the guide but is already published here; its record is kept as it was.`); continue }
    const id = `retire:${e.id}`
    proposals.push({ id, type: 'retire', label: e.label, detail: 'Removed from the revised guide → skip in this class (kept in history)', entryId: e.id, itemId: it.id })
    if (take(id)) e.status = 'skipped'
  }
  // 2. Title, day number or kind changed in the guide → update the planned entry's label/kind.
  for (const e of entries) {
    const it = e.itemId ? byItem.get(e.itemId) : undefined
    if (!it || it.retired || e.origin !== 'curriculum' || frozen(e)) continue
    const label = expectedLabel(it)
    if (e.label === label && e.kind === it.kind) continue
    const id = `update:${e.id}`
    const what = [e.label !== label ? `“${e.label}” → “${label}”` : '', e.kind !== it.kind ? `${e.kind} → ${it.kind}` : ''].filter(Boolean).join(' · ')
    proposals.push({ id, type: 'update', label, detail: what, entryId: e.id, itemId: it.id })
    if (take(id)) { e.label = label; e.kind = it.kind }
  }
  // 3. New in the guide: not in this plan at all → add in guide order.
  const inPlan = new Set(entries.filter(e => e.itemId).map(e => e.itemId!))
  const newItems = items.filter(it => !it.retired && !inPlan.has(it.id)).sort((a, b) => a.sequence - b.sequence)
  for (const it of newItems) {
    const id = `add:${it.id}`
    const label = expectedLabel(it)
    const seqOf = (e: Entry) => (e.itemId ? byItem.get(e.itemId)?.sequence ?? null : null)
    // Anchor: the last curriculum entry earlier in the guide; the new entry goes after that entry's block.
    let anchor = -1
    entries.forEach((e, i) => { const s = seqOf(e); if (e.origin === 'curriculum' && e.status !== 'skipped' && s != null && s < it.sequence) anchor = i })
    let at = anchor + 1
    while (at < entries.length && entries[at].origin !== 'curriculum') at++
    const floor = lastFrozenIndex(entries) + 1
    let note: string | undefined
    if (at < floor) { at = floor; note = 'Earlier in the guide than this class has reached; placed next instead of in the past.' }
    proposals.push({ id, type: 'add', label, detail: `New ${it.kind} in the revised guide${note ? ` · ${note}` : ''}`, itemId: it.id, note })
    if (!take(id)) continue
    const e: Entry = { id: `new:${it.id}`, itemId: it.id, kind: it.kind, origin: 'curriculum', label, position: 0, plannedDate: null, sameDay: false, status: 'planned', completedOn: null, publishedAt: null }
    entries.splice(at, 0, e)
    entries = renumber(entries)
    firstChange.push(at)
  }
  // 4. Upcoming entries out of guide order (the guide moved lessons) → reorder the unpublished future only.
  const floor = lastFrozenIndex(entries) + 1
  const tail = blocks(entries, floor)
  const seq = (b: Entry[]) => (b[0].origin === 'curriculum' && b[0].itemId ? byItem.get(b[0].itemId)?.sequence ?? Infinity : -Infinity)
  const sorted = [...tail].sort((a, b) => seq(a) - seq(b))
  const moved = sorted.filter((b, i) => b !== tail[i])
  if (moved.length) {
    const id = 'reorder'
    proposals.push({ id, type: 'reorder', label: `${moved.length} upcoming ${moved.length === 1 ? 'entry' : 'entries'} out of guide order`, detail: moved.slice(0, 6).map(b => b[0].label).join(' · ') + (moved.length > 6 ? ' …' : '') })
    if (take(id)) { entries = renumber([...entries.slice(0, floor), ...sorted.flat()]); firstChange.push(floor) }
  }
  // Re-date: only from the earliest change, only unpublished planned entries (relay leaves history in place).
  for (const p of proposals) if (p.entryId && take(p.id) && p.type === 'retire') firstChange.push(entries.findIndex(e => e.id === p.entryId))
  const from = firstChange.length ? Math.max(floor, Math.min(...firstChange)) : -1
  if (from >= 0) {
    const dated = relay(entries, from, dates)
    entries = entries.map(e => ({ ...e, plannedDate: e.status === 'skipped' && !frozen(e) ? e.plannedDate : dated.get(e.id) ?? null }))
  }
  const before = new Map(input.map(e => [e.id, e.plannedDate]))
  const changes = entries.filter(e => e.status === 'planned' && !e.publishedAt && (before.has(e.id) ? before.get(e.id) !== e.plannedDate : true))
    .map(e => ({ id: e.id, label: e.label, before: before.get(e.id) ?? null, after: e.plannedDate }))
  const overflow = entries.filter(e => e.status === 'planned' && !e.publishedAt && !e.plannedDate).map(e => ({ id: e.id, label: e.label }))
  const used = new Set(entries.filter(e => e.status !== 'skipped' && e.plannedDate).map(e => e.plannedDate!))
  const openDates = dates.filter(d => d >= today && !used.has(d))
  const flexEntries = entries.filter(e => e.kind === 'flex' && e.status === 'planned' && !e.publishedAt && (!e.plannedDate || e.plannedDate >= today)).map(e => ({ id: e.id, label: e.label, date: e.plannedDate }))
  if (overflow.length) warnings.push(`${overflow.length} planned ${overflow.length === 1 ? 'entry does' : 'entries do'} not fit before the quarter ends.` +
    (flexEntries.length ? ` ${Math.min(flexEntries.length, overflow.length)} could fit by converting planned flex ${flexEntries.length === 1 ? 'day' : 'days'} (${flexEntries.map(f => f.date ?? 'undated').join(', ')}).` : ' No planned flex days are left to absorb them.') +
    ' Nothing was removed.')
  return { proposals, changes, entries, overflow, openDates, flexEntries, historyKept, warnings }
}

// ---------------------------------------------------------------- curriculum-level change summary
export type ItemLike = { title: string; kind: string; content?: { bellWork?: string; location?: string; title?: string } }
/** "App Creation Day 4 (if needed)" → "App Creation"; "Podcast Project Day 2 — Record" → "Podcast Project". */
export function projectBase(title: string): string | null {
  const m = /^(.*?)\s*[-–—:,]?\s*\bDay\s*#?\s*\d+\b/i.exec(title.trim())
  const base = m?.[1]?.trim().replace(/[-–—:,]+$/, '').trim()
  return base && base.length >= 3 && !/^(makeup|flex|review)$/i.test(base) ? base : null
}
export function projectDurations(titles: string[]) {
  const n = new Map<string, number>()
  for (const t of titles) { const b = projectBase(t); if (b) n.set(b, (n.get(b) ?? 0) + 1) }
  return n
}
export type GradeChangeSummary = {
  newLessons: string[]; updatedLessons: { title: string; fields: string[] }[]; retiredCandidates: string[]
  bellWork: { title: string; before: string; after: string }[]; locations: { title: string; before: string; after: string }[]
  durations: { project: string; before: number; after: number }[]
  plannedRows: number; instructionalDays: number | null; capacity: string | null
}
/** Summarise a previewed import for one grade, from its stored match plan and the curriculum titles at preview time. */
export function summarizeGrade(plan: { rows: { action: string; title: string; changes: { field: string; label: string; before: unknown; after: unknown }[] }[]; notInWorkbook: { title: string }[] },
  rows: { title: string; kind: string; date: string | null }[], existingTitles: string[] | undefined, instructionalDays: number | null): GradeChangeSummary {
  const field = (f: string) => plan.rows.flatMap(r => r.changes.filter(c => c.field === f).map(c => ({ title: r.title, before: String(c.before ?? ''), after: String(c.after ?? '') })))
  const after = projectDurations(rows.map(r => r.title)), before = existingTitles ? projectDurations(existingTitles) : new Map<string, number>()
  const durations = existingTitles ? [...new Set([...before.keys(), ...after.keys()])].filter(p => (before.get(p) ?? 0) !== (after.get(p) ?? 0))
    .map(p => ({ project: p, before: before.get(p) ?? 0, after: after.get(p) ?? 0 })) : []
  const dated = new Set(rows.map(r => r.date).filter(Boolean)).size
  const plannedRows = rows.length
  const capacity = instructionalDays != null && dated > instructionalDays ? `The guide uses ${dated} dates but the quarter has ${instructionalDays} instructional days.` : null
  return {
    newLessons: plan.rows.filter(r => r.action === 'new').map(r => r.title),
    updatedLessons: plan.rows.filter(r => (r.action === 'update' || r.action === 'review') && r.changes.length).map(r => ({ title: r.title, fields: r.changes.map(c => c.label) })),
    retiredCandidates: plan.notInWorkbook.map(x => x.title),
    bellWork: field('bellWork'), locations: field('location'), durations, plannedRows, instructionalDays, capacity,
  }
}
