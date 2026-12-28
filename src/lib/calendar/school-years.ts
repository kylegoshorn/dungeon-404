// School years with four quarter slots (migration 103). A record of dates only: saving one never starts a season, a quarter
// transition, a student reset, a reward or an achievement. A slot connected to an imported curriculum quarter shows and edits
// that quarter's own dates (editQuarterCalendar moves the lessons), so there is one set of dates and one quarter identity.
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { GameError } from '../game/engine.ts'
import { schoolYearName, validateSlots, type QuarterSlot } from './academic-model.ts'

export type SchoolYear = { id: string; startYear: number; name: string; slots: QuarterSlot[] }
export type OwnQuarter = { id: string; name: string; start: string; end: string }
export type SchoolYearPlan = { startYear: number; name: string; slots: QuarterSlot[]; quarterDates: { id: string; start: string; end: string }[]; changes: string[] }

export async function schoolYearsReady(q: Queryable) {
  const [r] = await q.query<{ ok: boolean }>(`select to_regclass('public.academic_year_quarters') is not null as ok`)
  return Boolean(r?.ok)
}

export async function schoolYears(q: Queryable, ownerId: string): Promise<SchoolYear[]> {
  const rows = await q.query<{ id: string; start_year: number; number: number | null; start: string | null; end: string | null; quarter: string | null }>(
    `select y.id::text, y.start_year, s.number, coalesce(cq.starts_on, s.starts_on)::text as start, coalesce(cq.ends_on, s.ends_on)::text as end, s.curriculum_quarter_id::text as quarter
       from academic_school_years y left join academic_year_quarters s on s.school_year_id = y.id left join curriculum_quarters cq on cq.id = s.curriculum_quarter_id
      where y.owner_id = $1 order by y.start_year, s.number`, [ownerId])
  const out = new Map<number, SchoolYear>()
  for (const r of rows) {
    const y = out.get(r.start_year) ?? { id: r.id, startYear: r.start_year, name: schoolYearName(r.start_year), slots: emptySlots() }
    if (r.number) y.slots[r.number - 1] = { number: r.number, start: r.start, end: r.end, curriculumQuarterId: r.quarter }
    out.set(r.start_year, y)
  }
  return [...out.values()]
}
export const emptySlots = (): QuarterSlot[] => [1, 2, 3, 4].map(number => ({ number, start: null, end: null, curriculumQuarterId: null }))

const readSlots = (raw: unknown): QuarterSlot[] => {
  if (!Array.isArray(raw)) throw Error('Every school year has four quarters')
  return raw.map(x => {
    const s = (x ?? {}) as Record<string, unknown>, text = (v: unknown) => (v == null || v === '' ? null : String(v))
    return { number: Number(s.number), start: text(s.start), end: text(s.end), curriculumQuarterId: text(s.curriculumQuarterId) }
  })
}

/** What saving would do. `raw.expected` is the version the teacher edited: a year changed in another tab is refused, not overwritten. */
export async function planSchoolYear(q: Queryable, user: SessionUser, raw: unknown, today: string, own: OwnQuarter[]): Promise<SchoolYearPlan | null> {
  if (raw == null) return null
  if (!(await schoolYearsReady(q))) throw new GameError('School years need migration 103 (pending review).')
  const input = raw as Record<string, unknown>, startYear = Number(input.startYear)
  const slots = validateSlots(startYear, readSlots(input.slots)), all = await schoolYears(q, user.id)
  const current = all.find(y => y.startYear === startYear)?.slots ?? emptySlots()
  if (JSON.stringify(readSlots(input.expected)) !== JSON.stringify(current)) throw new GameError('The school year was changed in another window. Refresh this page before saving.')

  const quarterDates: SchoolYearPlan['quarterDates'] = [], changes: string[] = []
  for (const [i, s] of slots.entries()) {
    const was = current[i], n = `Quarter ${s.number}`
    if (s.curriculumQuarterId) {
      const quarter = own.find(x => x.id === s.curriculumQuarterId)
      if (!quarter) throw new GameError('Quarter not found.')
      const elsewhere = all.find(y => y.startYear !== startYear && y.slots.some(o => o.curriculumQuarterId === quarter.id))
      if (elsewhere) throw new GameError(`“${quarter.name}” is already connected to the ${elsewhere.name}.`)
      if (!s.start || !s.end) throw new GameError(`${n} is connected to “${quarter.name}”. It needs a start and an end date, because its lessons are planned on them.`)
      if (s.start !== quarter.start || s.end !== quarter.end) {
        if (quarter.end < today) throw new GameError(`${n} is finished. Its dates are teaching history and stay as they are.`)
        quarterDates.push({ id: quarter.id, start: s.start, end: s.end })
      }
      if (was.curriculumQuarterId !== quarter.id) changes.push(`${n}: connected to “${quarter.name}”`)
    } else if (was.curriculumQuarterId) changes.push(`${n}: no longer connected to its curriculum quarter (the quarter and its lessons stay)`)
    if (s.start !== was.start || s.end !== was.end) changes.push(`${n}: ${s.start ?? 'start not set'} to ${s.end ?? 'end not set'}`)
  }
  for (const y of all) for (const o of y.slots) for (const s of slots) {
    const a = [s.start, s.end].filter(Boolean) as string[], b = [o.start, o.end].filter(Boolean) as string[]
    if (y.startYear < startYear ? a.some(d => b.some(e => d <= e)) : y.startYear > startYear && a.some(d => b.some(e => d >= e))) throw new GameError(`Quarter ${s.number} overlaps Quarter ${o.number} of the ${y.name}.`)
  }
  return { startYear, name: schoolYearName(startYear), slots, quarterDates, changes }
}

export async function saveSchoolYear(q: Queryable, user: SessionUser, p: SchoolYearPlan) {
  const [y] = await q.query<{ id: string }>(`insert into academic_school_years(owner_id, start_year) values ($1,$2) on conflict (owner_id, start_year) do update set updated_at = now() returning id::text`, [user.id, p.startYear])
  // Clear the connections first so that two quarters can be swapped in one save.
  await q.query('update academic_year_quarters set curriculum_quarter_id = null, updated_at = now() where school_year_id = $1', [y.id])
  for (const s of p.slots) await q.query(`insert into academic_year_quarters(school_year_id, number, starts_on, ends_on, curriculum_quarter_id) values ($1,$2,$3,$4,$5)
    on conflict (school_year_id, number) do update set starts_on = excluded.starts_on, ends_on = excluded.ends_on, curriculum_quarter_id = excluded.curriculum_quarter_id, updated_at = now()`,
    [y.id, s.number, s.curriculumQuarterId ? null : s.start, s.curriculumQuarterId ? null : s.end, s.curriculumQuarterId])
}
