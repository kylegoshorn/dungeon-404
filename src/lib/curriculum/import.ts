// Sprint 18 · Pacing-guide import: preview → teacher review → apply. Server only.
// Nothing is written to the curriculum until the teacher confirms. Re-imports match rows to existing items by
// curriculum ID, then exact content, then a reviewed title/sequence match; nothing is ever deleted, and published
// snapshots, Bell Work sessions and responses are never touched (they are copies, not references).
import { createHash, randomBytes } from 'node:crypto'
import { z } from 'zod'
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { assertGrade } from '../access.ts'
import { audit } from '../game/engine.ts'
import { lessonInput, type LessonInput } from '../classroom/lesson-model.ts'
import { XlsxError, XLSX_LIMITS } from '../sheets/xlsx-read.ts'
import { GRADES, OPENING_MODES, instructionalDates, parsePacingWorkbook, type CurriculumRow, type Grade, type ParsedWorkbook } from './workbook.ts'
import { isWritten, type OpeningMode } from './opening.ts'
import { workbookView, mergeWithEdits, editedFields, type Conflict, type EditInfo } from './lesson-edit-model.ts'

export async function curriculumReady(q: Queryable) {
  const [r] = await q.query("select to_regclass('public.curriculum_items') is not null and to_regclass('public.pacing_entries') is not null as ok")
  return Boolean(r.ok)
}
export function staffOnly(user: SessionUser) { if (!['teacher', 'admin'].includes(user.role)) throw Error('Staff authorization required') }

/** The teacher-facing content of a curriculum item (what a re-import compares). Dates and order are scheduling, not content. */
export type ItemContent = {
  title: string; kind: string; tags: string[]; dayNumber: number | null; world: string
  openingRoutine: string; openingMode: OpeningMode; bellWork: string; successCriteria: string; objective: string; agenda: string
  assessment: string; standards: string; teacherNotes: string; gradingGuidance: string; resources: string; assessmentRef: string; location: string
  /** Separate submission instructions (teacher-entered; the workbook has no such column, so a row gives ''). */
  turnIn?: string; expectedAnswer?: string
  /** Permanent teacher edits and the workbook values they replaced (lesson-edit-model.ts). */
  edited?: EditInfo
}
const CONTENT_FIELDS: (keyof ItemContent)[] = ['title', 'kind', 'dayNumber', 'world', 'openingRoutine', 'openingMode', 'bellWork', 'successCriteria', 'objective', 'agenda', 'assessment', 'standards', 'teacherNotes', 'gradingGuidance', 'resources', 'assessmentRef', 'location', 'turnIn', 'expectedAnswer']
export const FIELD_LABEL: Record<string, string> = {
  title: 'Lesson / Activity', kind: 'Kind', dayNumber: 'Day #', world: 'World', openingRoutine: 'Opening Routine', openingMode: 'Opening classification', bellWork: 'Bell Work',
  successCriteria: 'Success Looks Like', objective: 'Learning Objective', agenda: 'Main Lesson', assessment: 'Assessment / Assignment', standards: 'Standards — What This Means for Me',
  teacherNotes: 'Teacher Notes (private)', gradingGuidance: 'Grading guidance (private)', expectedAnswer: 'Expected answer (private)', resources: 'Resource links', assessmentRef: 'Assessment reference', location: 'Location', turnIn: 'Turn In (submission instructions)',
}
export function rowContent(r: CurriculumRow): ItemContent {
  return { title: r.title, kind: r.kind, tags: r.tags, dayNumber: r.dayNumber, world: r.world, openingRoutine: r.openingRoutine, openingMode: r.openingMode, bellWork: r.bellWork,
    successCriteria: r.successCriteria, objective: r.objective, agenda: r.agenda, assessment: r.assessment, standards: r.standards, teacherNotes: r.teacherNotes,
    gradingGuidance: r.gradingGuidance, resources: r.resources, assessmentRef: r.assessmentRef, location: r.location, turnIn: '' }
}
const squash = (s: unknown) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim()
const fingerprint = (c: ItemContent) => CONTENT_FIELDS.map(f => squash(c[f])).join('\u0001')
const words = (s: string) => new Set(squash(s).split(/[^a-z0-9]+/).filter(w => w.length > 1))
function similarity(a: string, b: string) {
  const x = words(a), y = words(b)
  if (!x.size || !y.size) return 0
  let both = 0
  for (const w of x) if (y.has(w)) both++
  return both / (x.size + y.size - both)
}
export function diffContent(before: ItemContent, after: ItemContent) {
  return CONTENT_FIELDS.filter(f => squash(before[f]) !== squash(after[f])).map(f => ({ field: f, label: FIELD_LABEL[f], before: before[f] ?? '', after: after[f] ?? '' }))
}

