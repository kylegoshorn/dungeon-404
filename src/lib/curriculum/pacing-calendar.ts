// Curriculum Pacing Calendar · server. One grade, one quarter, one month view: which lesson is on which day, what was taught,
// and whether the grade is ahead or behind. It reads and changes the existing class plans (pacing_entries) of every class
// of the grade together; there is no second lesson order. Rules: pace-model.ts. Storage for undo and makeups: migration 104.
import { createHash, randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { audit, GameError } from '../game/engine.ts'
import { schoolDate } from '../season/calendar.ts'
import { liveExceptions } from '../calendar/day-settings.ts'
import { exceptionFor, isClosure, KIND_LABEL, schoolYearName, type CalendarException } from '../calendar/academic-model.ts'
import { schoolYears, schoolYearsReady } from '../calendar/school-years.ts'
import { pacingOp, planDates, toEntry, writePlan } from './pacing.ts'
import { frozen, type Entry, type Preview } from './pacing-model.ts'
import { blocks, boardOp, inDateOrder, pace, type BoardOp } from './pace-model.ts'

export const GRADES = ['6th', '7th', '8th'] as const
const staff = (u: SessionUser) => { if (u.role !== 'teacher' && u.role !== 'admin') throw new GameError('Staff only', 403) }
export async function pacingCalendarReady(q: Queryable) {
  const [r] = await q.query<{ ok: boolean }>(`select to_regclass('public.pacing_calendar_changes') is not null as ok`)
  return Boolean(r?.ok)
}
const list = (names: string[]) => (names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names.at(-1))

type Info = { number: number | null; title: string; original: string | null }
type Plan = { id: string; name: string; period: string; active: boolean; version: number; entries: Entry[]; dates: string[]; ownDates: string[]; ownOff: string[] }
/** The teacher's class plans of one grade in one quarter, in a fixed order, each with its school days. */
async function loadPlans(q: Queryable, user: SessionUser, grade: string, quarterId: string, exceptions: CalendarException[]) {
  const rows = await q.query<{ id: string; name: string; period: string | null; active: boolean; version: number }>(
    `select c.id::text, c.name, c.period::text, c.active, p.version from pacing_plans p join classrooms c on c.id = p.classroom_id
      where p.quarter_id = $1 and c.teacher_id = $2 and c.campaign_grade = $3 order by c.id`, [quarterId, user.id, grade])
  const info = new Map<string, Info>(), plans: Plan[] = []
  for (const c of rows) {
    const es = await q.query(`select e.*, e.planned_date::text as planned_date, e.completed_on::text as completed_on, i.day_number, i.title as item_title, i.planned_date::text as original
      from pacing_entries e left join curriculum_items i on i.id = e.item_id where e.classroom_id = $1 order by e.position, e.id`, [c.id])
    const cal = await planDates(q, c.id), dates = cal?.dates ?? []
    const ownOff = dates.filter(d => { const e = exceptionFor(exceptions, d, grade, c.id); return Boolean(e && isClosure(e.kind)) })
    for (const e of es) info.set(String(e.id), { number: e.origin === 'curriculum' && e.day_number != null ? Number(e.day_number) : null, title: e.origin !== 'inserted' && e.item_title && e.kind !== 'flex' ? String(e.item_title) : String(e.label || e.kind), original: e.origin === 'curriculum' ? e.original ?? null : null })
    plans.push({ id: c.id, name: c.name, period: c.period ?? '', active: c.active, version: Number(c.version), entries: es.map(toEntry), dates, ownDates: dates.filter(d => !ownOff.includes(d)), ownOff })
  }
  return { plans, info }
}
const structure = (p: Plan) => JSON.stringify(p.entries.map(e => [e.itemId, e.origin, e.kind, e.label, e.status === 'skipped']))
const placed = (p: Plan) => JSON.stringify([structure(p), p.entries.map(e => [e.plannedDate, e.sameDay]), p.dates])
export const classLabel = (p: { name: string; period: string }) => (p.period ? `Period ${p.period}` : p.name)

/** The shared plan of the grade: the first class's rows, taught or prepared as soon as one class has it. */
function shared(plans: Plan[]): Entry[] {
  return plans[0].entries.map((e, i) => {
    const all = plans.map(p => p.entries[i])
    return { ...e, status: e.status === 'skipped' ? 'skipped' : all.some(x => x.status === 'completed') ? 'completed' : 'planned',
      completedOn: all.map(x => x.completedOn).filter(Boolean).sort()[0] ?? null, publishedAt: all.map(x => x.publishedAt).filter(Boolean).sort()[0] ?? null }
  })
}
/** Lessons one class still needs: another class of the grade had them, or this class was off on their day. */
function missed(plans: Plan[], p: Plan, today: string) {
  return p.entries.map((e, i) => ({ e, i })).filter(({ e, i }) => e.status === 'planned' && (plans.some(x => x !== p && x.entries[i]?.status === 'completed') || (e.plannedDate != null && e.plannedDate < today && p.ownOff.includes(e.plannedDate))))
}

/** Everything the page shows for one grade and one quarter. Teacher only; reads only. */
export async function pacingCalendar(q: Queryable, user: SessionUser, want: { grade?: string; quarterId?: string } = {}, today = schoolDate(new Date())) {
  staff(user)
  const quarters = await q.query<{ id: string; name: string; start: string; end: string; grades: string[] }>(
    `select cq.id::text, cq.name, cq.starts_on::text as start, cq.ends_on::text as "end",
        coalesce((select array_agg(distinct c.campaign_grade) from pacing_plans p join classrooms c on c.id = p.classroom_id where p.quarter_id = cq.id and c.teacher_id = $1), '{}') as grades
      from curriculum_quarters cq where cq.owner_id = $1 order by cq.starts_on, cq.id`, [user.id])
  const years = await schoolYearsReady(q) ? await schoolYears(q, user.id) : []
  const slotOf = (id: string) => { for (const y of years) for (const s of y.slots) if (s.curriculumQuarterId === id) return { year: y.startYear, number: s.number }; return null }
  const options = quarters.map(x => { const s = slotOf(x.id); return { ...x, yearName: s ? schoolYearName(s.year) : null, number: s?.number ?? null } })
  const own = await q.query<{ grade: string }>('select distinct campaign_grade as grade from classrooms where teacher_id = $1 and active', [user.id])
  const grades = GRADES.filter(g => own.some(o => o.grade === g) || quarters.some(x => x.grades.includes(g)))
  const grade = grades.find(g => g === want.grade) ?? grades[0] ?? '6th'
  const quarter = options.find(x => x.id === want.quarterId) ?? options.find(x => x.start <= today && x.end >= today) ?? options.find(x => x.start > today) ?? options.at(-1) ?? null
  const ready = await pacingCalendarReady(q), base = { today, grades, grade, quarters: options, quarter, ready }
  if (!quarter) return { ...base, board: null }
  const exceptions = await calendarExceptions(q, user.id), { plans, info } = await loadPlans(q, user, grade, quarter.id, exceptions)
  if (!plans.length) return { ...base, board: null }

  const ref = plans[0], aligned = plans.every(p => placed(p) === placed(ref)), sameLessons = plans.every(p => structure(p) === structure(ref))
  const rows = sameLessons ? shared(plans) : ref.entries
  const original = (p: Plan) => new Map(p.entries.map(e => [e.id, info.get(e.id)?.original ?? null]))
  const makeups = ready ? await q.query<{ id: string; classroom_id: string; entry_id: string; day: string }>(
    `select m.id::text, m.classroom_id::text, m.entry_id::text, m.planned_for::text as day from pacing_class_makeups m join pacing_entries e on e.id = m.entry_id and e.status = 'planned'
      where m.classroom_id = any($1::uuid[]) and m.removed_at is null order by m.planned_for`, [plans.map(p => p.id)]) : []
  const changes = ready ? await q.query<{ id: string; kind: string; summary: string; at: string; undone: boolean }>(
    `select id::text, kind, summary, created_at::text as at, undone_at is not null as undone from pacing_calendar_changes where owner_id = $1 and grade = $2 and quarter_id = $3 order by created_at desc, id limit 12`, [user.id, grade, quarter.id]) : []
  const dates = new Set(ref.dates)
  const days: Record<string, { tag: 'off' | 'delay' | 'normal' | 'custom'; label: string }> = {}
  for (let d = quarter.start; d <= quarter.end; d = nextDay(d)) {
    const w = new Date(d + 'T12:00:00Z').getUTCDay(); if (w === 0 || w === 6) continue
    const e = exceptionFor(exceptions, d, grade)
    if (!dates.has(d)) days[d] = { tag: 'off', label: e && isClosure(e.kind) ? e.label || (e.kind === 'school-closure' || e.kind === 'non-instructional' ? 'Off' : KIND_LABEL[e.kind]) : 'Off' }
    else if (e && e.kind === 'two-hour-delay') days[d] = { tag: 'delay', label: 'Two-hour delay' }
    else if (e && e.kind === 'normal') days[d] = { tag: 'normal', label: 'Normal schedule' }
    else if (e && !isClosure(e.kind)) days[d] = { tag: 'custom', label: e.customType || KIND_LABEL[e.kind] }
  }
  const editable = ready && quarter.end >= today && plans.every(p => p.active)
  return {
    ...base,
    board: {
      editable, aligned, sameLessons, dates: ref.dates, days,
      rows: rows.map((e, i) => ({ id: e.id, number: info.get(e.id)!.number, title: info.get(e.id)!.title, label: e.label, kind: e.kind, origin: e.origin, date: e.plannedDate, original: info.get(e.id)!.original, status: e.status,
        prepared: Boolean(e.publishedAt), completedOn: e.completedOn, fixed: frozen(e), taught: sameLessons ? plans.filter(p => p.entries[i].status === 'completed').map(p => p.id) : [] })),
      pace: pace(rows, original(ref), ref.dates, today),
      classes: plans.map(p => ({
        id: p.id, name: p.name, label: classLabel(p), version: p.version, off: p.ownOff, pace: pace(p.entries, original(p), p.ownDates, today),
        differs: placed(p) !== placed(ref), sameLessons: structure(p) === structure(ref),
        needs: sameLessons ? missed(plans, p, today).map(({ e, i }) => { const m = makeups.find(m => m.entry_id === e.id); return { row: ref.entries[i].id, date: e.plannedDate, makeup: m ? { id: m.id, day: m.day, open: p.ownDates.includes(m.day) } : null } }) : [],
      })),
      changes: changes.map(c => ({ ...c, undoable: editable && !c.undone })),
    },
  }
}
export type PacingCalendarData = Awaited<ReturnType<typeof pacingCalendar>>
export type Board = NonNullable<PacingCalendarData['board']>
const nextDay = (d: string) => new Date(Date.parse(d + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10)
async function calendarExceptions(q: Queryable, ownerId: string) {
  const [r] = await q.query<{ ok: boolean }>(`select to_regclass('public.academic_calendar_exceptions') is not null as ok`)
  return r?.ok ? liveExceptions(q, ownerId) : []
}

// ---------------------------------------------------------------- changes

const day = z.iso.date(), id = z.uuid()
const scope = { grade: z.enum(GRADES), quarterId: id }
export const changeInput = z.discriminatedUnion('op', [
  z.object({ ...scope, op: z.literal('place'), id, to: day }).strict(),
  z.object({ ...scope, op: z.literal('swap'), id, with: id }).strict(),
  z.object({ ...scope, op: z.literal('insert'), id, to: day }).strict(),
  z.object({ ...scope, op: z.literal('delay'), id, to: day }).strict(),
  z.object({ ...scope, op: z.literal('use'), id, to: day }).strict(),
  z.object({ ...scope, op: z.literal('repeat'), id, to: day }).strict(),
  z.object({ ...scope, op: z.literal('add'), kind: z.enum(['makeup', 'review', 'flex']), label: z.string().trim().max(120).default(''), to: day }).strict(),
  z.object({ ...scope, op: z.literal('skip'), id, close: z.boolean() }).strict(),
  // Taught: for the classes that really had the lesson. A class that did not stays behind and is shown.
  z.object({ ...scope, op: z.literal('complete'), id, classes: z.array(id).min(1).max(40), on: day }).strict(),
  // One class catches up on a day of its own; the grade's plan does not change.
  z.object({ ...scope, op: z.literal('class-makeup'), id, classroomId: id, to: day.nullable() }).strict(),
  // One class plan with other dates follows the grade's dates again.
  z.object({ ...scope, op: z.literal('align'), classroomId: id }).strict(),
])
export type PacingChange = z.input<typeof changeInput>
type Touched = { id: string; before: { date: string | null; status: Entry['status']; sameDay: boolean; prev?: string | null } | null; after: { date: string | null; status: Entry['status']; sameDay: boolean } }
type Detail = { classes: Record<string, Touched[]> }

const dayName = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })

