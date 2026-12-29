// The Anarchist's Cookbook (Phase D) · server. Reuses the curriculum engine (curriculum_items + versions), class pacing
// plans (pacing_entries, previewOp/relay), the grade display services and the academic calendar. Nothing here renumbers a
// database id: reordering changes pacing positions and dates (and, for permanent changes, curriculum sequence numbers);
// Bell Work, CFU links, resources, notes and history stay attached to the same lesson and entry ids.
import { createHash } from 'node:crypto'
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { assertGrade, staffClassrooms } from '../access.ts'
import { lockClassSchedule } from '../bell-work/roster.ts'
import { audit, GameError } from '../game/engine.ts'
import { schoolDate } from '../season/calendar.ts'
import { pacingOp, planDates, toEntry } from '../curriculum/pacing.ts'
import { gradeRows, trackEntry } from '../curriculum/grade-tracking.ts'
import { frozen, movableFrom, previewOp, type Entry } from '../curriculum/pacing-model.ts'
import { applyEdit, fieldsOf, type EditableContent } from '../curriculum/lesson-edit-model.ts'
import { lessonFieldsInput, saveLessonPermanently, saveToday, type Target } from '../curriculum/grade-display.ts'
import { cleanNotes, masterOrderFor, sequenceCsv, weekOf, worldOfWeek, type LessonNotes, type ReorderScope } from './model.ts'

const GRADES = ['6th', '7th', '8th']
const staff = (u: SessionUser) => { if (u.role !== 'teacher' && u.role !== 'admin') throw new GameError('Staff only', 403) }

export async function cookbookReady(q: Queryable) {
  const [r] = await q.query<{ ok: boolean }>(`select to_regclass('public.cookbook_notes') is not null as ok`)
  return Boolean(r?.ok)
}
async function ready(q: Queryable) { if (!(await cookbookReady(q))) throw new GameError('The Cookbook needs migration 102 (pending review).') }

/** The teacher's own active classes of one grade that have a pacing plan, with their entries (position order). */
async function gradePlans(q: Queryable, user: SessionUser, grade: string) {
  const classes = (await staffClassrooms(q, user)).filter(c => c.campaign_grade === grade && (user.role !== 'admin' || c.teacher_id === user.id))
  // One statement for all classes: a lesson move saved in this moment is seen for every class of the grade or for none.
  const rows = await q.query(`select e.*, e.planned_date::text as planned_date, e.completed_on::text as completed_on, p.classroom_id::text as plan_class, p.quarter_id::text as plan_quarter, p.version as plan_version
    from pacing_plans p left join pacing_entries e on e.classroom_id = p.classroom_id where p.classroom_id = any($1::uuid[]) order by e.position`, [classes.map(c => c.id)])
  const out: { id: string; name: string; quarterId: string; version: number; entries: Entry[] }[] = []
  for (const c of classes) {
    const own = rows.filter(r => r.plan_class === String(c.id))
    if (own.length) out.push({ id: String(c.id), name: String(c.name), quarterId: own[0].plan_quarter, version: Number(own[0].plan_version), entries: own.filter(r => r.id).map(toEntry) })
  }
  return out
}
type Plan = Awaited<ReturnType<typeof gradePlans>>[number]
/** The lessons every class of the grade has, in one order (null when the plans differ), and where the part begins that is open to a new
 *  order in every class. What one class already did (taught, excused, its own makeup) is its history and does not split the grade. */
function sharedPlan(plans: Plan[]) {
  const rows = plans.length ? gradeRows(plans.map(p => p.entries.map(trackEntry)), false) : null
  if (!rows) return null
  const lists = rows.map((r, k) => r.map(x => plans[k].entries.find(e => e.id === x.id)!))
  return { lists, start: Math.max(...plans.map((p, k) => { const fixed = new Set(p.entries.slice(0, movableFrom(p.entries)).map(e => e.id)); return lists[k].filter(e => fixed.has(e.id)).length })) }
}

async function masterItems(q: Queryable, ownerId: string, grade: string) {
  return q.query<{ id: string; key: string; sequence: number; kind: string; title: string; version: number; world: string; content: Record<string, unknown> }>(
    `select id::text, curriculum_key as key, sequence, kind, title, version, coalesce(content->>'world','') as world, content
       from curriculum_items where owner_id=$1 and grade=$2 and retired_at is null order by sequence, id`, [ownerId, grade])
}

