// Pacing Guide & Classroom Display · pure rules shared by the server, the editor and the tests (no Node or DB imports).
//
// Five permanent display sections, always in this order and always shown (a blank section stays blank; nothing is
// invented): 1 Bell Work / Typing.com · 2 Today's Plan · 3 Success Looks Like · 4 Standards · 5 Turn In.
//
// Permanent teacher edits live inside the curriculum item's own content (curriculum_items.content, migration 011) as
// `edited = { fields: { <field>: <workbook value the edit replaced> }, at, by }`. That baseline is what lets a later
// workbook import tell "the workbook still says what it said when I edited" (keep my edit, nothing to ask) from
// "the workbook changed this field too" (a conflict the teacher reconciles explicitly). No new table or column.
import { isWritten, type OpeningMode } from './opening.ts'

export const SECTION_KEYS = ['opening', 'plan', 'success', 'standards', 'turnIn'] as const
export type SectionKey = (typeof SECTION_KEYS)[number]
export type Section = { key: SectionKey; title: string; text: string; note?: string }

/** The underlying curriculum fields a permanent edit can change (`opening` is not one: it maps onto bellWork or openingRoutine). */
export const EDIT_FIELDS = ['title', 'objective', 'bellWork', 'openingRoutine', 'agenda', 'successCriteria', 'standards', 'turnIn', 'location', 'teacherNotes', 'gradingGuidance', 'resources', 'expectedAnswer'] as const
export type EditField = (typeof EDIT_FIELDS)[number]
export type EditInfo = { fields: Partial<Record<EditField, string>>; at: string; by: string }

/** What the editor shows and sends. `opening` is the single "Bell Work / Typing.com" box. */
export type LessonFields = { title: string; objective: string; opening: string; agenda: string; successCriteria: string; standards: string; turnIn: string; location: string; teacherNotes: string; gradingGuidance?: string; resources?: string; expectedAnswer?: string }
export const LESSON_FIELD_KEYS: (keyof LessonFields)[] = ['title', 'objective', 'opening', 'agenda', 'successCriteria', 'standards', 'turnIn', 'location', 'teacherNotes']

/** The subset of a curriculum item's content these rules read and write. */
export type EditableContent = {
  title: string; kind?: string; openingMode: OpeningMode; openingRoutine: string; bellWork: string; objective: string; agenda: string; successCriteria: string
  standards: string; assessment: string; assessmentRef: string; location: string; teacherNotes: string; turnIn?: string; edited?: EditInfo
  [k: string]: unknown
}

const s = (v: unknown) => String(v ?? '')
const norm = (v: unknown) => s(v).replace(/\r\n/g, '\n').trim()
/** Where the one opening box lives for this item: the written question, or the opening routine (Typing.com / other). */
export const openingField = (m: OpeningMode): 'bellWork' | 'openingRoutine' => isWritten(m) ? 'bellWork' : 'openingRoutine'
/** Assessment / Assignment from the workbook is the initial Turn In content. */
export const assessmentText = (c: { assessment?: unknown; assessmentRef?: unknown }) => [s(c.assessment).trim(), s(c.assessmentRef).trim()].filter(Boolean).join('\n')
export const turnInOf = (c: { turnIn?: unknown; assessment?: unknown; assessmentRef?: unknown }) => s(c.turnIn).trim() ? s(c.turnIn) : assessmentText(c)

export function fieldsOf(c: EditableContent): LessonFields {
  return { title: s(c.title), objective: s(c.objective), opening: s(c[openingField(c.openingMode)]), agenda: s(c.agenda), successCriteria: s(c.successCriteria),
    standards: s(c.standards), turnIn: turnInOf(c), location: s(c.location), teacherNotes: s(c.teacherNotes), gradingGuidance: s(c.gradingGuidance), resources: s(c.resources), expectedAnswer: s(c.expectedAnswer) }
}

