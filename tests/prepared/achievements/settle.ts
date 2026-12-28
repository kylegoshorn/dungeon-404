// SPRINT 1 PREPARATION · the daily run of one class, as a test harness. NOT part of the application.
// It writes only through the existing awardAchievement, inside one short transaction per student.
import type { Db, Queryable } from '../../../src/lib/db.ts'
import { j } from '../../../src/lib/db.ts'
import { awardAchievement } from '../../../src/lib/game/engine.ts'
import { readEvidence, readPlan, readQuarter, room, type Room } from './evidence.ts'
import { chapterState, permanentProgress, quarterlyId, quarterlyProgress, type Approval, type Plan, type Progress, type Quarter } from './rules.ts'
import { CHAPTER, chapterRows } from './chapter.ts'

export type Switches = { on: boolean; bell: boolean; reasons: boolean; objectives: boolean; onboarding: boolean; chapter: Approval }
export const ALL_ON: Switches = { on: true, bell: true, reasons: true, objectives: true, onboarding: true, chapter: null }
const GROUP: Record<string, keyof Switches> = {
  'ach-tutorial-wasnt-optional': 'onboarding', 'ach-great-question': 'reasons', 'ach-helpful-crawler': 'reasons', 'ach-focused-like-a-laser': 'reasons',
  'ach-keyboard-gladiator': 'objectives', 'ach-home-row-hero': 'objectives', 'ach-mini-challenge-master': 'objectives',
}
const allowed = (id: string, sw: Switches, chapter: boolean) => sw.on && (id.startsWith('ach-ch-') ? chapter : sw[GROUP[id] ?? 'bell'] === true)

/** The twelve content rows of a quarter. Created at the approved boundary, never by a deployment. */
export async function openChapter(q: Queryable, seasonId: string) {
  const [s] = await q.query<{ name: string }>('select name from seasons where id = $1', [seasonId])
  for (const [i, c] of chapterRows(seasonId, s.name).entries()) {
    if (c.title) await q.query(`insert into content(id, kind, name, rarity, description, data, status, origin, season_id, sort_order, published_at) values ($1,'title',$2,'rare',$3,$4::jsonb,'published','library',$5,$6,now()) on conflict (id) do nothing`,
      [c.title.id, c.title.name, c.title.description, j({ lootable: false }), seasonId, 1200 + i])
    await q.query(`insert into content(id, kind, name, rarity, description, data, status, origin, season_id, sort_order, published_at) values ($1,'achievement',$2,$3,$4,$5::jsonb,'published','library',$6,$7,now()) on conflict (id) do nothing`,
      [c.id, c.name, c.rarity, c.description, j({ category: c.category, condition: c.condition, announce: c.announce, glyph: c.glyph, color: c.color, trigger: { type: 'chapter', key: c.key }, reward: c.title?.id ?? null, xp: 0 }), seasonId, 1100 + i])
  }
}

type Ctx = { room: Room; quarter: Quarter; plan: Plan; chapter: boolean; sw: Switches }
async function context(q: Queryable, classroomId: string, seasonId: string, through: string, sw: Switches): Promise<Ctx> {
  const r = await room(q, classroomId)
  const [s] = await q.query<{ id: string; at: string }>('select id, created_at::text as at from seasons where id = $1', [seasonId])
  const chapter = !!s && chapterState(sw.chapter, { id: s.id, createdAt: new Date(s.at).toISOString() }) === 'active'
  return { room: r, quarter: await readQuarter(q, seasonId, r, through), plan: await readPlan(q, r.grade), chapter, sw }
}
/** Badges that are earned by the rules, switched on, published, not yet awarded and never revoked. */
async function due(q: Queryable, c: Ctx, only?: string[]) {
  const evidence = await readEvidence(q, c.quarter, c.room, only), ids = [...evidence.keys()]
  const owned = new Set((await q.query('select student_id, achievement_id from achievements_earned where student_id = any($1::uuid[])', [ids])).map(x => `${x.student_id} ${x.achievement_id}`))
  const revoked = new Set((await q.query(`select entity_id, metadata->>'achievementId' as a from audit_log where action = 'achievement.revoke' and entity_id = any($1::text[])`, [ids])).map(x => `${x.entity_id} ${x.a}`))
  const live = new Set((await q.query(`select id from content where kind = 'achievement' and status = 'published'`)).map(x => x.id as string))
  const list: { studentId: string; id: string }[] = [], progress = new Map<string, Progress[]>()
  for (const [studentId, e] of evidence) {
    const all = [...permanentProgress(e, c.quarter, c.plan), ...(c.chapter ? quarterlyProgress(e, c.quarter, c.plan) : [])]
    progress.set(studentId, all)
    for (const p of all) if (p.earned && live.has(p.id) && allowed(p.id, c.sw, c.chapter) && !owned.has(`${studentId} ${p.id}`) && !revoked.has(`${studentId} ${p.id}`)) list.push({ studentId, id: p.id })
  }
  return { list, progress }
}

/** What a run would award. Reads only. The teacher sees exactly this list before switching anything on. */
export async function preview(q: Queryable, classroomId: string, seasonId: string, through: string, sw: Switches) {
  return due(q, await context(q, classroomId, seasonId, through, sw))
}

/** `beforeAward` lets a test force two runs to meet at the worst moment. */
export async function settleClass(db: Db, classroomId: string, seasonId: string, through: string, sw: Switches, beforeAward?: () => Promise<void>) {
  const c = await context(db, classroomId, seasonId, through, sw)
  if (!sw.on) return { awarded: 0 }
  const students = [...new Set((await due(db, c)).list.map(x => x.studentId))].sort()
  await beforeAward?.()
  let awarded = 0
  for (const studentId of students) awarded += await db.tx(async q => {
    // The same row lock as XP, boxes and manual awards. Everything is read again behind it, so a correction,
    // a revoke or another run that finished first is always seen.
    await q.query('select 1 from students where user_id = $1 for update', [studentId])
    let n = 0
    for (const x of (await due(q, c, [studentId])).list) if ((await awardAchievement(q, studentId, x.id, null)).awarded) n++
    return n
  })
  return { awarded }
}
export { CHAPTER, quarterlyId }