/** Everything the Cookbook page shows for one grade. Teacher-only. */
export async function cookbookView(q: Queryable, user: SessionUser, grade: string) {
  staff(user)
  if (!GRADES.includes(grade)) throw new GameError('Choose a grade')
  if (!(await cookbookReady(q))) return null
  const today = schoolDate(new Date())
  const items = await masterItems(q, user.id, grade)
  const plans = await gradePlans(q, user, grade)
  const ref = plans[0] ?? null
  const shared = sharedPlan(plans), consistent = !plans.length || shared !== null
  const cal = ref ? await planDates(q, ref.id) : null
  const dates = cal?.dates ?? []
  const byItem = new Map(items.map(i => [i.id, i]))
  const notes = await q.query<{ key: string; notes: LessonNotes; version: number; updated_at: string }>(
    `select curriculum_key as key, notes, version, updated_at::text from cookbook_notes where owner_id=$1 and grade=$2`, [user.id, grade])
  const noteMap = Object.fromEntries(notes.map(n => [n.key, { notes: n.notes, version: n.version, updatedAt: n.updated_at }]))
  const overrides = ref ? new Set((await q.query<{ item_id: string }>('select item_id::text from cookbook_quarter_lessons where quarter_id=$1', [ref.quarterId])).map(r => r.item_id)) : new Set<string>()
  const open = new Set(shared ? shared.lists[0].slice(shared.start).map(e => e.id) : ref ? ref.entries.slice(movableFrom(ref.entries)).map(e => e.id) : [])
  const sequence = (ref?.entries ?? []).map(e => {
    const it = e.itemId ? byItem.get(e.itemId) : undefined
    const week = weekOf(dates, e.plannedDate)
    return {
      entryId: e.id, position: e.position, itemId: e.itemId, key: it?.key ?? null, kind: e.kind, origin: e.origin,
      title: it?.title ?? e.label ?? e.kind, plannedDate: e.plannedDate, week, world: worldOfWeek(week), worldName: it?.world ?? '',
      status: e.status === 'planned' && e.publishedAt ? 'published' : e.status, movable: open.has(e.id) && !frozen(e),
      hasNotes: Boolean(it && noteMap[it.key]), quarterVersion: Boolean(e.itemId && overrides.has(e.itemId)), past: Boolean(e.plannedDate && e.plannedDate < today),
    }
  })
  const history = await q.query<{ id: string; scope: string; created_at: string; undone_at: string | null; undo_of: string | null; moved: number }>(
    `select id::text, scope, created_at::text, undone_at::text, undo_of::text, coalesce(jsonb_array_length(after->'moved'), 0) as moved
       from cookbook_sequence_changes where owner_id=$1 and grade=$2 order by created_at desc limit 12`, [user.id, grade])
  const [quarter] = ref ? await q.query<{ id: string; name: string; start: string; end: string }>(`select id::text, name, starts_on::text as start, ends_on::text as end from curriculum_quarters where id=$1`, [ref.quarterId]) : []
  return {
    grade, today, quarter: quarter ?? null, consistent, classes: plans.map(p => ({ id: p.id, name: p.name, version: p.version })),
    sequence, master: items.map(i => ({ id: i.id, key: i.key, sequence: i.sequence, kind: i.kind, title: i.title, world: i.world, hasNotes: Boolean(noteMap[i.key]) })),
    notes: noteMap, history,
  }
}