/** Holds the plan of every class of the grade, in the order every other schedule change uses, so nothing moves meanwhile. */
async function lockPlans(q: Queryable, user: SessionUser, grade: string, quarterId: string) {
  const ids = (await q.query<{ id: string }>('select p.classroom_id::text as id from pacing_plans p join classrooms c on c.id = p.classroom_id where p.quarter_id = $1 and c.teacher_id = $2 and c.campaign_grade = $3 order by p.classroom_id', [quarterId, user.id, grade])).map(r => r.id)
  for (const c of ids.sort()) await q.query("select pg_advisory_xact_lock(hashtextextended('pacing:'||$1,0))", [c])
  return ids
}
async function board(q: Queryable, user: SessionUser, grade: string, quarterId: string, today: string) {
  const [quarter] = await q.query<{ name: string; end: string }>('select name, ends_on::text as "end" from curriculum_quarters where id = $1 and owner_id = $2', [quarterId, user.id])
  if (!quarter) throw new GameError('Quarter not found')
  if (quarter.end < today) throw new GameError('That quarter is finished. Its lessons are history and cannot be changed.')
  const { plans, info } = await loadPlans(q, user, grade, quarterId, await calendarExceptions(q, user.id))
  if (!plans.length) throw new GameError('Create the lesson plans of this grade first.')
  if (plans.some(p => !p.active)) throw new GameError('A class of this plan is archived. Its lessons are history and cannot be changed.')
  return { plans, info }
}