export type ExistingItem = { id: string; curriculum_key: string; grade: Grade; sequence: number; content: ItemContent; title: string; retired_at: string | null }
export type RowPlan = {
  key: string; grade: Grade; row: number; sequence: number; title: string
  action: 'new' | 'unchanged' | 'update' | 'review'
  itemId: string | null; matchedBy: string; confidence: number
  changes: ReturnType<typeof diffContent>; scheduleChanged: boolean; tooLong: string[]
  /** Fields this item carries permanent teacher edits for, and those the workbook also changed (need a decision). */
  edited?: string[]; conflicts?: (Conflict & { label: string })[]
}
export type GradePlan = { grade: Grade; rows: RowPlan[]; notInWorkbook: { id: string; key: string; title: string; sequence: number }[] }

/** Pure: propose how each workbook row relates to the teacher's existing curriculum for that grade. */
export function planMatches(rows: CurriculumRow[], existing: ExistingItem[], grade: Grade): GradePlan {
  // Matching and comparison use what the workbook last said: a teacher's permanent edits are not workbook changes.
  existing = existing.map(e => e.content?.edited ? { ...e, teacher: e.content, content: workbookView(e.content) } : e)
  const active = existing.filter(e => !e.retired_at)
  const used = new Set<string>()
  const byKey = new Map(existing.map(e => [e.curriculum_key, e]))
  const byPrint = new Map<string, ExistingItem[]>()
  for (const e of active) byPrint.set(fingerprint(e.content), [...(byPrint.get(fingerprint(e.content)) ?? []), e])
  const plans: RowPlan[] = []
  const take = (e: ExistingItem) => { used.add(e.id); return e }
  for (const r of rows) {
    const c = rowContent(r)
    const tooLong = CONTENT_FIELDS.filter(f => String(c[f] ?? '').length > 6000).map(f => FIELD_LABEL[f])
    const base = { key: `${grade}:${r.row}`, grade, row: r.row, sequence: r.sequence, title: r.title, tooLong }
    let hit: ExistingItem | undefined, matchedBy = '', confidence = 0
    if (r.curriculumId && byKey.get(r.curriculumId) && !used.has(byKey.get(r.curriculumId)!.id)) { hit = byKey.get(r.curriculumId); matchedBy = 'Curriculum ID'; confidence = 1 }
    if (!hit) { const same = (byPrint.get(fingerprint(c)) ?? []).find(e => !used.has(e.id)); if (same) { hit = same; matchedBy = 'Identical content'; confidence = 1 } }
    if (!hit) {
      const titled = active.filter(e => !used.has(e.id) && squash(e.content.title) === squash(c.title))
      if (titled.length === 1) { hit = titled[0]; matchedBy = 'Same title'; confidence = 0.9 }
      else if (titled.length > 1) { hit = titled.sort((a, b) => Math.abs(a.sequence - r.sequence) - Math.abs(b.sequence - r.sequence))[0]; matchedBy = 'Same title (nearest position)'; confidence = 0.75 }
    }
    if (!hit) {
      const near = active.filter(e => !used.has(e.id) && Math.abs(e.sequence - r.sequence) <= 1 && e.content.kind === c.kind)
        .map(e => ({ e, s: similarity(e.content.title, c.title) })).filter(x => x.s >= 0.5).sort((a, b) => b.s - a.s)[0]
      if (near) { hit = near.e; matchedBy = `Similar title at the same position (${Math.round(near.s * 100)}%)`; confidence = 0.5 }
    }
    if (!hit) { plans.push({ ...base, action: 'new', itemId: null, matchedBy: '', confidence: 0, changes: [], scheduleChanged: false }); continue }
    take(hit)
    const teacher = (hit as ExistingItem & { teacher?: ItemContent }).teacher
    const changes = diffContent(hit.content, c)
    const conflicts = teacher ? mergeWithEdits(teacher, c).conflicts.map(x => ({ ...x, label: FIELD_LABEL[x.field] ?? x.field })) : []
    const action = !changes.length ? 'unchanged' : confidence >= 0.75 ? 'update' : 'review'
    plans.push({ ...base, action, itemId: hit.id, matchedBy, confidence, changes, scheduleChanged: hit.sequence !== r.sequence, ...(teacher ? { edited: editedFields(teacher), conflicts } : {}) })
  }
  const notInWorkbook = active.filter(e => !used.has(e.id)).map(e => ({ id: e.id, key: e.curriculum_key, title: e.title, sequence: e.sequence }))
  return { grade, rows: plans, notInWorkbook }
}