/** One lesson for the editor: master fields, the current quarter's version (if any), notes and recent reflections. */
export async function cookbookLesson(q: Queryable, user: SessionUser, itemId: string) {
  staff(user)
  await ready(q)
  const [it] = await q.query<{ id: string; grade: string; key: string; version: number; content: EditableContent; title: string; template_id: string | null }>(
    `select id::text, grade, curriculum_key as key, version, content, title, template_id::text from curriculum_items where id=$1 and owner_id=$2`, [itemId, user.id])
  if (!it) throw new GameError('Lesson not found')
  await assertGrade(q, user, it.grade)
  const quarterId = await activeQuarter(q, user, it.grade)
  const [ov] = quarterId ? await q.query<{ content: EditableContent; version: number }>('select content, version from cookbook_quarter_lessons where quarter_id=$1 and item_id=$2', [quarterId, it.id]) : []
  const [n] = await q.query<{ notes: LessonNotes; version: number }>('select notes, version from cookbook_notes where owner_id=$1 and curriculum_key=$2', [user.id, it.key])
  const reflections = await q.query<{ id: string; taught_on: string; body: string; classroom: string | null }>(
    `select r.id::text, r.taught_on::text, r.body, c.name as classroom from cookbook_reflections r left join classrooms c on c.id=r.classroom_id
      where r.owner_id=$1 and r.curriculum_key=$2 order by r.taught_on desc, r.created_at desc limit 20`, [user.id, it.key])
  const links = await q.query<{ kind: string; label: string; url: string | null }>(`select kind, label, url from curriculum_links where item_id=$1 order by created_at`, [it.id]).catch(() => [])
  return {
    id: it.id, grade: it.grade, key: it.key, version: it.version, title: it.title, fields: fieldsOf(it.content),
    expectedAnswer: String((it.content as Record<string, unknown>).expectedAnswer ?? ''), gradingGuidance: String((it.content as Record<string, unknown>).gradingGuidance ?? ''),
    resources: String((it.content as Record<string, unknown>).resources ?? ''), openingMode: String((it.content as Record<string, unknown>).openingMode ?? ''),
    quarter: ov ? { quarterId, version: ov.version, fields: fieldsOf(ov.content) } : null, quarterId,
    notes: n?.notes ?? {}, notesVersion: n?.version ?? 0, reflections, links,
  }
}

/** The quarter the teacher's classes of this grade are planned in (the pacing plans' quarter). */
export async function activeQuarter(q: Queryable, user: SessionUser, grade: string): Promise<string | null> {
  const [r] = await q.query<{ quarter_id: string }>(
    `select p.quarter_id::text from pacing_plans p join classrooms c on c.id=p.classroom_id join curriculum_quarters cq on cq.id=p.quarter_id
      where c.teacher_id=$1 and c.campaign_grade=$2 and c.active order by cq.ends_on desc limit 1`, [user.id, grade])
  return r?.quarter_id ?? null
}

// ---------------------------------------------------------------- notes and reflections

export async function saveNotes(q: Queryable, user: SessionUser, input: { key: string; notes: unknown; version: number }) {
  staff(user)
  await ready(q)
  const notes = cleanNotes(input.notes)
  const [it] = await q.query<{ grade: string }>('select grade from curriculum_items where owner_id=$1 and curriculum_key=$2', [user.id, String(input.key)])
  if (!it) throw new GameError('Lesson not found')
  await assertGrade(q, user, it.grade)
  await q.query(`select pg_advisory_xact_lock(hashtextextended('cookbook-notes:' || $1 || ':' || $2, 0))`, [user.id, input.key])
  const [cur] = await q.query<{ version: number; notes: LessonNotes }>('select version, notes from cookbook_notes where owner_id=$1 and curriculum_key=$2', [user.id, input.key])
  if ((cur?.version ?? 0) !== Number(input.version)) throw new GameError('These notes changed on another device. Reload before saving.')
  if (cur && JSON.stringify(cur.notes) === JSON.stringify(notes)) return { version: cur.version }
  const version = (cur?.version ?? 0) + 1
  if (cur) await q.query('insert into cookbook_note_versions(owner_id, curriculum_key, version, notes) values ($1,$2,$3,$4::jsonb) on conflict do nothing', [user.id, input.key, cur.version, JSON.stringify(cur.notes)])
  await q.query(`insert into cookbook_notes(owner_id, curriculum_key, grade, notes, version) values ($1,$2,$3,$4::jsonb,$5)
    on conflict (owner_id, curriculum_key) do update set notes=excluded.notes, version=excluded.version, updated_at=now()`, [user.id, input.key, it.grade, JSON.stringify(notes), version])
  await audit(q, user.id, 'cookbook.notes', 'app_user', user.id, { key: input.key, version })
  return { version }
}