/** The content as the workbook last gave it: every teacher-edited field back at its recorded baseline. */
export function workbookView<T extends EditableContent>(c: T): T {
  const out: Record<string, unknown> = { ...c }
  for (const [f, base] of Object.entries(c.edited?.fields ?? {})) out[f] = base
  delete out.edited
  return out as T
}
export const editedFields = (c: { edited?: EditInfo }) => Object.keys(c.edited?.fields ?? {}) as EditField[]

/** Pure: lay the editor's fields over the item. Returns the new content and the fields that actually changed.
 *  A field edited back to its workbook value stops counting as a teacher edit. */
export function applyEdit<T extends EditableContent>(c: T, f: LessonFields, at: string, by: string): { content: T; changed: EditField[] } {
  const want: Partial<Record<EditField, string>> = {
    title: f.title.trim() || s(c.title), objective: f.objective, [openingField(c.openingMode)]: f.opening, agenda: f.agenda, successCriteria: f.successCriteria,
    standards: f.standards, location: f.location.slice(0, 120), teacherNotes: f.teacherNotes,
    // Turn In equal to the workbook's Assessment / Assignment is not a separate instruction: keep it blank so it follows the workbook.
    turnIn: norm(f.turnIn) === norm(assessmentText(c)) ? '' : f.turnIn,
  }
  // Older editors do not send these fields. Omission must preserve the existing content.
  if (f.gradingGuidance !== undefined) want.gradingGuidance = f.gradingGuidance
  if (f.resources !== undefined) want.resources = f.resources
  if (f.expectedAnswer !== undefined) want.expectedAnswer = f.expectedAnswer
  const out: Record<string, unknown> = { ...c }
  const fields = { ...(c.edited?.fields ?? {}) }
  const changed: EditField[] = []
  for (const [k, v] of Object.entries(want) as [EditField, string][]) {
    if (norm(v) === norm(c[k])) continue
    changed.push(k)
    if (!(k in fields)) fields[k] = s(c[k])
    out[k] = v
    if (norm(v) === norm(fields[k])) delete fields[k]
  }
  if (Object.keys(fields).length) out.edited = { fields, at, by }
  else delete out.edited
  return { content: out as T, changed }
}

export type Conflict = { field: EditField; mine: string; workbookBefore: string; workbookNow: string }
/** Pure: combine a new workbook row with an item that carries teacher edits.
 *  - fields the teacher never edited follow the workbook;
 *  - an edited field whose workbook value did not change keeps the teacher's value silently;
 *  - an edited field the workbook ALSO changed is a conflict: kept as the teacher's value unless `useWorkbook`.
 *  The kept edits' baselines move to the new workbook value, so importing the same workbook again asks nothing. */
export function mergeWithEdits<T extends EditableContent>(existing: EditableContent, incoming: T, useWorkbook = false): { content: T; conflicts: Conflict[] } {
  const conflicts: Conflict[] = []
  const edits = existing.edited?.fields ?? {}
  const out: Record<string, unknown> = { ...incoming }
  delete out.edited
  if (useWorkbook) {
    for (const [f, base] of Object.entries(edits) as [EditField, string][]) if (norm(incoming[f]) !== norm(base) && norm(incoming[f]) !== norm(existing[f])) conflicts.push({ field: f, mine: s(existing[f]), workbookBefore: s(base), workbookNow: s(incoming[f]) })
    return { content: out as T, conflicts }
  }
  const kept: Partial<Record<EditField, string>> = {}
  for (const [f, base] of Object.entries(edits) as [EditField, string][]) {
    const now = s(incoming[f]), mine = s(existing[f])
    if (norm(mine) === norm(now)) continue
    if (norm(now) !== norm(base)) conflicts.push({ field: f, mine, workbookBefore: s(base), workbookNow: now })
    out[f] = mine
    kept[f] = now
  }
  if (Object.keys(kept).length) out.edited = { fields: kept, at: existing.edited!.at, by: existing.edited!.by }
  return { content: out as T, conflicts }
}

