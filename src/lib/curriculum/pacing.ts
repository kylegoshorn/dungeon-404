// Sprint 18 · Class pacing plans (database side). One plan per class period, built from the teacher's curriculum
// and changed only through previewed operations. See pacing-model.ts for the scheduling rules.
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { quarterContent, withContent } from '../cookbook/quarter-content.ts'
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { assertClassroom } from '../access.ts'
import { audit } from '../game/engine.ts'
import { calendarReady } from '../season/server.ts'
import { lessonInput, rowLesson, saveDisplay } from '../classroom/lessons.ts'
import { publishLesson } from '../bell-work/server.ts'
import { closePreparedDays, closuresReady, preparedWork, type ClosureClass, type DayWork } from '../bell-work/day-closure.ts'
import { confirmUnopened, holdPreparedDays } from '../bell-work/school-day.ts'
import { schoolDate } from '../season/calendar.ts'
import { instructionalDates } from './workbook.ts'
import { previewOp, standing, frozen, type Entry, type Op, type Preview } from './pacing-model.ts'
import { staffOnly } from './import.ts'
import { dayLessons, recordMakeup } from './day-plan.ts'

export const toEntry = (r: any): Entry => ({
  id: r.id, itemId: r.item_id, kind: r.kind, origin: r.origin, label: r.label, position: r.position,
  plannedDate: r.planned_date ? String(r.planned_date).slice(0, 10) : null, sameDay: r.same_day, status: r.status,
  completedOn: r.completed_on ? String(r.completed_on).slice(0, 10) : null, publishedAt: r.published_at ? new Date(r.published_at).toISOString() : null,
})

export async function createPlan(q: Queryable, user: SessionUser, classroomId: string, quarterId: string) {
  staffOnly(user)
  const cls = await assertClassroom(q, user, classroomId)
  await q.query("select pg_advisory_xact_lock(hashtextextended('pacing:'||$1,0))", [classroomId])
  const [exists] = await q.query('select 1 from pacing_plans where classroom_id=$1', [classroomId])
  if (exists) throw Error('This class already has a pacing plan. Its history is kept; change it with the pacing tools.')
  const [quarter] = await q.query('select id from curriculum_quarters where id=$1 and owner_id=$2', [quarterId, user.id])
  if (!quarter) throw Error('Quarter not found')
  const items = await q.query(`select id, kind, title, day_number, planned_date::text as planned_date from curriculum_items
    where owner_id=$1 and grade=$2 and retired_at is null order by sequence`, [user.id, cls.campaign_grade])
  if (!items.length) throw Error(`Import a ${cls.campaign_grade} grade pacing guide first.`)
  await q.query('insert into pacing_plans(classroom_id, quarter_id, created_by) values ($1,$2,$3)', [classroomId, quarterId, user.id])
  // An undated, unnumbered row (a flex or wrap-up activity) is suggested for the next school day that the workbook
  // leaves open after the row above it. Numbered lessons without a date stay unscheduled and are flagged as before.
  const cal = await planDates(q, classroomId)
  const used = new Set(items.map(it => it.planned_date).filter(Boolean))
  let after: string | null = null
  for (const it of items) {
    if (it.planned_date) { after = it.planned_date; continue }
    if (it.day_number != null || !cal) continue
    const open = cal.dates.find(d => (!after || d > after) && !used.has(d))
    if (open) { it.planned_date = open; used.add(open); after = open }
  }
  let prev: string | null = null
  for (const [i, it] of items.entries()) {
    await q.query(`insert into pacing_entries(classroom_id, item_id, kind, origin, label, position, planned_date, same_day) values ($1,$2,$3,'curriculum',$4,$5,$6,$7)`,
      [classroomId, it.id, it.kind, it.day_number != null ? `Day ${it.day_number} · ${it.title}` : it.title, i + 1, it.planned_date, Boolean(it.planned_date && it.planned_date === prev)])
    prev = it.planned_date ?? prev
  }
  await audit(q, user.id, 'pacing.create', 'classroom', classroomId, { quarterId, entries: items.length })
  return { entries: items.length }
}