export async function addReflection(q: Queryable, user: SessionUser, input: { key: string; body: string; taughtOn?: string; classroomId?: string | null }) {
  staff(user)
  await ready(q)
  const body = String(input.body ?? '').trim()
  if (!body || body.length > 4000) throw new GameError('Write a reflection (up to 4,000 characters)')
  const [it] = await q.query<{ grade: string }>('select grade from curriculum_items where owner_id=$1 and curriculum_key=$2', [user.id, String(input.key)])
  if (!it) throw new GameError('Lesson not found')
  await assertGrade(q, user, it.grade)
  const today = schoolDate(new Date()), on = input.taughtOn && /^\d{4}-\d{2}-\d{2}$/.test(input.taughtOn) ? input.taughtOn : today
  if (on > today) throw new GameError('Reflections are for lessons already taught')
  let cls: string | null = null
  if (input.classroomId) {
    const [c] = await q.query<{ id: string }>('select id::text from classrooms where id=$1 and teacher_id=$2', [input.classroomId, user.id])
    if (!c) throw new GameError('Choose one of your classes'); cls = c.id
  }
  const [r] = await q.query<{ id: string }>('insert into cookbook_reflections(owner_id, curriculum_key, taught_on, classroom_id, body) values ($1,$2,$3,$4,$5) returning id::text', [user.id, input.key, on, cls, body])
  return { id: r.id }
}

// ---------------------------------------------------------------- lesson display edits with save scope

/** Save a lesson's display content: today only (chosen classes), current quarter (all classes of the grade, this
 *  quarter only) or permanent (master curriculum). For permanent, `quarterChoice` decides whether an existing current-
 *  quarter version is replaced ('apply') or kept ('keep'). Published displays, Bell Work and student work keep their copies. */
export async function saveLessonScoped(q: Queryable, user: SessionUser, input: { itemId: string; scope: string; fields: unknown; version: number; targets?: Target[]; quarterChoice?: 'apply' | 'keep' }) {
  staff(user)
  await ready(q)
  const [it] = await q.query<{ id: string; grade: string; key: string; content: EditableContent }>('select id::text, grade, curriculum_key as key, content from curriculum_items where id=$1 and owner_id=$2', [input.itemId, user.id])
  if (!it) throw new GameError('Lesson not found')
  await assertGrade(q, user, it.grade)
  if (input.scope === 'permanent') {
    const r = await saveLessonPermanently(q, user, it.id, Number(input.version), input.fields)
    const quarterId = await activeQuarter(q, user, it.grade)
    if (quarterId && input.quarterChoice !== 'keep') await q.query('delete from cookbook_quarter_lessons where quarter_id=$1 and item_id=$2', [quarterId, it.id])
    return { scope: 'permanent', version: r.version, changed: r.changed }
  }
  if (input.scope === 'today') {
    const r = await saveToday(q, user, it.id, input.targets ?? [], { ...(input.fields as object), announcements: (input.fields as Record<string, unknown>)?.announcements ?? '' })
    return { scope: 'today', classes: r }
  }
  if (input.scope !== 'quarter') throw new GameError('Choose Today only, Current quarter or Permanent curriculum')
  const quarterId = await activeQuarter(q, user, it.grade)
  if (!quarterId) throw new GameError('No current quarter plan for this grade. Create pacing plans first, or save permanently.')
  const f = lessonFieldsInput.parse(input.fields)
  const [cur] = await q.query<{ content: EditableContent; version: number }>('select content, version from cookbook_quarter_lessons where quarter_id=$1 and item_id=$2 for update', [quarterId, it.id])
  if ((cur?.version ?? 0) !== Number(input.version)) throw new GameError('This quarter version changed on another device. Reload before saving.')
  const { content, changed } = applyEdit(cur?.content ?? it.content, f, new Date().toISOString(), user.id)
  if (!changed.length && cur) return { scope: 'quarter', version: cur.version, changed: [] }
  const version = (cur?.version ?? 0) + 1
  await q.query(`insert into cookbook_quarter_lessons(quarter_id, item_id, content, version, updated_by) values ($1,$2,$3::jsonb,$4,$5)
    on conflict (quarter_id, item_id) do update set content=excluded.content, version=excluded.version, updated_by=excluded.updated_by, updated_at=now()`, [quarterId, it.id, JSON.stringify(content), version, user.id])
  await audit(q, user.id, 'cookbook.quarter-edit', 'curriculum-item', it.id, { quarterId, version, fields: changed })
  return { scope: 'quarter', version, changed }
}

