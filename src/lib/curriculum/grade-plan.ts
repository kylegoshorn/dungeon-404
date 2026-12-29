// The shared lesson plan of a grade, and what each class still needs. Pure rules (no database).
//
//  • One curriculum per grade, one plan per class. A lesson is recognised by what it is, not by its place in a list, so a class
//    that was taught, prepared or excused differently still follows the same plan.
//  • What a class already did (taught, prepared, skipped) is its own history. It may differ from the other classes for good.
//  • Only lessons that are still to come must agree. Where they do not, nothing is moved for the whole grade until the teacher
//    has answered every difference.
//  • A lesson a class did not get is never dropped: it stays in the list of what that class still needs, with the reason.
import { frozen, type Entry } from './pacing-model.ts'
import { ROOM } from './pace-model.ts'

export type ClassPlan = { id: string; entries: Entry[]; dates: string[]; ownOff: string[] }
/** One lesson of the grade: how the grade sees it, and each class's own entry (in the order of the plans). */
export type GradeRow = { key: string; entry: Entry; own: (Entry | null)[] }
export type Difference = {
  key: string; label: string; date: string | null
  /** missing: the grade has it, the class does not. extra: only this class has it. changed: the class turned it into another kind of day. */
  kind: 'missing' | 'extra' | 'changed'
}
export type GradePlan = {
  /** The plan most classes share. With a tie the plan nearest to the curriculum stands for the grade: most lessons, fewest days of its own. */
  ref: number; rows: GradeRow[]; extra: Entry[][]; differences: Difference[][]
  /** Per class: the same lessons to come, and also on the same days. */
  same: boolean[]; follows: boolean[]
}
const byPlace = (es: Entry[]) => [...es].sort((a, b) => a.position - b.position)
/** The same lesson in another class's plan. A repeat or an added day counts by its place among equal ones. */
export function lessonKeys(entries: Entry[]): Map<string, Entry> {
  const n = new Map<string, number>(), out = new Map<string, Entry>()
  for (const e of byPlace(entries)) {
    const base = e.origin === 'curriculum' ? `lesson:${e.itemId ?? e.label}` : `${e.origin}:${e.itemId ?? ''}:${e.kind}:${e.label}`, k = (n.get(base) ?? 0) + 1
    n.set(base, k); out.set(k > 1 ? `${base}#${k}` : base, e)
  }
  return out
}
export const isRoom = (e: Entry) => ROOM.includes(e.kind)
const open = (e: Entry | null | undefined): e is Entry => Boolean(e && !frozen(e))
const elsewhere = (r: GradeRow, mine: Entry | null) => r.own.some(x => x && x !== mine && x.status !== 'skipped' && frozen(x))

export function gradePlan(plans: ClassPlan[]): GradePlan {
  const keyed = plans.map(p => lessonKeys(p.entries)), sign = keyed.map(m => JSON.stringify([...m].map(([k, e]) => [k, e.kind]))), votes = (s: string) => sign.filter(x => x === s).length
  const rank = (i: number) => { const es = [...keyed[i].values()], lessons = es.filter(e => e.origin === 'curriculum'); return [votes(sign[i]), lessons.filter(e => !isRoom(e)).length, lessons.length - es.length] }
  const better = (a: number[], b: number[]) => { const k = a.findIndex((x, j) => x !== b[j]); return k >= 0 && a[k] > b[k] }
  const ref = plans.reduce((best, _, i) => (better(rank(i), rank(best)) ? i : best), 0), days = JSON.stringify(plans[ref]?.dates)
  const rows: GradeRow[] = [...(keyed[ref] ?? [])].map(([key, mine]) => {
    const own = keyed.map(m => m.get(key) ?? null), all = own.filter((e): e is Entry => Boolean(e)), used = all.filter(e => e.status !== 'skipped'), at = [mine, ...used].find(e => e.status !== 'skipped' && frozen(e)) ?? (mine.status !== 'skipped' ? mine : used[0]) ?? mine
    const status = !used.length ? 'skipped' as const : used.some(e => e.status === 'completed') ? 'completed' as const : 'planned' as const
    return { key, own, entry: { ...mine, plannedDate: at.plannedDate, sameDay: at.sameDay, status, completedOn: all.map(e => e.completedOn).filter(Boolean).sort()[0] ?? null, publishedAt: used.map(e => e.publishedAt).filter(Boolean).sort()[0] ?? null } }
  })
  const known = new Set(rows.map(r => r.key)), extra = keyed.map(m => [...m].filter(([k]) => !known.has(k)).map(([, e]) => e))
  const differences = plans.map((_, i) => [
    ...rows.flatMap((r): Difference[] => {
      const e = r.own[i], at = { key: r.key, label: r.entry.label || r.entry.kind, date: r.entry.plannedDate }
      return !e ? (r.entry.status === 'skipped' ? [] : [{ ...at, kind: 'missing' }]) : open(e) && e.kind !== r.entry.kind ? [{ ...at, kind: 'changed' }] : []
    }),
    ...[...keyed[i]].filter(([k, e]) => !known.has(k) && open(e)).map(([k, e]): Difference => ({ key: k, label: e.label || e.kind, date: e.plannedDate, kind: 'extra' })),
  ])
  const same = differences.map(d => !d.length)
  // A lesson another class already had is history there. Here it only waits (classNeeds names it), so an earlier day of its own is no other plan.
  const agrees = (r: GradeRow, e: Entry | null) => !open(e) || e.plannedDate === r.entry.plannedDate || (elsewhere(r, e) && e.plannedDate != null && r.entry.plannedDate != null && e.plannedDate < r.entry.plannedDate)
  return { ref, rows, extra, differences, same, follows: plans.map((p, i) => same[i] && JSON.stringify(p.dates) === days && rows.every(r => agrees(r, r.own[i]))) }
}