export async function planDates(q: Queryable, classroomId: string, extra: string[] = []) {
  const [p] = await q.query(`select p.extra_days_off, cq.starts_on::text as starts_on, cq.ends_on::text as ends_on, cq.days_off, c.campaign_grade
    from pacing_plans p join curriculum_quarters cq on cq.id=p.quarter_id join classrooms c on c.id=p.classroom_id where p.classroom_id=$1`, [classroomId])
  if (!p) return null
  const off = new Set<string>([...(p.days_off ?? []), ...(p.extra_days_off ?? []), ...extra])
  // Season Control's calendar (holidays, snow days) for this grade also closes days, when that feature is installed.
  if (await calendarReady(q)) {
    const [cal] = await q.query(`select sc.config from season_calendars sc join seasons s on s.id=sc.season_id where s.status='active' and sc.grade=$1`, [p.campaign_grade])
    for (const h of cal?.config?.holidays ?? []) off.add(h)
  }
  return { start: p.starts_on as string, end: p.ends_on as string, daysOff: [...off].sort(), dates: instructionalDates(p.starts_on, p.ends_on, off), extra: (p.extra_days_off ?? []) as string[] }
}

export async function loadPlan(q: Queryable, user: SessionUser, classroomId: string, today = schoolDate(new Date())) {
  staffOnly(user)
  const cls = await assertClassroom(q, user, classroomId)
  const [plan] = await q.query(`select p.*, cq.name as quarter_name from pacing_plans p join curriculum_quarters cq on cq.id=p.quarter_id where p.classroom_id=$1`, [classroomId])
  if (!plan) return { cls, plan: null }
  const rows = await q.query(`select e.*, e.planned_date::text as planned_date, e.completed_on::text as completed_on, i.curriculum_key, i.title as item_title, i.day_number, i.opening_mode, i.template_id, i.content->>'location' as location,
      i.content->>'assessment' as assessment, i.content->>'world' as world, i.content->'tags' as tags, i.content->>'bellWork' as bell_work, i.content->>'openingRoutine' as opening_routine, i.content->>'objective' as objective
    from pacing_entries e left join curriculum_items i on i.id=e.item_id where e.classroom_id=$1 order by e.position`, [classroomId])
  const cal = await planDates(q, classroomId)
  const entries = rows.map(toEntry), at = standing(entries, today)
  // A makeup of this class takes the place of the plan's lesson on its day; that lesson then waits.
  const makeup = (await dayLessons(q, [classroomId], today)).find(l => l.makeupId) ?? null
  if (makeup) at.today = entries.filter(e => e.id === makeup.entryId)
  return { cls, plan, rows, entries, calendar: cal!, standing: at, today, makeup }
}

const opSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('complete'), id: z.uuid(), on: z.iso.date().optional() }),
  z.object({ op: z.literal('repeat'), id: z.uuid() }),
  z.object({ op: z.literal('postpone'), id: z.uuid() }),
  z.object({ op: z.literal('skip'), id: z.uuid() }),
  z.object({ op: z.literal('insert'), afterId: z.uuid().nullable(), kind: z.enum(['flex', 'makeup', 'review']), label: z.string().trim().max(120).default('') }),
  z.object({ op: z.literal('move'), id: z.uuid(), to: z.iso.date() }),
  z.object({ op: z.literal('to-flex'), id: z.uuid() }),
  z.object({ op: z.literal('closure'), date: z.iso.date() }),
  z.object({ op: z.literal('reorder'), order: z.array(z.uuid()).max(600) }),
])
export type PacingOpInput = z.input<typeof opSchema>