/** Drop the current-quarter version so the lesson follows the master curriculum again. */
export async function clearQuarterVersion(q: Queryable, user: SessionUser, itemId: string) {
  staff(user)
  await ready(q)
  const [it] = await q.query<{ grade: string }>('select grade from curriculum_items where id=$1 and owner_id=$2', [itemId, user.id])
  if (!it) throw new GameError('Lesson not found')
  const quarterId = await activeQuarter(q, user, it.grade)
  if (quarterId) await q.query('delete from cookbook_quarter_lessons where quarter_id=$1 and item_id=$2', [quarterId, itemId])
  await audit(q, user.id, 'cookbook.quarter-clear', 'curriculum-item', itemId, { quarterId })
  return { ok: true }
}

// ---------------------------------------------------------------- sequencing (drag and drop, up/down, keyboard)

/** One change of a grade's order at a time (a reorder or its undo). Taken before any lesson or class. */
const holdSequence = (q: Queryable, user: SessionUser, grade: string) => q.query(`select pg_advisory_xact_lock(hashtextextended('cookbook-seq:' || $1 || ':' || $2, 0))`, [user.id, grade])
type ReorderInput = { grade: string; scope: ReorderScope; order: string[] }
/**
 * `order` lists the reference class's upcoming entry ids (the movable part of the sequence) in the new order. Every
 * class of the grade gets the same order (their plans are identical by construction; a difference blocks the change).
 * Permanent: the master curriculum sequence is reordered to match (items not moved keep their places).
 */