const sha256 = (b: Buffer) => createHash('sha256').update(b).digest('hex')
/** `existing`: titles of the active curriculum at preview time (Sprint 19), so the review can show changed project lengths. */
export type StoredPreview = { workbook: ParsedWorkbook; plans: Partial<Record<Grade, GradePlan>>; existing?: Partial<Record<Grade, string[]>> }

export async function previewImport(q: Queryable, user: SessionUser, filename: string, bytes: Buffer) {
  staffOnly(user)
  const name = String(filename || 'workbook.xlsx').replace(/[^\w .()-]/g, '_').slice(0, 120)
  if (!/\.xlsx$/i.test(name)) throw Error('Upload an Excel workbook saved as .xlsx.')
  if (!bytes.length) throw Error('The file is empty.')
  if (bytes.length > XLSX_LIMITS.fileBytes) throw Error(`The workbook is larger than ${XLSX_LIMITS.fileBytes / 1024 / 1024} MB.`)
  let workbook: ParsedWorkbook
  try { workbook = parsePacingWorkbook(bytes) } catch (e) { throw Error(e instanceof XlsxError ? e.message : 'The workbook could not be read. Save it again as .xlsx and retry.') }
  const plans: StoredPreview['plans'] = {}, existingTitles: NonNullable<StoredPreview['existing']> = {}
  for (const grade of GRADES) {
    const g = workbook.grades[grade]
    if (!g) continue
    const existing = await q.query<ExistingItem>('select id, curriculum_key, grade, sequence, content, title, retired_at from curriculum_items where owner_id=$1 and grade=$2', [user.id, grade])
    plans[grade] = planMatches(g.rows, existing, grade)
    existingTitles[grade] = existing.filter(e => !e.retired_at).sort((a, b) => a.sequence - b.sequence).map(e => e.title)
  }
  const [row] = await q.query(`insert into curriculum_imports(owner_id, filename, byte_size, sha256, original_b64, parsed) values ($1,$2,$3,$4,$5,$6::jsonb) returning id, created_at`,
    [user.id, name, bytes.length, sha256(bytes), bytes.toString('base64'), JSON.stringify({ workbook, plans, existing: existingTitles } satisfies StoredPreview)])
  await audit(q, user.id, 'curriculum.preview', 'curriculum-import', row.id, { filename: name, bytes: bytes.length })
  return { id: row.id as string }
}

export async function loadImport(q: Queryable, user: SessionUser, id: string) {
  staffOnly(user)
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw Error('Import not found')
  const [row] = await q.query('select id, owner_id, filename, byte_size, sha256, parsed, status, receipt, created_at, applied_at from curriculum_imports where id=$1 and owner_id=$2', [id, user.id])
  if (!row) throw Error('Import not found')
  return row as { id: string; filename: string; byte_size: number; sha256: string; parsed: StoredPreview; status: string; receipt: any; created_at: string; applied_at: string | null }
}

const decisionSchema = z.object({
  importId: z.uuid(),
  quarter: z.object({ name: z.string().trim().min(1).max(80), start: z.iso.date(), end: z.iso.date(), daysOff: z.array(z.iso.date()).max(120) }),
  grades: z.array(z.enum(GRADES)).min(1),
  rows: z.record(z.string().max(20), z.object({ action: z.enum(['new', 'update', 'keep', 'skip', 'replace']), openingMode: z.enum(OPENING_MODES).optional() })).default({}),
  retire: z.array(z.uuid()).max(500).default([]),
}).strict()
export type ImportDecisions = z.input<typeof decisionSchema>

