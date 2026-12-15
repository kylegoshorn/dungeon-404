// Sprint 19 · Curriculum re-import reconciliation (database side). Preview per class period → the teacher selects
// which proposals to apply to which class → confirm. Only pacing_entries / pacing_plans change. Published displays,
// Bell Work sessions and snapshots, student responses, grades and deadlines are never read for writing here.
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { assertClassroom } from '../access.ts'
import { audit } from '../game/engine.ts'
import { schoolDate } from '../season/calendar.ts'
import { frozen, type PacingKind } from './pacing-model.ts'
import { planDates, toEntry } from './pacing.ts'
import { staffOnly } from './import.ts'
import { reconcile, type PlanItem } from './reconcile-model.ts'

async function classState(q: Queryable, user: SessionUser, classroomId: string) {
  const cls = await assertClassroom(q, user, classroomId)
  const [plan] = await q.query('select version from pacing_plans where classroom_id=$1', [classroomId])
  if (!plan) return null
  const entries = (await q.query('select *, planned_date::text as planned_date, completed_on::text as completed_on from pacing_entries where classroom_id=$1 order by position', [classroomId])).map(toEntry)
  const items: PlanItem[] = (await q.query(`select id, sequence, kind, day_number, title, retired_at from curriculum_items where owner_id=$1 and grade=$2 order by sequence`, [user.id, cls.campaign_grade]))
    .map(r => ({ id: r.id, sequence: r.sequence, kind: r.kind as PacingKind, dayNumber: r.day_number, title: r.title, retired: Boolean(r.retired_at) }))
  const cal = (await planDates(q, classroomId))!
  return { cls, version: plan.version as number, entries, items, dates: cal.dates }
}

/** Every class plan of the teacher's (optionally one grade), with what reconciliation would propose. Read-only. */
export async function reconcileOverview(q: Queryable, user: SessionUser, opts: { grade?: string; today?: string } = {}) {
  staffOnly(user)
  const today = opts.today ?? schoolDate(new Date())
  const classes = await q.query(`select c.id, c.name, c.campaign_grade, c.period from classrooms c join pacing_plans p on p.classroom_id=c.id
    where ($1::text is null or c.campaign_grade=$1) and (c.teacher_id=$2 or $3) order by c.campaign_grade, c.period`, [opts.grade ?? null, user.id, user.role === 'admin'])
  const out = []
  for (const c of classes) {
    const s = await classState(q, user, c.id)
    if (!s) continue
    out.push({ classroomId: c.id as string, name: c.name as string, grade: c.campaign_grade as string, version: s.version, ...reconcile(s.entries, s.items, s.dates, today) })
  }
  return out
}

/** One class: what the plan would look like with only the selected proposals applied. Read-only. */
export async function reconcilePreview(q: Queryable, user: SessionUser, classroomId: string, accept: string[], today = schoolDate(new Date())) {
  staffOnly(user)
  const s = await classState(q, user, classroomId)
  if (!s) throw Error('This class has no pacing plan yet.')
  return { version: s.version, ...reconcile(s.entries, s.items, s.dates, today, new Set(accept)) }
}

const applySchema = z.object({ classroomId: z.uuid(), version: z.number().int().min(1), accept: z.array(z.string().max(120)).max(1000), confirm: z.literal(true) }).strict()

/** Apply the selected proposals to one class. Needs the plan version the preview was made from and explicit confirmation. */
export async function reconcileApply(q: Queryable, user: SessionUser, raw: z.input<typeof applySchema>, today = schoolDate(new Date())) {
  staffOnly(user)
  const d = applySchema.parse(raw)
  await assertClassroom(q, user, d.classroomId)
  await q.query("select pg_advisory_xact_lock(hashtextextended('pacing:'||$1,0))", [d.classroomId])
  const s = await classState(q, user, d.classroomId)
  if (!s) throw Error('This class has no pacing plan yet.')
  if (s.version !== d.version) throw Error('This class plan changed since the preview. Preview again before applying.')
  const accept = new Set(d.accept)
  const r = reconcile(s.entries, s.items, s.dates, today, accept)
  const offered = new Set(r.proposals.map(p => p.id))
  const stale = d.accept.filter(id => !offered.has(id))
  if (stale.length) throw Error('Some selected changes no longer apply (the curriculum or plan changed). Preview again.')
  if (!accept.size) throw Error('Select at least one change to apply.')
  const old = new Map(s.entries.map(e => [e.id, e]))
  let added = 0, updated = 0
  for (const e of r.entries) {
    const was = old.get(e.id)
    if (!was) {
      await q.query(`insert into pacing_entries(id, classroom_id, item_id, kind, origin, label, position, planned_date, same_day, note) values ($1,$2,$3,$4,$5,$6,$7,$8,false,$9)`,
        [randomUUID(), d.classroomId, e.itemId, e.kind, e.origin, e.label, e.position, e.plannedDate, 'Added by curriculum reconciliation'])
      added++
      continue
    }
    const same = was.position === e.position && was.plannedDate === e.plannedDate && was.status === e.status && was.kind === e.kind && was.label === e.label && was.sameDay === e.sameDay
    if (same) continue
    // History is fixed. Positions of history entries may shift only because new entries were placed before them.
    if (frozen(was) && (was.plannedDate !== e.plannedDate || was.status !== e.status || was.kind !== e.kind || was.label !== e.label)) throw Error('A completed, skipped or published entry cannot change.')
    const retired = was.status === 'planned' && e.status === 'skipped'
    await q.query(`update pacing_entries set position=$2, planned_date=$3, status=$4, kind=$5, label=$6, same_day=$7,
        note=case when $8 then 'Retired from the revised guide (reconciliation)' else note end, updated_at=now() where id=$1 and classroom_id=$9`,
      [e.id, e.position, e.plannedDate, e.status, e.kind, e.label, e.sameDay, retired, d.classroomId])
    updated++
  }
  await q.query('update pacing_plans set version=version+1, updated_at=now() where classroom_id=$1', [d.classroomId])
  const kinds = [...accept].reduce<Record<string, number>>((n, id) => { const k = id.split(':')[0]; n[k] = (n[k] ?? 0) + 1; return n }, {})
  await audit(q, user.id, 'pacing.reconcile', 'classroom', d.classroomId, { accepted: kinds, added, updated, redated: r.changes.length, overflow: r.overflow.length })
  return { version: s.version + 1, added, updated, redated: r.changes.length, overflow: r.overflow.length, accepted: kinds }
}