async function reorder(q: Queryable, user: SessionUser, raw: ReorderInput, apply: boolean, token?: string) {
  staff(user)
  await ready(q)
  const grade = String(raw?.grade ?? ''), scope = raw?.scope
  if (!GRADES.includes(grade)) throw new GameError('Choose a grade')
  if (!['quarter', 'permanent', 'both'].includes(scope)) throw new GameError('Choose where the new order applies')
  if (!Array.isArray(raw.order) || raw.order.length > 600 || raw.order.some(x => typeof x !== 'string')) throw new GameError('Invalid order')
  await assertGrade(q, user, grade)
  if (apply) await holdSequence(q, user, grade)
  const plans = await gradePlans(q, user, grade)
  if (!plans.length) throw new GameError('Create pacing plans for this grade first.')
  const shared = sharedPlan(plans)
  if (!shared) throw new GameError('The class plans for this grade differ. Reconcile them in Pacing before reordering.')
  const tails = shared.lists.map(l => l.slice(shared.start)), tail = tails[0]
  const index = new Map(tail.map((e, i) => [e.id, i]))
  if (raw.order.length !== tail.length || raw.order.some(id => !index.has(id)) || new Set(raw.order).size !== raw.order.length)
    throw new GameError('Only upcoming lessons can be reordered, and the list changed. Refresh and try again.')
  const perm = raw.order.map(id => index.get(id)!)
  const classes = [] as { id: string; name: string; version: number; order: string[]; days: (string | null)[]; changes: { label: string; before: string | null; after: string | null }[]; overflow: number }[]
  // Classes that share the days of these lessons share the new days too: a day one class already used, or does not meet, is not
  // filled for that class alone. Such a class keeps the grade's days and its own list of what it still needs.
  const calendars = scope === 'permanent' ? [] : await Promise.all(plans.map(p => planDates(q, p.id))), daysKey = (k: number) => JSON.stringify(tails[k].map(e => e.plannedDate))
  // The plan of a class that is behind may be open earlier than the grade: those lessons keep their place.
  const early = (k: number) => plans[k].entries.slice(movableFrom(plans[k].entries)).filter(e => !tails[k].includes(e))
  const sharedDays = (k: number) => {
    const same = plans.map((x, i) => ({ x, i, dates: calendars[i]?.dates ?? [] })).filter(({ i }) => daysKey(i) === daysKey(k)), held = new Set(same.flatMap(({ x }) => x.entries.filter(e => frozen(e) && e.status !== 'skipped').map(e => e.plannedDate)))
    const lead = same[0].i, order = [...early(lead), ...perm.map(i => tails[lead][i])].map(e => e.id), dates = [...new Set(same.flatMap(s => s.dates))].sort().filter(d => !held.has(d))
    const next = new Map(previewOp(plans[lead].entries, dates, { op: 'reorder', order }).entries.map(e => [e.id, e.plannedDate]))
    return perm.map(i => next.get(tails[lead][i].id) ?? null)
  }
  if (scope !== 'permanent') for (const [k, p] of plans.entries()) {
    const order = [...early(k), ...perm.map(i => tails[k][i])].map(e => e.id), days = [...early(k).map(e => e.plannedDate), ...sharedDays(k)]
    const r = await pacingOp(q, user, p.id, { op: 'reorder', order }, { apply: false, days })
    classes.push({ id: p.id, name: p.name, version: r.version, order, days, changes: r.preview.changes.map(c => ({ label: c.label, before: c.before, after: c.after })), overflow: r.preview.overflow.length })
  }
  const master = await masterItems(q, user.id, grade)
  // A lesson taught again is a second day of the same lesson: only the lesson's own day decides its place in the curriculum.
  const lessonsIn = (list: Entry[]) => [...new Set(list.filter(e => e.origin !== 'repeat').map(e => e.itemId).filter((x): x is string => Boolean(x)))]
  const movedBefore = lessonsIn(tail), movedAfter = lessonsIn(perm.map(i => tail[i]))
  const masterIds = master.map(m => m.id)
  const newMaster = scope === 'quarter' ? masterIds : masterOrderFor(masterIds, movedBefore.filter(id => masterIds.includes(id)), movedAfter.filter(id => masterIds.includes(id)))
  const sequenceChanges = newMaster.map((id, i) => ({ id, before: master.find(m => m.id === id)!.sequence, after: i + 1 })).filter((c, i) => masterIds[i] !== newMaster[i] || c.before !== c.after)
    .map(c => ({ ...c, title: master.find(m => m.id === c.id)!.title }))
  const changed = perm.some((v, i) => v !== i)
  const digest = createHash('sha256').update(JSON.stringify([user.id, grade, scope, plans.map(p => [p.id, p.version]), tail.map(e => e.id), raw.order, master.map(m => [m.id, m.sequence, m.version])])).digest('hex')
  const preview = {
    token: digest, changed, scope, classes: classes.map(c => ({ id: c.id, name: c.name, version: c.version, changes: c.changes, overflow: c.overflow })), sequence: sequenceChanges,
    moved: perm.filter((v, i) => v !== i).length,
  }
  if (!apply) return { ...preview, changeId: null as string | null }
  if (token !== digest) throw new GameError('The plan changed since your preview. Preview again before saving.')
  if (!changed) throw new GameError('Nothing to change: the order is the same.')
  // Lock order of Confirm All Lessons and every schedule change: lessons first, then the classes by class ID (not by period).
  if (scope !== 'quarter') for (const [i, id] of newMaster.entries()) await q.query('update curriculum_items set sequence=$2, updated_at=now() where id=$1 and owner_id=$3 and sequence<>$2', [id, i + 1, user.id])
  await lockClassSchedule(q, classes.map(c => c.id))
  for (const c of classes) await pacingOp(q, user, c.id, { op: 'reorder', order: c.order }, { apply: true, version: c.version, days: c.days })
  const before = { classes: Object.fromEntries(plans.map((p, k) => [p.id, tails[k].map(e => e.id)])), master: master.map(m => [m.id, m.sequence]) }
  const after = { classes: Object.fromEntries(classes.map(c => [c.id, c.order])), master: newMaster.map((id, i) => [id, i + 1]), moved: perm.filter((v, i) => v !== i) }
  const [row] = await q.query<{ id: string }>('insert into cookbook_sequence_changes(owner_id, grade, scope, before, after) values ($1,$2,$3,$4::jsonb,$5::jsonb) returning id::text',
    [user.id, grade, scope, JSON.stringify(before), JSON.stringify(after)])
  await audit(q, user.id, 'cookbook.reorder', 'app_user', user.id, { grade, scope, change: row.id, moved: preview.moved })
  return { ...preview, changeId: row.id as string | null }
}
export function planReorder(q: Queryable, user: SessionUser, raw: ReorderInput): Promise<ReorderPreview>
export function planReorder(q: Queryable, user: SessionUser, raw: ReorderInput, apply: boolean, token?: string): Promise<ReorderPreview & { changeId: string }>
export async function planReorder(q: Queryable, user: SessionUser, raw: ReorderInput, apply = false, token?: string) {
  return reorder(q, user, raw, apply, token)
}
export type ReorderPreview = Awaited<ReturnType<typeof reorder>>

