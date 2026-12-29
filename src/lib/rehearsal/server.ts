// Phase I · Teacher rehearsal: "what would happen on <date> in <class>?" without changing anything.
// Every read runs inside a READ ONLY transaction, so the database itself refuses any write: no quarter dates, student
// records, XP, grading, pacing, notifications or projector sessions can change. Staff authorization is the normal
// classroom check (a teacher can only rehearse their own classes); nothing here bypasses enrollment or authentication.
import type { Db, Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { dayLessons } from '../curriculum/day-plan.ts'
import { assertClassroom } from '../access.ts'
import { staffOnly } from '../curriculum/import.ts'
import { GameError } from '../game/engine.ts'
import { getConfig } from '../game/engine.ts'
import { levelFromXp } from '../game/config.ts'
import { classSchedule, bellPreview } from '../bell-work/school-day.ts'
import { planDates } from '../curriculum/pacing.ts'
import { quarterContent } from '../cookbook/quarter-content.ts'
import { fieldsOf, type EditableContent } from '../curriculum/lesson-edit-model.ts'

export type RehearsalInput = { classroomId: string; date: string; xp?: number }

export async function rehearse(db: Db, user: SessionUser, input: RehearsalInput) {
  staffOnly(user)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(Date.parse(input.date + 'T12:00:00Z'))) throw new GameError('Choose a valid date')
  const xp = Math.max(0, Math.min(1_000_000, Math.floor(Number(input.xp ?? 0) || 0)))
  return db.tx(async q => {
    await q.query('set transaction read only')
    return build(q, user, input.classroomId, input.date, xp)
  })
}

async function build(q: Queryable, user: SessionUser, classroomId: string, date: string, xp: number) {
  const cls = await assertClassroom(q, user, classroomId) as { id: string; name: string; campaign_grade: string; period: number | null }
  const weekday = new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
  const [quarter] = await q.query<{ name: string; starts_on: string; ends_on: string }>(`select cq.name, cq.starts_on::text as starts_on, cq.ends_on::text as ends_on
      from pacing_plans p join curriculum_quarters cq on cq.id = p.quarter_id where p.classroom_id = $1`, [classroomId])
  const cal = await planDates(q, classroomId)
  const holidays = cal?.daysOff ?? []
  const config = await classSchedule(q, cls as never)
  const bell = config ? bellPreview(config, date, holidays) : { ok: false as const, reason: 'No class schedule saved for this class' }
  const instructional = cal ? cal.dates.includes(date) : null
  const dayNumber = cal && instructional ? cal.dates.indexOf(date) + 1 : null

  // A class with its own makeup on this day is taught that lesson, as in Morning Setup.
  const [today] = await dayLessons(q, [classroomId], date)
  const [entry] = today ? await q.query<{ item_id: string | null; label: string; status: string; curriculum_key: string | null; content: EditableContent | null }>(`select e.item_id::text, e.label, e.status,
      i.curriculum_key, i.content from pacing_entries e left join curriculum_items i on i.id = e.item_id where e.id = $1`, [today.entryId]) : []
  let lesson: null | { label: string; key: string | null; source: 'current quarter' | 'curriculum'; fields: ReturnType<typeof fieldsOf> | null } = null
  let cfu: { lesson: string; questions: { order: number; kind: string; prompt: string }[] }[] = []
  if (entry) {
    const quarterVersion = await quarterContent(q, entry.item_id, classroomId)
    const content = (quarterVersion ?? entry.content) as EditableContent | null
    lesson = { label: entry.label, key: entry.curriculum_key, source: quarterVersion ? 'current quarter' : 'curriculum', fields: content ? fieldsOf(content) : null }
    if (entry.item_id) {
      const links = await q.query<{ id: string; title: string }>(`select l.id, l.lesson_title as title from curriculum_links k join cfu_lessons l on l.id = k.cfu_lesson_id
          where k.item_id = $1 and k.cfu_lesson_id is not null and not l.archived order by l.lesson_number`, [entry.item_id])
      for (const l of links) cfu.push({ lesson: l.title, questions: (await q.query<{ order: number; kind: string; prompt: string }>(`select question_order as order, kind, prompt
          from cfu_questions where lesson_id = $1 and not archived order by question_order limit 8`, [l.id])) })
    }
  }
  const game = await getConfig(q)
  const level = levelFromXp(xp, game.levelThresholds)
  const next = game.levelThresholds[level] ?? null
  return {
    rehearsal: true as const,
    classroom: { id: String(cls.id), name: String(cls.name), grade: String(cls.campaign_grade), period: cls.period },
    date, weekday,
    quarter: quarter ? { ...quarter, contains: date >= quarter.starts_on && date <= quarter.ends_on } : null,
    instructional, dayNumber, holiday: holidays.includes(date),
    bell,
    sixth: cls.campaign_grade === '6th',
    lesson, cfu,
    progression: { xp, level, nextLevelAt: next, raceUnlockLevel: game.raceUnlockLevel, raceUnlocked: level >= game.raceUnlockLevel },
  }
}