/** Save a changed plan of one class (its lock is held by the caller). Completed, skipped and prepared entries are history and refuse any change. */
export async function writePlan(q: Queryable, user: SessionUser, classroomId: string, before: Entry[], after: Entry[], completing?: string) {
  const old = new Map(before.map(e => [e.id, e]))
  for (const e of after) {
    const was = old.get(e.id)
    if (!was) {
      await q.query(`insert into pacing_entries(id, classroom_id, item_id, kind, origin, label, position, planned_date, same_day, status) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [e.id, classroomId, e.itemId, e.kind, e.origin, e.label, e.position, e.plannedDate, e.sameDay, e.status])
      continue
    }
    if (frozen(was) && (was.plannedDate !== e.plannedDate || (was.status !== e.status && !(was.id === completing && was.status === 'planned' && e.status === 'completed')))) throw Error('A completed, skipped or published entry cannot change.')
    if (was.position !== e.position || was.plannedDate !== e.plannedDate || was.status !== e.status || was.kind !== e.kind || was.label !== e.label || was.sameDay !== e.sameDay)
      await q.query(`update pacing_entries set position=$2, planned_date=$3, status=$4, kind=$5, label=$6, same_day=$7, completed_on=$8,
          completed_by=case when $4='completed' and status<>'completed' then $9::uuid else completed_by end, updated_at=now() where id=$1`,
        [e.id, e.position, e.plannedDate, e.status, e.kind, e.label, e.sameDay, e.completedOn, user.id])
  }
}

/** Preview (apply=false) or apply a pacing change. Applying needs the plan version the preview was made from. */
export async function pacingOp(q: Queryable, user: SessionUser, classroomId: string, raw: PacingOpInput, opts: { apply: boolean; version?: number; confirm?: boolean; today?: string; /** The teacher is absent but school is open: a substitute may still use the prepared Bell Work, so it stays. */ absence?: boolean; /** Cookbook only: the days all classes of the grade share after a new order. */ days?: (string | null)[] }) {
  staffOnly(user)
  const cls = await assertClassroom(q, user, classroomId) as unknown as ClosureClass
  const input = opSchema.parse(raw)
  if (opts.apply) await q.query("select pg_advisory_xact_lock(hashtextextended('pacing:'||$1,0))", [classroomId])
  const [plan] = await q.query('select version, extra_days_off from pacing_plans where classroom_id=$1', [classroomId])
  if (!plan) throw Error('Create a pacing plan for this class first.')
  const before = (await q.query('select *, planned_date::text as planned_date, completed_on::text as completed_on from pacing_entries where classroom_id=$1 order by position', [classroomId])).map(toEntry)
  // The class does not meet that day: a lesson that was prepared but never opened or answered goes back into the plan and moves with it.
  const closing = input.op === 'closure' && !opts.absence && input.date >= schoolDate(new Date()) && await closuresReady(q) ? input.date : null
  const held = closing && opts.apply ? await holdPreparedDays(q, [classroomId], [closing]) : []
  const takenBack: DayWork[] = closing ? (await preparedWork(q, [{ ...cls, id: classroomId }], [closing])).filter(w => !w.kept) : []
  for (const e of before) if (takenBack.some(w => w.entries.some(x => x.id === e.id))) e.publishedAt = null
  const cal = (await planDates(q, classroomId, input.op === 'closure' ? [input.date] : []))!
  if (input.op === 'closure' && !instructionalDates(cal.start, cal.end, []).includes(input.date)) throw Error('Choose a weekday inside the quarter.')
  const op: Op = input.op === 'complete' ? { op: 'complete', id: input.id, on: input.on ?? opts.today ?? schoolDate(new Date()) }
    : input.op === 'repeat' ? { op: 'repeat', id: input.id, newId: randomUUID() }
    : input.op === 'insert' ? { op: 'insert', afterId: input.afterId, kind: input.kind, label: input.label, newId: randomUUID() }
    : input.op === 'reorder' ? { ...input, days: opts.days } : input
  const preview: Preview = previewOp(before, cal.dates, op)
  if (input.op === 'closure') {
    const hit = before.find(e => frozen(e) && e.status !== 'skipped' && e.plannedDate === input.date)
    if (hit) preview.warnings.push(`${hit.label} is already ${hit.status === 'planned' ? 'published' : hit.status} on ${input.date}; its record is kept as it was.`)
  }
  if (!opts.apply) return { preview, version: plan.version as number, takenBack }
  if (opts.version !== plan.version) throw Error('The plan changed since this preview. Preview again before applying.')
  if (input.op === 'skip' && !opts.confirm) throw Error('Confirm the skip. A skipped lesson stays in the history but is not taught.')
  if (closing) await closePreparedDays(q, user, [{ ...cls, id: classroomId }], [closing])
  await writePlan(q, user, classroomId, before, preview.entries, input.op === 'complete' ? input.id : undefined)
  if (input.op === 'closure') await q.query(`update pacing_plans set extra_days_off=$2::jsonb where classroom_id=$1`, [classroomId, JSON.stringify([...new Set([...cal.extra, input.date])].sort())])
  await q.query('update pacing_plans set version=version+1, updated_at=now() where classroom_id=$1', [classroomId])
  await audit(q, user.id, `pacing.${input.op}`, 'classroom', classroomId, { op: input, moved: preview.changes.length, overflow: preview.overflow.length })
  await confirmUnopened(q, held)
  return { preview, version: plan.version + 1, takenBack }
}

/** Week number (1–9) a date falls in for this class, counting five instructional days per week. */
export function weekFor(dates: string[], day: string | null) {
  const i = day ? dates.indexOf(day) : -1
  return i < 0 ? null : Math.min(9, Math.floor(i / 5) + 1)
}

/** Fill the classroom display draft from a pacing entry (Automatic, or Customized for temporary edits). */
export async function loadEntryToDisplay(q: Queryable, user: SessionUser, classroomId: string, entryId: string, mode: 'automatic' | 'customized', version: number) {
  staffOnly(user)
  const cls = await assertClassroom(q, user, classroomId)
  const [e] = await q.query(`select e.*, e.planned_date::text as planned_date, i.template_id from pacing_entries e left join curriculum_items i on i.id=e.item_id where e.id=$1 and e.classroom_id=$2`, [entryId, classroomId])
  if (!e) throw Error('That entry is not in this class plan.')
  const cal = await planDates(q, classroomId)
  const week = weekFor(cal?.dates ?? [], e.planned_date ? String(e.planned_date).slice(0, 10) : null) ?? undefined
  if (e.template_id && e.kind !== 'flex') {
    const [t] = await q.query('select * from lesson_templates where id=$1', [e.template_id])
    if (!t) throw Error('The lesson template for this entry is missing.')
    const qc = await quarterContent(q, e.item_id, classroomId)
    return saveDisplay(q, user, classroomId, qc ? 'customized' : mode, qc ? withContent(rowLesson(t), qc) : rowLesson(t), t.id, version, { week })
  }
  // Inserted flex / makeup / review days (and flex conversions) have no template: a plain display with no Bell Work.
  const l = lessonInput.parse({ grade: cls.campaign_grade, course: 'Computer Science', week: week ?? 1, lessonNumber: e.position, instructionalDay: Math.min(99, e.position), title: e.label.slice(0, 300),
    body: { typingReminder: cls.campaign_grade === '6th' ? undefined : '', openingMode: cls.campaign_grade === '6th' ? 'typing' : 'none', dayLabel: e.kind === 'flex' ? 'Flex day' : e.kind === 'makeup' ? 'Makeup day' : 'Review day' } })
  return saveDisplay(q, user, classroomId, 'manual', l, null, version, { week })
}

/** Publish Display + Bell Work for a paced entry, then record the entry as published (history from then on). */
export async function publishEntry(q: Queryable, user: SessionUser, classroomId: string, entryId: string, displayVersion: number, day: string) {
  staffOnly(user)
  await assertClassroom(q, user, classroomId)
  await q.query("select pg_advisory_xact_lock(hashtextextended('pacing:'||$1,0))", [classroomId])
  const [e] = await q.query(`select e.*, e.planned_date::text as planned_date, i.curriculum_key from pacing_entries e left join curriculum_items i on i.id=e.item_id where e.id=$1 and e.classroom_id=$2 for update of e`, [entryId, classroomId])
  if (!e) throw Error('That entry is not in this class plan.')
  if (e.status === 'skipped') throw Error('A skipped entry cannot be published.')
  const planned = e.planned_date ? String(e.planned_date).slice(0, 10) : null
  const makeup = (await dayLessons(q, [classroomId], day)).find(l => l.makeupId)
  if (makeup && makeup.entryId !== entryId) throw Error(`This class has its makeup of “${makeup.label}” on that day. Publish the makeup, or change its day on the Curriculum Pacing Calendar first.`)
  if (!makeup && planned !== day) throw Error(`This entry is planned for ${planned ?? 'no date'}. Move it to ${day} first (the move shows a preview).`)
  const [d] = await q.query('select draft, mode from classroom_lessons where classroom_id=$1', [classroomId])
  const key = d?.draft?.body?.curriculumKey ?? ''
  if (e.curriculum_key && e.kind !== 'flex' && key !== e.curriculum_key) throw Error('The saved display draft is a different lesson. Load this entry into the display first.')
  const r = await publishLesson(q, user, classroomId, displayVersion, day)
  if (makeup) await recordMakeup(q, makeup, r.sessionId)
  else await q.query('update pacing_entries set published_at=coalesce(published_at, now()), bell_session_id=coalesce(bell_session_id, $2), updated_at=now() where id=$1', [entryId, r.sessionId])
  await audit(q, user.id, 'pacing.publish', 'classroom', classroomId, { entryId, day, sessionId: r.sessionId, openingMode: r.openingMode })
  return r
}