/** Safe reversal: put back the order before a change, for the lessons that are still upcoming. Lessons taught or published
 *  since keep their history; if the remaining order cannot be restored, nothing changes and the teacher is told why. */
export async function undoReorder(q: Queryable, user: SessionUser, changeId: string, apply = false, token?: string) {
  staff(user)
  await ready(q)
  const [ch] = await q.query<{ id: string; grade: string; scope: ReorderScope; before: { classes: Record<string, string[]>; master: [string, number][] }; undone_at: string | null }>(
    'select id::text, grade, scope, before, undone_at::text from cookbook_sequence_changes where id=$1 and owner_id=$2', [changeId, user.id])
  if (!ch) throw new GameError('Change not found')
  if (ch.undone_at) throw new GameError('That change was already undone.')
  if (apply) await holdSequence(q, user, ch.grade)
  const plans = await gradePlans(q, user, ch.grade)
  if (!plans.length && ch.scope !== 'permanent') throw new GameError('No class plans for this grade.')
  const ref = plans[0]
  let order: string[] = []
  if (ref && ch.scope !== 'permanent') {
    const shared = sharedPlan(plans)
    if (!shared) throw new GameError('The class plans for this grade differ. Reconcile them in Pacing before reordering.')
    const tail = shared.lists[0].slice(shared.start).map(e => e.id), want = ch.before.classes[ref.id] ?? []
    order = [...want.filter(id => tail.includes(id)), ...tail.filter(id => !want.includes(id))]
  }
  if (ch.scope === 'permanent') {
    const digest = createHash('sha256').update(JSON.stringify([user.id, ch.id, ch.before.master])).digest('hex')
    if (!apply) return { token: digest, scope: ch.scope, classes: [], sequence: ch.before.master.length, moved: 0 }
    if (token !== digest) throw new GameError('Preview the undo again.')
    for (const [id, seq] of ch.before.master) await q.query('update curriculum_items set sequence=$2, updated_at=now() where id=$1 and owner_id=$3', [id, seq, user.id])
    await q.query('update cookbook_sequence_changes set undone_at=now() where id=$1', [ch.id])
    await audit(q, user.id, 'cookbook.reorder-undo', 'app_user', user.id, { grade: ch.grade, change: ch.id })
    return { token: digest, undone: true }
  }
  const p = await planReorder(q, user, { grade: ch.grade, scope: 'quarter', order }, false)
  if (!apply) return p
  if (token !== p.token) throw new GameError('Preview the undo again.')
  // Lessons before classes, as in reorder(): hold the lessons that are put back below.
  if (ch.scope === 'both') await q.query('select 1 from curriculum_items where id=any($1::uuid[]) and owner_id=$2 order by sequence, id for no key update', [ch.before.master.map(m => m[0]), user.id])
  if (p.changed) await planReorder(q, user, { grade: ch.grade, scope: 'quarter', order }, true, p.token)
  if (ch.scope === 'both') for (const [id, seq] of ch.before.master) await q.query('update curriculum_items set sequence=$2, updated_at=now() where id=$1 and owner_id=$3', [id, seq, user.id])
  await q.query('update cookbook_sequence_changes set undone_at=now() where id=$1', [ch.id])
  await audit(q, user.id, 'cookbook.reorder-undo', 'app_user', user.id, { grade: ch.grade, change: ch.id })
  return { ...p, undone: true }
}

// ---------------------------------------------------------------- export

