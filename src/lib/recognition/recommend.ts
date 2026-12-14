// Sprint 12 · Weekly recognition recommendations. Reads only verified records that the automation engine
// already trusts (teacher-verified objective_progress, closed Live Checkpoint responses, the XP ledger,
// inventory and achievements). Never grants anything: every suggestion needs a teacher click.
// Design rules:
//  - Diverse: round-robin across evidence types, one suggestion per crawler, capped list.
//  - Not an XP leaderboard: XP is used only for "personal best" and "level reached", compared to self.
//  - No incentive to fail: improvement compares to the crawler's own BEST recent week (a dip never helps),
//    needs prior activity, and is marked private. Participation counts answered checkpoints, not
//    correctness, and milestones fire once (crossing a threshold). Nothing counts self-reported activity.
import type { Queryable, Row } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { assertClassroom } from '../access.ts'
import { getConfig } from '../game/engine.ts'
import { levelFromXp } from '../game/config.ts'
import { SCHOOL_ZONE } from '../season/calendar.ts'
import { recognitionReady, weekOf, assertStaff } from './awards.ts'

export type Recommendation = { key: string; studentId: string; tag: string; name: string; kind: Kind; label: string; evidence: string; category: string; title: string; sensitive: boolean; strength: number }
type Kind = 'objective' | 'improvement' | 'participation' | 'progression' | 'collection' | 'world'
export const KIND_ORDER: Kind[] = ['objective', 'participation', 'improvement', 'world', 'collection', 'progression']
const META: Record<Kind, { label: string; category: string; title: string; sensitive: boolean }> = {
  objective: { label: 'Verified objectives', category: 'academic', title: 'Department of Excessive Competence', sensitive: false },
  improvement: { label: 'Personal best week', category: 'improvement', title: 'Unexpected Protagonist', sensitive: true },
  participation: { label: 'Checkpoint participation', category: 'contribution', title: 'Employee of the Week', sensitive: false },
  progression: { label: 'Character progression', category: 'effort', title: 'Promotion Pending', sensitive: false },
  collection: { label: 'Collection milestone', category: 'custom', title: 'Certified Collector', sensitive: false },
  world: { label: 'World accomplishment', category: 'custom', title: 'Certified Legend', sensitive: false },
}
export const PARTICIPATION_MILESTONES = [10, 25, 50, 100, 200]
export const COLLECTION_MILESTONES = [10, 25, 50, 100]
const crossed = (before: number, now: number, steps: number[]) => [...steps].reverse().find(m => before < m && now >= m) ?? null

/** Pure selection step (exported for tests): one per crawler, round-robin by kind, capped. */
export function diversify(cands: Recommendation[], limit = 8) {
  const byKind = new Map<Kind, Recommendation[]>()
  for (const k of KIND_ORDER) byKind.set(k, cands.filter(c => c.kind === k).sort((a, b) => b.strength - a.strength || a.tag.localeCompare(b.tag)))
  const out: Recommendation[] = [], used = new Set<string>()
  let progress = true
  while (out.length < limit && progress) {
    progress = false
    for (const k of KIND_ORDER) {
      const list = byKind.get(k)!
      while (list.length && used.has(list[0].studentId)) list.shift()
      const next = list.shift()
      if (next && out.length < limit) { out.push(next); used.add(next.studentId); progress = true }
    }
  }
  return out
}