const DEFAULT_TYPING = 'Typing.com: three minutes today; normally 15 minutes in a full instructional week.'
/** The reusable lesson template (Lesson Library) for a curriculum item. Blank stays blank; nothing is invented. */
export function templateFor(grade: Grade, key: string, c: ItemContent, week: number, sequence: number): LessonInput {
  const cap = (s: string) => s.slice(0, 6000)
  return lessonInput.parse({
    grade, course: 'Computer Science', week: Math.min(9, Math.max(1, week)), lessonNumber: Math.min(999, c.dayNumber ?? sequence),
    instructionalDay: Math.min(99, c.dayNumber ?? sequence), title: (c.title || 'Untitled activity').slice(0, 300), cfuLessonId: null,
    body: {
      bellWork: isWritten(c.openingMode) ? cap(c.bellWork) : '', expectedAnswer: cap(String(c.expectedAnswer ?? '')), gradingGuidance: cap(c.gradingGuidance), objectives: cap(c.objective), successCriteria: cap(c.successCriteria),
      agenda: cap(c.agenda), typingReminder: c.openingMode === 'typing' ? cap(c.openingRoutine || DEFAULT_TYPING) : '', materials: '', miniChallenges: '', projects: '', exitTickets: '',
      announcements: '', resources: cap(c.resources), teacherNotes: cap(c.teacherNotes), openingMode: c.openingMode, opening: c.openingMode === 'typing' ? '' : cap(c.openingRoutine),
      location: c.location.slice(0, 120), standards: cap(c.standards), assessments: cap([c.assessment, c.assessmentRef].filter(Boolean).join('\n')), turnIn: cap(c.turnIn ?? ''),
      curriculumWorld: c.world.slice(0, 120), curriculumKey: key, dayLabel: c.dayNumber != null ? `Day ${c.dayNumber}` : c.kind === 'flex' ? 'Flex day' : 'Unnumbered activity',
    },
  })
}
const newKey = (grade: Grade) => `cs${grade[0]}-${randomBytes(5).toString('hex')}`