/** Private backup (documented in docs/classroom-experience/COOKBOOK_FORMAT.md): the teacher's own curriculum, notes and
 *  reflections. Contains private notes, so it is offered as a private download only. Holds no student data. */
export async function cookbookBackup(q: Queryable, user: SessionUser) {
  staff(user)
  await ready(q)
  const grades: Record<string, unknown> = {}
  for (const grade of GRADES) {
    const items = await masterItems(q, user.id, grade)
    if (!items.length) continue
    const notes = await q.query<{ key: string; notes: LessonNotes; version: number }>('select curriculum_key as key, notes, version from cookbook_notes where owner_id=$1 and grade=$2', [user.id, grade])
    const reflections = await q.query<{ key: string; taught_on: string; body: string }>(
      `select r.curriculum_key as key, r.taught_on::text, r.body from cookbook_reflections r join curriculum_items i on i.curriculum_key=r.curriculum_key and i.owner_id=r.owner_id
        where r.owner_id=$1 and i.grade=$2 order by r.taught_on`, [user.id, grade])
    grades[grade] = {
      lessons: items.map(i => ({ curriculumKey: i.key, sequence: i.sequence, kind: i.kind, title: i.title, content: i.content, notes: notes.find(n => n.key === i.key)?.notes ?? {} })),
      reflections: reflections.map(r => ({ curriculumKey: r.key, taughtOn: r.taught_on, body: r.body })),
    }
  }
  await audit(q, user.id, 'cookbook.backup', 'app_user', user.id, { grades: Object.keys(grades) })
  return { format: 'dungeon404-cookbook', formatVersion: 1, exportedAt: new Date().toISOString(), private: true, grades }
}

/** Shareable sequence CSV for one grade: order, dates, weeks and status only (no notes, answers or guidance). */
export async function sequenceExport(q: Queryable, user: SessionUser, grade: string) {
  const v = await cookbookView(q, user, grade)
  if (!v) throw new GameError('The Cookbook needs migration 102 (pending review).')
  return sequenceCsv(v.sequence.map(s => ({ position: s.position, key: s.key, kind: s.kind, title: s.title, plannedDate: s.plannedDate, week: s.week, status: s.status })))
}

/** Restore notes from a private backup: preview by default; only lessons that exist (same curriculum key) are touched. */
export async function restoreNotes(q: Queryable, user: SessionUser, backup: unknown, apply = false) {
  staff(user)
  await ready(q)
  const b = backup as { format?: string; grades?: Record<string, { lessons?: { curriculumKey?: string; notes?: unknown }[] }> }
  if (!b || b.format !== 'dungeon404-cookbook') throw new GameError('Choose a Dungeon 404 Cookbook backup file')
  const rows: { key: string; notes: LessonNotes; status: 'new' | 'changed' | 'same' | 'unknown lesson' }[] = []
  for (const g of Object.values(b.grades ?? {})) for (const l of g.lessons ?? []) {
    if (typeof l.curriculumKey !== 'string') continue
    const notes = cleanNotes(l.notes ?? {})
    if (!Object.keys(notes).length) continue
    const [it] = await q.query('select 1 from curriculum_items where owner_id=$1 and curriculum_key=$2', [user.id, l.curriculumKey])
    if (!it) { rows.push({ key: l.curriculumKey, notes, status: 'unknown lesson' }); continue }
    const [cur] = await q.query<{ notes: LessonNotes }>('select notes from cookbook_notes where owner_id=$1 and curriculum_key=$2', [user.id, l.curriculumKey])
    rows.push({ key: l.curriculumKey, notes, status: !cur ? 'new' : JSON.stringify(cur.notes) === JSON.stringify(notes) ? 'same' : 'changed' })
  }
  if (rows.length > 2000) throw new GameError('Backup too large')
  if (apply) for (const r of rows.filter(r => r.status === 'new' || r.status === 'changed')) {
    const [cur] = await q.query<{ version: number }>('select version from cookbook_notes where owner_id=$1 and curriculum_key=$2', [user.id, r.key])
    await saveNotes(q, user, { key: r.key, notes: r.notes, version: cur?.version ?? 0 })
  }
  return { rows: rows.map(r => ({ key: r.key, status: r.status })), applied: apply }
}