/** Preview (apply=false) or save (apply=true with the preview's token) one change for the whole grade. One transaction. */
export async function changePacing(q: Queryable, user: SessionUser, raw: unknown, apply = false, token?: string, today = schoolDate(new Date())) {
  staff(user)
  if (!(await pacingCalendarReady(q))) throw new GameError('The Curriculum Pacing Calendar needs database migration 104 (pending review).')
  const parsed = changeInput.safeParse(raw)
  if (!parsed.success) throw new GameError('Choose a lesson and a day first.')
  const p = parsed.data
  if (apply) await lockPlans(q, user, p.grade, p.quarterId)
  const { plans, info } = await board(q, user, p.grade, p.quarterId, today), ref = plans[0]
  const same = plans.every(x => structure(x) === structure(ref)), aligned = plans.every(x => placed(x) === placed(ref))
  if (!same || (!aligned && !['align', 'complete', 'class-makeup'].includes(p.op))) throw new GameError(`The ${p.grade} grade classes have different plans. Bring them back together first.`)
  const rows = shared(plans), index = new Map(ref.entries.map((e, i) => [e.id, i]))
  const at = (x: string) => { const i = index.get(x); if (i === undefined) throw new GameError('That lesson is not in this plan any more. Reload the calendar.'); return i }
  const title = (i: number) => info.get(ref.entries[i].id)!, nameOf = (i: number) => { const t = title(i); return t.number != null ? `Lesson ${t.number}: ${t.title}` : t.title }
  const classOf = (x: string) => { const c = plans.find(c => c.id === x); if (!c) throw new GameError('That class is not part of this grade plan.'); return c }

  const detail: Detail = { classes: {} }
  let preview: Preview | null = null, summary = '', result: { classroomId: string; entries: Entry[] }[] = [], classes: string[] = plans.map(classLabel)
  const note: string[] = []
  if (p.op === 'complete') {
    if (p.on > today) throw new GameError('A lesson can be marked taught on or after the day it is taught.')
    const i = at(p.id), chosen = [...new Set(p.classes)].map(classOf)
    if (ref.entries[i].status === 'skipped') throw new GameError('That lesson was skipped.')
    if (chosen.some(c => c.entries[i].status !== 'planned')) throw new GameError('That lesson is already marked taught for a chosen class. Reload the calendar.')
    const rest = plans.filter(c => !chosen.includes(c) && c.entries[i].status === 'planned')
    classes = chosen.map(classLabel); summary = `${nameOf(i)}: taught on ${dayName(p.on)}${rest.length || chosen.length < plans.length ? ` for ${list(classes)}` : ''}`.slice(0, 300)
    if (rest.length) note.push(`${list(rest.map(classLabel))} ${rest.length === 1 ? 'still needs' : 'still need'} this lesson.`)
    for (const c of chosen) detail.classes[c.id] = [{ id: c.entries[i].id, before: snap(c.entries[i]), after: { ...snap(c.entries[i]), status: 'completed' } }]
  } else if (p.op === 'class-makeup') {
    const i = at(p.id), c = classOf(p.classroomId), e = c.entries[i]
    classes = [classLabel(c)]
    if (e.status !== 'planned') throw new GameError(`${classLabel(c)} already has that lesson.`)
    if (!missed(plans, c, today).some(m => m.i === i)) throw new GameError('The other classes have not had that lesson yet. Move the lesson for the whole grade instead.')
    if (p.to) {
      if (p.to < today || !c.ownDates.includes(p.to)) throw new GameError(`${classLabel(c)} has no class on that day.`)
      const there = rows.map((r, k) => ({ r, k })).filter(({ r }) => r.status !== 'skipped' && r.plannedDate === p.to).map(({ k }) => nameOf(k))
      note.push(there.length ? `${classLabel(c)} also has ${list(there)} on that day. The other classes do not change.` : 'The day is open for the grade. The other classes do not change.')
    }
    summary = p.to ? `${classLabel(c)}: makeup of ${nameOf(i)} on ${dayName(p.to)}` : `${classLabel(c)}: makeup day removed for ${nameOf(i)}`
  } else if (p.op === 'align') {
    const c = classOf(p.classroomId), target = plans.find(x => x !== c && placed(x) !== placed(c)) ?? ref
    classes = [classLabel(c)]
    if (placed(c) === placed(target)) throw new GameError('That class already follows the grade’s dates.')
    const after = c.entries.map((e, i) => (frozen(e) ? e : { ...e, plannedDate: target.entries[i].plannedDate, sameDay: target.entries[i].sameDay }))
    const taken = after.find(e => !frozen(e) && e.plannedDate && after.some(x => x !== e && frozen(x) && x.status !== 'skipped' && x.plannedDate === e.plannedDate && !(e.sameDay || x.sameDay)))
    if (taken) throw new GameError(`${classLabel(c)} already had another lesson on ${dayName(taken.plannedDate!)}. Use Class Pacing for this class.`)
    result = [{ classroomId: c.id, entries: after }]
    preview = { entries: after, changes: after.filter((e, i) => e.plannedDate !== c.entries[i].plannedDate).map(e => ({ id: ref.entries[c.entries.findIndex(x => x.id === e.id)].id, label: e.label, before: c.entries.find(x => x.id === e.id)!.plannedDate, after: e.plannedDate })), overflow: [], warnings: [] }
    summary = `${classLabel(c)}: follows the grade’s dates again`
  } else {
    const newId = 'new', op: BoardOp = p.op === 'repeat' ? { op: 'repeat', id: p.id, to: p.to, newId } : p.op === 'add' ? { op: 'add', kind: p.kind, label: p.label, to: p.to, newId } : p.op === 'skip' ? { op: 'skip', id: p.id, close: p.close } : p.op === 'swap' ? { op: 'swap', id: p.id, with: p.with } : { op: p.op, id: p.id, to: p.to }
    try { preview = boardOp(rows, ref.dates, today, op) } catch (e) { throw new GameError((e as Error).message) }
    summary = (p.op === 'add' ? `${preview.entries.find(e => e.id === newId)!.label} added on ${dayName(p.to)}`
      : p.op === 'swap' ? `${nameOf(at(p.id))} and ${nameOf(at(p.with))} swapped`
      : p.op === 'skip' ? `${nameOf(at(p.id))} skipped` : p.op === 'repeat' ? `${nameOf(at(p.id))} again on ${dayName(p.to)}` : `${nameOf(at(p.id))} moved to ${dayName(p.to)}`).slice(0, 300)
    // The same result for every class: matched by place in the plan, so each class keeps its own history and entry ids.
    result = plans.map(c => {
      const fresh = randomUUID()
      return { classroomId: c.id, entries: preview!.entries.map(e => { const i = index.get(e.id); const own = i === undefined ? null : c.entries[i]
        return own ? { ...own, plannedDate: e.plannedDate, sameDay: e.sameDay, position: e.position, status: e.status === 'skipped' ? 'skipped' as const : own.status } : { ...e, id: fresh } }) }
    })
  }
  for (const r of result) {
    const c = classOf(r.classroomId), old = new Map(c.entries.map(e => [e.id, e]))
    detail.classes[c.id] = r.entries.filter(e => { const o = old.get(e.id); return !o || JSON.stringify(snap(o)) !== JSON.stringify(snap(e)) }).map(e => ({ id: e.id, before: old.has(e.id) ? { ...snap(old.get(e.id)!), ...(old.get(e.id)!.plannedDate ? {} : { prev: previous(c.entries, e.id) }) } : null, after: snap(e) }))
  }
  const describe = (x: string, label: string) => { const i = index.get(x); return i !== undefined ? nameOf(i) : p.op === 'repeat' ? `${nameOf(index.get(p.id)!)} (again)` : label }
  const changes = (preview?.changes ?? []).map(c => ({ id: c.id, label: describe(c.id, c.label), before: c.before, after: c.after }))
  const digest = createHash('sha256').update(JSON.stringify([user.id, today, p, plans.map(c => [c.id, c.version, c.dates, c.ownOff, c.entries.map(e => [e.id, e.position, e.plannedDate, e.status, e.publishedAt, e.sameDay])]), changes])).digest('hex')
  const out = { token: digest, summary, classes, changes, overflow: (preview?.overflow ?? []).filter(e => rows.find(r => r.id === e.id)?.plannedDate !== null || e.id === 'new').map(e => describe(e.id, e.label)), note, changeId: null as string | null }
  if (!apply) return out
  if (token !== digest) throw new GameError('The lesson plan or the calendar changed since your preview. Nothing was saved. Look at the new preview first.')
  if (p.op === 'class-makeup') {
    const c = classOf(p.classroomId), e = c.entries[at(p.id)]
    await q.query('update pacing_class_makeups set removed_at = now() where entry_id = $1 and removed_at is null', [e.id])
    if (p.to) await q.query('insert into pacing_class_makeups(classroom_id, entry_id, planned_for, created_by) values ($1,$2,$3,$4)', [c.id, e.id, p.to, user.id])
    await q.query('update pacing_plans set version = version + 1, updated_at = now() where classroom_id = $1', [c.id])
    await audit(q, user.id, 'pacing.class-makeup', 'classroom', c.id, { entry: e.id, day: p.to })
    return out
  }
  if (p.op === 'complete') for (const x of Object.keys(detail.classes)) await pacingOp(q, user, x, { op: 'complete', id: classOf(x).entries[at(p.id)].id, on: p.on }, { apply: true, version: classOf(x).version })
  else for (const r of result) {
    await writePlan(q, user, r.classroomId, classOf(r.classroomId).entries, r.entries, undefined)
    await q.query('update pacing_plans set version = version + 1, updated_at = now() where classroom_id = $1', [r.classroomId])
    await audit(q, user.id, `pacing.calendar-${p.op}`, 'classroom', r.classroomId, { grade: p.grade, moved: changes.length })
  }
  const [row] = await q.query<{ id: string }>('insert into pacing_calendar_changes(owner_id, grade, quarter_id, kind, summary, school_day, detail) values ($1,$2,$3,$4,$5,$6,$7::jsonb) returning id::text',
    [user.id, p.grade, p.quarterId, p.op, summary, today, JSON.stringify(detail)])
  return { ...out, changeId: row.id }
}
/** The entry before this one in the plan's order: a lesson without a day has no other place to go back to. */
const previous = (es: Entry[], id: string) => { const list = [...es].sort((a, b) => a.position - b.position); return list[list.findIndex(e => e.id === id) - 1]?.id ?? null }
const snap = (e: Entry) => ({ date: e.plannedDate, status: e.status, sameDay: e.sameDay })

