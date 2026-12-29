// The Anarchist's Cookbook · pure rules (no database), shared by the server and the teacher's page.

/** Private teacher note sections (D4). Never shown to students, on the projector, or in shareable exports. */
export const NOTE_FIELDS = [
  ['reminders', 'Teaching reminders'],
  ['demonstration', 'Demonstration instructions'],
  ['mistakes', 'Common student mistakes'],
  ['materials', 'Materials to prepare'],
  ['worked', 'What worked well'],
  ['improve', 'Improve next quarter'],
  ['knowledge', 'Permanent lesson knowledge'],
] as const
export type NoteField = (typeof NOTE_FIELDS)[number][0]
export type LessonNotes = Partial<Record<NoteField, string>>

export const SCOPES = ['today', 'quarter', 'permanent'] as const
export type SaveScope = (typeof SCOPES)[number]
export const SCOPE_LABEL: Record<SaveScope, string> = {
  today: 'Today only',
  quarter: 'Current quarter',
  permanent: 'Permanent curriculum',
}
export type ReorderScope = 'quarter' | 'permanent' | 'both'

export function cleanNotes(raw: unknown): LessonNotes {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Notes must be a set of sections')
  const out: LessonNotes = {}
  for (const [k] of NOTE_FIELDS) {
    const v = (raw as Record<string, unknown>)[k]
    if (v == null) continue
    if (typeof v !== 'string') throw Error('Each note must be text')
    if (v.length > 6000) throw Error('Keep each note section under 6,000 characters')
    if (v.trim()) out[k] = v.replace(/\r\n/g, '\n')
  }
  for (const k of Object.keys(raw as object)) if (!NOTE_FIELDS.some(([f]) => f === k)) throw Error(`Unknown note section: ${k}`)
  return out
}
export const hasNotes = (n: LessonNotes | null | undefined) => Boolean(n && Object.values(n).some(v => v && v.trim()))

/** Move an element of `list` from index `from` to index `to` (keyboard / up-down / drag all use this). */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from < 0 || from >= list.length || to < 0 || to >= list.length || from === to) return list
  const next = [...list]
  const [x] = next.splice(from, 1)
  next.splice(to, 0, x)
  return next
}

/**
 * The permanent master order that matches a quarter reorder: the items that were moved keep the master positions they
 * occupy together, refilled in their new relative order. Items not in the moved part keep their places exactly.
 */
export function masterOrderFor(master: string[], movedBefore: string[], movedAfter: string[]): string[] {
  const moved = new Set(movedBefore)
  if (moved.size !== movedBefore.length || movedAfter.length !== movedBefore.length || new Set(movedAfter).size !== moved.size || movedAfter.some(id => !moved.has(id))) throw Error('Moved lessons do not match')
  const inMaster = movedAfter.filter(id => master.includes(id))
  let k = 0
  return master.map(id => (moved.has(id) ? inMaster[k++] ?? id : id))
}

/** Week (1–9) for a planned date: five instructional days per week, as the pacing guide counts. */
export function weekOf(dates: string[], day: string | null) {
  const i = day ? dates.indexOf(day) : -1
  return i < 0 ? null : Math.min(9, Math.floor(i / 5) + 1)
}
export const worldOfWeek = (week: number | null) => (week == null ? null : Math.ceil(week / 3))

const csvCell = (v: unknown) => {
  const s = v == null ? '' : String(v)
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}
/** Shareable sequence CSV (no private notes, answers or grading guidance). Formula-like cells are neutralised. */
export function sequenceCsv(rows: { position: number; key: string | null; kind: string; title: string; plannedDate: string | null; week: number | null; status: string }[]) {
  const head = ['Position', 'Curriculum ID', 'Kind', 'Title', 'Planned date', 'Week', 'Status']
  return [head, ...rows.map(r => [r.position, r.key ?? '', r.kind, r.title, r.plannedDate ?? '', r.week ?? '', r.status])].map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n'
}