export async function recommendations(q: Queryable, user: SessionUser, classroomId: string, now = new Date(), limit = 8): Promise<Recommendation[]> {
  assertStaff(user)
  await assertClassroom(q, user, classroomId)
  if (!(await recognitionReady(q))) return []
  const week = weekOf(now)
  const ws = `($2::date)::timestamp at time zone '${SCHOOL_ZONE}'`
  const p = [classroomId, week]
  const cfg = await getConfig(q)
  const students = await q.query<Row>(`select s.user_id, s.crawler_name, s.real_name, s.xp, s.level from students s join app_users u on u.id=s.user_id and u.active
    where s.classroom_id=$1 and not exists (select 1 from weekly_awards a where a.student_id=s.user_id and a.week_start=$2::date and a.status<>'revoked')`, p)
  if (!students.length) return []
  const S = new Map(students.map(s => [s.user_id as string, s]))
  const dismissed = new Set((await q.query<{ recommendation_key: string }>('select recommendation_key from recognition_dismissals where classroom_id=$1', [classroomId])).map(r => r.recommendation_key))
  const cands: Recommendation[] = []
  const add = (kind: Kind, sid: string, evidence: string, strength: number) => {
    const s = S.get(sid)
    if (!s) return
    const key = `${kind}:${sid}:${week}`
    if (dismissed.has(key)) return
    cands.push({ key, studentId: sid, tag: s.crawler_name, name: s.real_name, kind, evidence, strength, ...META[kind] })
  }

  // 1. Teacher-verified objectives completed this week (not excused).
  for (const r of await q.query<Row>(`select p.student_id, count(*)::int as n, string_agg(o.title, '; ' order by o.title) as titles from objective_progress p
      join objectives o on o.id=p.objective_id join students s on s.user_id=p.student_id
      where s.classroom_id=$1 and p.status='complete' and p.verified_by is not null and p.verified_at >= ${ws} group by p.student_id`, p))
    add('objective', r.student_id, `Teacher-verified this week: ${r.n} objective${r.n > 1 ? 's' : ''} (${String(r.titles).slice(0, 120)}).`, r.n)

  // 2. Checkpoint participation milestone crossed this week (answered questions in closed checkpoints, any correctness).
  for (const r of await q.query<Row>(`select x.student_id, count(distinct x.question_id) filter (where x.submitted_at < ${ws})::int as before, count(distinct x.question_id)::int as now
      from live_responses x join live_questions l on l.id=x.question_id join students s on s.user_id=x.student_id
      where s.classroom_id=$1 and l.status in ('closed','archived') group by x.student_id`, p)) {
    const m = crossed(r.before, r.now, PARTICIPATION_MILESTONES)
    if (m) add('participation', r.student_id, `Answered ${r.now} Live Checkpoint questions (passed ${m} this week). Counts participation, not scores.`, m)
  }

  // XP ledger per week (net of undo; corrections excluded) for the last five weeks.
  const weekly = await q.query<Row>(`select x.student_id, floor(extract(epoch from (x.created_at - (${ws} - interval '28 days'))) / 604800)::int as w, sum(x.delta)::int as xp
      from xp_events x join students s on s.user_id=x.student_id
      where s.classroom_id=$1 and x.undone_at is null and x.reverses_id is null and x.created_at >= ${ws} - interval '28 days' group by 1,2`, p)
  const hist = new Map<string, number[]>()
  for (const r of weekly) { const a = hist.get(r.student_id) ?? [0, 0, 0, 0, 0]; if (r.w >= 0 && r.w <= 4) a[r.w] += r.xp; hist.set(r.student_id, a) }
  for (const [sid, a] of hist) {
    const prior = a.slice(0, 4), cur = a[4]
    // 3. Personal best: beats the BEST of the previous four weeks; needs two active prior weeks.
    if (prior.filter(x => x > 0).length >= 2 && cur >= 20 && cur > Math.max(...prior)) add('improvement', sid, `Personal-best XP week: +${cur} XP (previous best +${Math.max(...prior)}). Private by default; confirm it reflects real growth.`, cur - Math.max(...prior))
    // 4. Character progression: reached a new level this week (compared with their own start of week).
    const s = S.get(sid)
    if (s && cur > 0) {
      const before = levelFromXp(Math.max(0, s.xp - cur), cfg.levelThresholds)
      if (s.level > before) add('progression', sid, `Reached level ${s.level} this week (from ${before}).`, s.level - before)
    }
  }

  // 5. Collection: legendary/mythic found this week, or a collection milestone crossed.
  for (const r of await q.query<Row>(`select i.student_id, count(*)::int as now, count(*) filter (where i.first_acquired_at < ${ws})::int as before,
      string_agg(c.name, ', ') filter (where c.rarity in ('legendary','mythic') and i.first_acquired_at >= ${ws}) as rare
      from inventory i join content c on c.id=i.content_id join students s on s.user_id=i.student_id where s.classroom_id=$1 group by i.student_id`, p)) {
    const m = crossed(r.before, r.now, COLLECTION_MILESTONES)
    if (r.rare) add('collection', r.student_id, `Legendary find this week: ${String(r.rare).slice(0, 100)}.`, 50)
    else if (m) add('collection', r.student_id, `Collection reached ${m} items this week.`, m)
  }

  // 6. World accomplishments: epic+ non-academic achievements earned this week.
  for (const r of await q.query<Row>(`select e.student_id, string_agg(c.name, ', ') as names, count(*)::int as n from achievements_earned e join content c on c.id=e.achievement_id
      join students s on s.user_id=e.student_id where s.classroom_id=$1 and e.earned_at >= ${ws} and c.rarity in ('epic','legendary','mythic')
      and coalesce(c.data->>'category','') not in ('Assignment completion','Academic improvement') group by e.student_id`, p))
    add('world', r.student_id, `Earned ${r.names} this week.`.slice(0, 160), r.n)

  return diversify(cands, limit)
}