export async function applyImport(q: Queryable, user: SessionUser, raw: ImportDecisions) {
  staffOnly(user)
  const d = decisionSchema.parse(raw)
  if (d.quarter.end < d.quarter.start) throw Error('The quarter must end after it starts.')
  for (const g of d.grades) await assertGrade(q, user, g)
  await q.query("select pg_advisory_xact_lock(hashtextextended('curriculum-import:'||$1,0))", [user.id])
  const [imp] = await q.query('select id, status, parsed from curriculum_imports where id=$1 and owner_id=$2 for update', [d.importId, user.id])
  if (!imp) throw Error('Import not found')
  if (imp.status !== 'previewed') throw Error('This preview was already applied or discarded. Upload the workbook again.')
  const stored = imp.parsed as StoredPreview
  const dates = instructionalDates(d.quarter.start, d.quarter.end, d.quarter.daysOff)
  const weekOf = (date: string | null, sequence: number) => { const i = date ? dates.indexOf(date) : -1; return i >= 0 ? Math.floor(i / 5) + 1 : Math.ceil(sequence / 5) }
  const [quarter] = await q.query(`insert into curriculum_quarters(owner_id, name, starts_on, ends_on, days_off, standards_key, import_id) values ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7) returning id`,
    [user.id, d.quarter.name, d.quarter.start, d.quarter.end, JSON.stringify([...new Set(d.quarter.daysOff)].sort()), JSON.stringify(stored.workbook.standardsKey?.rows ?? []), d.importId])
  const receipt = { quarterId: quarter.id as string, grades: {} as Record<string, { created: number; updated: number; unchanged: number; skipped: number; retired: number; rescheduled: number; replaced: number }> }
  for (const grade of d.grades) {
    const sheet = stored.workbook.grades[grade], plan = stored.plans[grade]
    if (!sheet || !plan) throw Error(`The workbook has no ${grade} grade sheet.`)
    const tally = { created: 0, updated: 0, unchanged: 0, skipped: 0, retired: 0, rescheduled: 0, replaced: 0 }
    for (const r of sheet.rows) {
      const p = plan.rows.find(x => x.row === r.row)!
      const choice = d.rows[p.key]
      // Defaults: new rows are created, confident matches are kept/updated, low-confidence matches need a decision.
      let action = choice?.action ?? (p.action === 'new' ? 'new' : p.action === 'unchanged' ? 'keep' : p.action === 'update' ? 'update' : 'skip')
      if ((action === 'update' || action === 'keep' || action === 'replace') && !p.itemId) action = 'new'
      if (action === 'skip') { tally.skipped++; continue }
      if (p.tooLong.length) throw Error(`${grade} row ${r.row}: ${p.tooLong.join(', ')} is longer than 6,000 characters. Shorten it or skip the row.`)
      const content = rowContent(r)
      if (choice?.openingMode) content.openingMode = choice.openingMode
      const week = weekOf(r.date, r.sequence)
      const source = { importId: d.importId, row: r.row, sheet: sheet.sheet, date: r.date, proposedDone: r.done, locationSource: r.locationSource, openingReason: choice?.openingMode ? 'Teacher choice' : r.openingReason }
      if (action === 'new') {
        const key = r.curriculumId ?? newKey(grade)
        const [clash] = await q.query('select 1 from curriculum_items where owner_id=$1 and curriculum_key=$2', [user.id, key])
        if (clash) throw Error(`${grade} row ${r.row}: curriculum ID ${key} already belongs to another item.`)
        const t = templateFor(grade, key, content, week, r.sequence)
        const [tpl] = await q.query(`insert into lesson_templates(grade,course,week,lesson_number,instructional_day,title,cfu_lesson_id,body,owner_id) values($1,$2,$3,$4,$5,$6,null,$7::jsonb,$8) returning id`,
          [t.grade, t.course, t.week, t.lessonNumber, t.instructionalDay, t.title, JSON.stringify(t.body), user.id])
        const [item] = await q.query(`insert into curriculum_items(owner_id, curriculum_key, grade, sequence, kind, day_number, planned_date, title, opening_mode, content, template_id, source)
          values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12::jsonb) returning id`,
          [user.id, key, grade, r.sequence, content.kind, content.dayNumber, r.date, content.title, content.openingMode, JSON.stringify(content), tpl.id, JSON.stringify(source)])
        await q.query('insert into curriculum_item_versions(item_id, version, title, content, import_id) values ($1,1,$2,$3::jsonb,$4)', [item.id, content.title, JSON.stringify(content), d.importId])
        tally.created++
        continue
      }
      const [item] = await q.query('select * from curriculum_items where id=$1 and owner_id=$2 for update', [p.itemId, user.id])
      if (!item) throw Error(`${grade} row ${r.row}: the matched item no longer exists. Upload the workbook again.`)
      // Teacher edits survive an update (kept fields, conflicts resolved as "keep mine"); only 'replace' takes the
      // workbook's text instead, and says so in the version history. 'keep' changes no content at all.
      let next: ItemContent = content
      if (action === 'update' && item.content?.edited) next = mergeWithEdits(item.content, content).content
      const changed = (action === 'update' || action === 'replace') && (diffContent(item.content, next).length > 0 || JSON.stringify(item.content?.edited ?? null) !== JSON.stringify(next.edited ?? null))
      if (changed) {
        const content = next
        const t = templateFor(grade, item.curriculum_key, content, week, r.sequence)
        await q.query('insert into curriculum_item_versions(item_id, version, title, content, import_id) values ($1,$2,$3,$4::jsonb,$5)', [item.id, item.version + 1, content.title, JSON.stringify(content), d.importId])
        await q.query(`update curriculum_items set kind=$2, day_number=$3, title=$4, opening_mode=$5, content=$6::jsonb, version=version+1, retired_at=null, updated_at=now() where id=$1`,
          [item.id, content.kind, content.dayNumber, content.title, content.openingMode, JSON.stringify(content)])
        // The Lesson Library template follows the curriculum. Published displays and Bell Work sessions hold their own copies.
        if (item.template_id) await q.query(`update lesson_templates set week=$2, lesson_number=$3, instructional_day=$4, title=$5, body=$6::jsonb, version=version+1, updated_at=now() where id=$1`,
          [item.template_id, t.week, t.lessonNumber, t.instructionalDay, t.title, JSON.stringify(t.body)])
        tally.updated++
        if (action === 'replace' && item.content?.edited) tally.replaced++
      } else tally.unchanged++
      if (item.sequence !== r.sequence || String(item.planned_date ?? '') !== String(r.date ?? '')) tally.rescheduled++
      await q.query('update curriculum_items set sequence=$2, planned_date=$3, source=$4::jsonb, updated_at=now() where id=$1', [item.id, r.sequence, r.date, JSON.stringify(source)])
    }
    for (const id of d.retire) {
      const hit = plan.notInWorkbook.find(x => x.id === id)
      if (!hit) continue
      await q.query('update curriculum_items set retired_at=now(), updated_at=now() where id=$1 and owner_id=$2 and retired_at is null', [id, user.id])
      tally.retired++
    }
    receipt.grades[grade] = tally
  }
  await q.query(`update curriculum_imports set status='applied', applied_at=now(), receipt=$2::jsonb where id=$1`, [d.importId, JSON.stringify(receipt)])
  await audit(q, user.id, 'curriculum.apply', 'curriculum-import', d.importId, receipt)
  return receipt
}

export async function discardImport(q: Queryable, user: SessionUser, id: string) {
  staffOnly(user)
  const [r] = await q.query(`update curriculum_imports set status='discarded' where id=$1 and owner_id=$2 and status='previewed' returning id`, [id, user.id])
  if (!r) throw Error('Only an unapplied preview can be discarded.')
  await audit(q, user.id, 'curriculum.discard', 'curriculum-import', id)
}