/** A class's own plan after the grade's rows changed: its history stays as it is, lessons to come take the grade's day, and entries
 *  only this class has keep their place after the lesson before them. A lesson that waits here because another class already had it keeps
 *  its day, unless the class takes over the whole plan of the grade (`all`). `fresh` gives a new entry its id. */
export function classEntries(plan: ClassPlan, before: GradeRow[], index: number, after: Entry[], fresh: () => string, all = false): Entry[] {
  const waits = new Set(all ? [] : before.filter(r => open(r.own[index]) && elsewhere(r, r.own[index])).map(r => r.entry.id))
  const own = new Map(before.map(r => [r.entry.id, r.own[index]])), used = new Set(before.map(r => r.own[index]?.id)), list: Entry[] = []
  for (const e of after) {
    if (!own.has(e.id)) { list.push({ ...e, id: fresh() }); continue }
    const mine = own.get(e.id); if (!mine) continue
    const entry: Entry = mine
    list.push(open(mine) ? { ...entry, ...(waits.has(e.id) ? {} : { plannedDate: e.plannedDate, sameDay: e.sameDay }), status: e.status === 'skipped' ? 'skipped' : entry.status } : { ...entry })
  }
  const old = byPlace(plan.entries)
  for (const [i, e] of old.entries()) if (!used.has(e.id)) { let at = -1; for (let k = i - 1; k >= 0 && at < 0; k--) at = list.findIndex(x => x.id === old[k].id); list.splice(at + 1, 0, { ...e }) }
  return list.map((e, i) => ({ ...e, position: i + 1 }))
}

// ---------------------------------------------------------------- what a class still needs

/** A makeup of one class: the lesson it brings and the day. A prepared one is history even after a new day was chosen. */
export type Makeup = { id: string; classroomId: string; entryId: string; day: string; prepared: boolean; removed: boolean }
export type Reason = 'taught-elsewhere' | 'off' | 'makeup-took-its-day' | 'other-lesson-prepared' | 'not-prepared' | 'makeup'
export type Need = { key: string; entryId: string; date: string | null; reason: Reason; /** What the class had instead. */ instead: string | null; prepared: boolean; makeup: { id: string; day: string; prepared: boolean } | null }

/** Lessons one class did not get although the plan has gone past them, with the reason. Every one needs a decision. */
export function classNeeds(g: GradePlan, plans: ClassPlan[], index: number, makeups: Makeup[], today: string): Need[] {
  const p = plans[index], mine = makeups.filter(m => m.classroomId === p.id), label = (id: string) => p.entries.find(e => e.id === id)?.label ?? 'another lesson'
  return g.rows.flatMap((r): Need[] => {
    const e = r.own[index]
    if (!e || e.status !== 'planned' || isRoom(e)) return []
    const others = r.own.filter((x, i) => i !== index && x), live = mine.find(m => m.entryId === e.id && !m.removed) ?? null, day = e.plannedDate
    const took = day ? mine.find(m => m.day === day && m.entryId !== e.id && (!m.removed || m.prepared)) : undefined, prepared = Boolean(e.publishedAt)
    const instead = !prepared && day && !e.sameDay ? p.entries.find(x => x.id !== e.id && x.plannedDate === day && !x.sameDay && x.publishedAt && x.status !== 'skipped') : undefined
    const reason: Reason | null = (!day || day < today) && others.some(x => x!.status === 'completed') ? 'taught-elsewhere' : took && !prepared ? 'makeup-took-its-day' : day && p.ownOff.includes(day) ? 'off' : instead ? 'other-lesson-prepared'
      : !prepared && day && day < today && (others.some(x => x!.publishedAt) || !(r.entry.plannedDate && r.entry.plannedDate < today)) ? 'not-prepared' : live ? 'makeup' : null
    return reason ? [{ key: r.key, entryId: e.id, date: day, reason, instead: took ? label(took.entryId) : instead ? instead.label : null, prepared, makeup: live ? { id: live.id, day: live.day, prepared: live.prepared } : null }] : []
  })
}
/** Lessons of the whole grade whose day is over and which no class has marked taught. A date in the past completes nothing. */
export const unmarked = (g: GradePlan, today: string) => g.rows.filter(r => r.entry.status === 'planned' && !isRoom(r.entry) && r.entry.plannedDate != null && r.entry.plannedDate < today)
/** Lessons that have no day in this quarter any more. */
export const undated = (g: GradePlan) => g.rows.filter(r => r.entry.status === 'planned' && !isRoom(r.entry) && !r.entry.plannedDate)