/** The five permanent sections from a lesson display body (publicLesson output or a lesson template body). */
export function sectionsOf(l: { openingMode?: string; bellWork?: string; typingReminder?: string; opening?: string; agenda?: string; successCriteria?: string; standards?: string; turnIn?: string; assessments?: string }, grade: string, question?: string | null): Section[] {
  const m = (l.openingMode ?? (s(l.bellWork).trim() ? 'written-required' : 'none')) as OpeningMode
  const typing = m === 'typing' || (grade === '6th' && !isWritten(m))
  const opening: Section = isWritten(m)
    ? { key: 'opening', title: m === 'written-optional' ? 'Bell Work · optional' : 'Bell Work', text: s(question ?? l.bellWork) }
    : typing ? { key: 'opening', title: 'Typing.com', text: s(l.typingReminder) || s(l.opening) }
    : { key: 'opening', title: 'Bell Work', text: s(l.opening), note: 'No written Bell Work today.' }
  return [opening,
    { key: 'plan', title: 'Today’s Plan', text: s(l.agenda) },
    { key: 'success', title: 'Success Looks Like', text: s(l.successCriteria) },
    { key: 'standards', title: 'Standards', text: s(l.standards) },
    { key: 'turnIn', title: 'Turn In', text: s(l.turnIn).trim() ? s(l.turnIn) : s(l.assessments) }]
}

export type DayItem = { id: string; key: string; sequence: number; kind: string; dayNumber: number | null; title: string; plannedDate: string | null }
const KIND_WORD: Record<string, string> = { makeup: 'Makeup day', flex: 'Flex day', project: 'Project', boss: 'Boss encounter', activity: 'Activity' }
/** Dropdown label in the workbook's own instructional order: day number, title, and "part 2 of 3" for a lesson that spans days. */
export function dayLabels(items: DayItem[]): Map<string, string> {
  const out = new Map<string, string>()
  for (let i = 0; i < items.length; i++) {
    const it = items[i], t = it.title.trim().toLowerCase()
    let start = i, end = i
    while (start > 0 && items[start - 1].title.trim().toLowerCase() === t) start--
    while (end < items.length - 1 && items[end + 1].title.trim().toLowerCase() === t) end++
    const part = end > start ? ` (day ${i - start + 1} of ${end - start + 1})` : ''
    const lead = it.dayNumber != null ? `Day ${it.dayNumber}` : KIND_WORD[it.kind] ?? 'Activity'
    const kind = it.dayNumber != null && (it.kind === 'makeup' || it.kind === 'flex') && !t.includes(it.kind) ? ` · ${KIND_WORD[it.kind]}` : ''
    out.set(it.key, `${lead} · ${it.title}${part}${kind}`)
  }
  return out
}

/** Pure: which day a grade (or one period) shows when the teacher has not picked one today.
 *  1. a remembered choice from today; 2. what the period's (or most of the grade's) pacing plans say for today;
 *  3. the workbook date for today; 4. the next workbook date after today; 5. the first day. */
export function defaultDay(items: DayItem[], today: string, remembered: string | null, plannedKeys: string[]): string | null {
  if (!items.length) return null
  const has = (k: string | null | undefined) => Boolean(k && items.some(i => i.key === k))
  if (has(remembered)) return remembered!
  const counts = new Map<string, number>()
  for (const k of plannedKeys) if (has(k)) counts.set(k, (counts.get(k) ?? 0) + 1)
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || items.findIndex(i => i.key === a[0]) - items.findIndex(i => i.key === b[0]))[0]
  if (top) return top[0]
  const dated = items.find(i => i.plannedDate === today) ?? items.find(i => i.plannedDate && i.plannedDate > today)
  return (dated ?? items[0]).key
}
/** Previous / next in instructional order. */
export function neighbors(items: DayItem[], key: string | null) {
  const i = items.findIndex(x => x.key === key)
  return { prev: i > 0 ? items[i - 1] : null, next: i >= 0 && i < items.length - 1 ? items[i + 1] : null, index: i }
}
/** Cookie value for a remembered day: the key and the school date it was chosen, so a new school day starts on today's lesson. */
export const rememberValue = (key: string, today: string) => `${key}|${today}`
export function rememberedKey(raw: string | undefined | null, today: string) {
  const [key, day] = decodeURIComponent(raw ?? '').split('|')
  return key && day === today ? key : null
}