/** Puts one change back. Only if nothing it touched has moved, been prepared or been taught since; otherwise nothing changes. */
export async function undoPacing(q: Queryable, user: SessionUser, changeId: string, today = schoolDate(new Date())) {
  staff(user)
  if (!(await pacingCalendarReady(q))) throw new GameError('The Curriculum Pacing Calendar needs database migration 104 (pending review).')
  if (!z.uuid().safeParse(changeId).success) throw new GameError('Change not found')
  const [found] = await q.query<{ grade: string; quarter_id: string }>('select grade, quarter_id::text from pacing_calendar_changes where id = $1 and owner_id = $2', [changeId, user.id])
  if (!found) throw new GameError('Change not found')
  await lockPlans(q, user, found.grade, found.quarter_id)
  const [ch] = await q.query<{ kind: string; summary: string; school_day: string; detail: Detail; undone_at: string | null }>('select kind, summary, school_day::text, detail, undone_at::text from pacing_calendar_changes where id = $1 for update', [changeId])
  if (ch.undone_at) throw new GameError('That change was already undone.')
  const { plans, info } = await board(q, user, found.grade, found.quarter_id, today)
  const title = (e: Entry) => `“${info.get(e.id)?.title ?? e.label}”`
  for (const [classroomId, touched] of Object.entries(ch.detail.classes)) {
    const c = plans.find(x => x.id === classroomId)
    if (!c) throw new GameError('A class of this change is no longer in the grade plan. It cannot be undone.')
    const byId = new Map(touched.map(t => [t.id, t])), removed: string[] = []
    const after = c.entries.flatMap(e => {
      const t = byId.get(e.id)
      if (!t) return [e]
      if (e.plannedDate !== t.after.date || e.status !== t.after.status) throw new GameError(`${title(e)} was changed again since. Undo the later change first.`)
      if (e.publishedAt && ch.kind !== 'complete') throw new GameError(`${title(e)} has been prepared for class since. It stays as it is.`)
      if (!t.before) { removed.push(e.id); return [] }
      const d = t.before.date
      if (d !== t.after.date && d && d >= ch.school_day && d < today) throw new GameError(`${dayName(d)} has passed, so ${title(e)} cannot go back to that day.`)
      if (d !== t.after.date && d && d >= today && !c.dates.includes(d)) throw new GameError(`There is no school on ${dayName(d)} any more, so ${title(e)} cannot go back to that day.`)
      return [{ ...e, plannedDate: d, status: t.before.status, sameDay: t.before.sameDay, ...(ch.kind === 'complete' ? { completedOn: null } : {}) }]
    })
    if (byId.size !== c.entries.filter(e => byId.has(e.id)).length) throw new GameError('A lesson of this change is no longer in the plan. It cannot be undone.')
    // No day may end up with a lesson from this change and one that arrived later.
    for (const b of blocks(after)) if (b.date && b.ids.some(x => byId.has(x)) && b.ids.some(x => !byId.has(x))) {
      const was = b.ids.filter(x => !byId.has(x)).map(x => c.entries.find(e => e.id === x)!), mine = b.ids.filter(x => byId.has(x)).map(x => byId.get(x)!)
      if (mine.some(t => t.before!.date !== t.after.date || t.after.status === 'skipped') && !after.some(e => b.ids.includes(e.id) && e.sameDay)) throw new GameError(`${title(was[0])} is on ${dayName(b.date)} now. Undo the later change first.`)
    }
    if (removed.length) await q.query("delete from pacing_entries where id = any($1::uuid[]) and classroom_id = $2 and origin <> 'curriculum' and status = 'planned' and published_at is null and bell_session_id is null", [removed, c.id])
    const order = after.sort((a, b) => a.position - b.position)
    let waiting = touched.filter(t => t.before && !t.before.date && t.before.prev !== undefined).map(t => order.find(e => e.id === t.id)!)
    for (const e of waiting) order.splice(order.indexOf(e), 1)
    for (let n = 0; waiting.length && n !== waiting.length;) {
      n = waiting.length
      waiting = waiting.filter(e => { const prev = byId.get(e.id)!.before!.prev, i = order.findIndex(x => x.id === prev); if (prev !== null && i < 0) return true; order.splice(i + 1, 0, e); return false })
    }
    order.push(...waiting)
    for (const e of inDateOrder(order.map((e, i) => ({ ...e, position: i + 1 })))) {
      const now = c.entries.find(x => x.id === e.id)!
      if (JSON.stringify([snap(now), now.position]) === JSON.stringify([snap(e), e.position])) continue
      await q.query(`update pacing_entries set position = $2, planned_date = $3, status = $4, same_day = $5, completed_on = $6, completed_by = case when $4 = 'planned' then null else completed_by end, updated_at = now() where id = $1 and classroom_id = $7`,
        [e.id, e.position, e.plannedDate, e.status, e.sameDay, e.completedOn, c.id])
    }
    await q.query('update pacing_plans set version = version + 1, updated_at = now() where classroom_id = $1', [c.id])
    await audit(q, user.id, 'pacing.calendar-undo', 'classroom', c.id, { change: changeId, kind: ch.kind, entries: touched.length })
  }
  await q.query('update pacing_calendar_changes set undone_at = now() where id = $1', [changeId])
  return { summary: ch.summary, grade: found.grade }
}
