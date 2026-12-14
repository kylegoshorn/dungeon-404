// Sprint 12 · Hall of Legends data. Public projections use an explicit allowlist: gamer tag, award title,
// week label, collectible name/rarity, world name. Never real names, grades, missing work, attendance,
// help requests, discipline, or academic achievement categories.
import type { Queryable, Row } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { assertClassroom, assertStudents } from '../access.ts'
import { audit, GameError } from '../game/engine.ts'
import { recognitionReady, PRIVATE_CATEGORIES, AWARD_CATEGORIES, assertStaff, MIGRATION_NOTICE } from './awards.ts'

export type RecognitionSettings = { hall_enabled: boolean; showcase_enabled: boolean; grade_board: boolean; school_board: boolean; board_size: number }
export const DEFAULT_SETTINGS: RecognitionSettings = { hall_enabled: false, showcase_enabled: false, grade_board: false, school_board: false, board_size: 5 }
const PRIVATE_ACH = ['Assignment completion', 'Academic improvement']

export async function recognitionSettings(q: Queryable, classroomId: string): Promise<RecognitionSettings> {
  if (!(await recognitionReady(q))) return DEFAULT_SETTINGS
  const [r] = await q.query<Row>('select hall_enabled, showcase_enabled, grade_board, school_board, board_size from recognition_settings where classroom_id=$1', [classroomId])
  return r ? (r as RecognitionSettings) : DEFAULT_SETTINGS
}

export async function setRecognitionSettings(q: Queryable, user: SessionUser, classroomId: string, patch: Partial<RecognitionSettings>) {
  assertStaff(user)
  if (!(await recognitionReady(q))) throw new GameError(MIGRATION_NOTICE)
  await assertClassroom(q, user, classroomId)
  const cur = await recognitionSettings(q, classroomId)
  const next: RecognitionSettings = {
    hall_enabled: patch.hall_enabled ?? cur.hall_enabled,
    showcase_enabled: patch.showcase_enabled ?? cur.showcase_enabled,
    grade_board: patch.grade_board ?? cur.grade_board,
    school_board: patch.school_board ?? cur.school_board,
    board_size: patch.board_size ?? cur.board_size,
  }
  for (const k of ['hall_enabled', 'showcase_enabled', 'grade_board', 'school_board'] as const) if (typeof next[k] !== 'boolean') throw new GameError('Invalid setting')
  if (!Number.isInteger(next.board_size) || next.board_size < 3 || next.board_size > 10) throw new GameError('Board size must be 3 to 10')
  await q.query(`insert into recognition_settings(classroom_id, hall_enabled, showcase_enabled, grade_board, school_board, board_size, updated_by, updated_at) values ($1,$2,$3,$4,$5,$6,$7,now())
    on conflict (classroom_id) do update set hall_enabled=excluded.hall_enabled, showcase_enabled=excluded.showcase_enabled, grade_board=excluded.grade_board, school_board=excluded.school_board, board_size=excluded.board_size, updated_by=excluded.updated_by, updated_at=now()`,
    [classroomId, next.hall_enabled, next.showcase_enabled, next.grade_board, next.school_board, next.board_size, user.id])
  await audit(q, user.id, 'recognition.settings', 'classroom', classroomId, { before: cur, after: next })
  return next
}

export type Prefs = { hide_from_boards: boolean; hide_from_hall: boolean }
export async function recognitionPrefs(q: Queryable, studentId: string): Promise<Prefs> {
  if (!(await recognitionReady(q))) return { hide_from_boards: false, hide_from_hall: false }
  const [r] = await q.query<Row>('select hide_from_boards, hide_from_hall from recognition_prefs where student_id=$1', [studentId])
  return { hide_from_boards: !!r?.hide_from_boards, hide_from_hall: !!r?.hide_from_hall }
}

/** Students set their own privacy; staff may set it for students they teach. Hiding is always allowed. */
export async function setRecognitionPrefs(q: Queryable, user: SessionUser, studentId: string, patch: Partial<Prefs>) {
  if (!(await recognitionReady(q))) throw new GameError(MIGRATION_NOTICE)
  if (user.role === 'student') { if (user.id !== studentId) throw new GameError('Not allowed', 403) }
  else { assertStaff(user); await assertStudents(q, user, [studentId]) }
  const cur = await recognitionPrefs(q, studentId)
  const next = { hide_from_boards: patch.hide_from_boards ?? cur.hide_from_boards, hide_from_hall: patch.hide_from_hall ?? cur.hide_from_hall }
  if (typeof next.hide_from_boards !== 'boolean' || typeof next.hide_from_hall !== 'boolean') throw new GameError('Invalid setting')
  await q.query(`insert into recognition_prefs(student_id, hide_from_boards, hide_from_hall, updated_at) values ($1,$2,$3,now())
    on conflict (student_id) do update set hide_from_boards=excluded.hide_from_boards, hide_from_hall=excluded.hide_from_hall, updated_at=now()`, [studentId, next.hide_from_boards, next.hide_from_hall])
  await audit(q, user.id, 'recognition.prefs', 'student', studentId, { before: cur, after: next, by: user.role })
  return next
}

const visibleStudents = `select s.user_id, s.crawler_name from students s join app_users u on u.id=s.user_id and u.active
  left join recognition_prefs p on p.student_id=s.user_id where s.classroom_id=$1 and not coalesce(p.hide_from_hall,false)`

export type HallView = {
  ready: boolean
  enabled: boolean
  awards: { id: string; tag: string; title: string; category: string; categoryLabel: string; week: string; weekStart: string }[]
  discoveries: { tag: string; name: string; rarity: string; kind: string; id: string; data: Record<string, unknown>; at: string }[]
  accomplishments: { tag: string; name: string; rarity: string; id: string; data: Record<string, unknown>; at: string }[]
  worlds: { floor: number; boss: string | null; at: string }[]
  showcase: { id: string; tag: string; title: string; lesson: string; description: string; url: string | null; screenshot: string | null }[]
  seasons: { season: string; awards: { tag: string; title: string }[] }[]
}

/** The classroom Hall as any member of that classroom sees it. Empty unless the teacher enabled it. */
export async function hallFor(q: Queryable, classroomId: string): Promise<HallView> {
  const empty: HallView = { ready: false, enabled: false, awards: [], discoveries: [], accomplishments: [], worlds: [], showcase: [], seasons: [] }
  if (!(await recognitionReady(q))) return empty
  const set = await recognitionSettings(q, classroomId)
  if (!set.hall_enabled) return { ...empty, ready: true }
  const [cls] = await q.query<Row>('select campaign_grade from classrooms where id=$1', [classroomId])
  const [awards, discoveries, accomplishments, worlds, showcase, seasons] = await Promise.all([
    q.query<Row>(`with v as (${visibleStudents}) select a.id, v.crawler_name as tag, a.title, a.category, a.week_label as week, a.week_start::text as week_start
      from weekly_awards a join v on v.user_id=a.student_id left join seasons se on se.id=a.season_id
      where a.classroom_id=$1 and (se.id is null or se.status='active') and a.status='active' and a.hall_visible and a.featured and a.category not in (select jsonb_array_elements_text($2::jsonb))
      order by a.week_start desc, a.awarded_at desc limit 60`, [classroomId, JSON.stringify([...PRIVATE_CATEGORIES])]),
    q.query<Row>(`with v as (${visibleStudents}) select v.crawler_name as tag, c.id, c.name, c.rarity, c.kind, c.data, i.first_acquired_at::text as at
      from inventory i join v on v.user_id=i.student_id join content c on c.id=i.content_id
      where c.rarity in ('legendary','mythic') and c.kind in ('item','companion','title','frame','background') and i.first_acquired_at > now() - interval '120 days'
      order by i.first_acquired_at desc limit 12`, [classroomId]),
    q.query<Row>(`with v as (${visibleStudents}) select v.crawler_name as tag, c.id, c.name, c.rarity, c.data, e.earned_at::text as at
      from achievements_earned e join v on v.user_id=e.student_id join content c on c.id=e.achievement_id
      where c.rarity in ('epic','legendary','mythic') and coalesce(c.data->>'category','') not in (select jsonb_array_elements_text($2::jsonb)) and coalesce((c.data->>'classified')::boolean,false) = false
        and e.earned_at > now() - interval '120 days'
      order by e.earned_at desc limit 12`, [classroomId, JSON.stringify(PRIVATE_ACH)]),
    q.query<Row>(`select f.floor_number as floor, b.name as boss, f.boss_defeated_at::text as at from floor_states f join seasons se on se.id=f.season_id and se.status='active'
      left join content b on b.id=f.boss_id where f.grade=$1 and f.boss_defeated_at is not null order by f.floor_number`, [cls?.campaign_grade ?? '']),
    q.query<Row>(`with v as (${visibleStudents}) select e.id, v.crawler_name as tag, e.title, e.lesson, e.description, e.project_url as url, e.screenshot_url as screenshot
      from showcase_entries e join v on v.user_id=e.student_id where e.classroom_id=$1 and e.status='featured' order by e.updated_at desc limit 6`, [classroomId]),
    q.query<Row>(`with v as (${visibleStudents}) select se.name as season, v.crawler_name as tag, a.title
      from weekly_awards a join v on v.user_id=a.student_id join seasons se on se.id=a.season_id and se.status='archived'
      where a.classroom_id=$1 and a.status='active' and a.hall_visible and a.category not in (select jsonb_array_elements_text($2::jsonb)) order by se.ends_on desc, a.week_start desc limit 60`, [classroomId, JSON.stringify([...PRIVATE_CATEGORIES])]),
  ])
  const label = (id: string) => AWARD_CATEGORIES.find(c => c.id === id)?.label ?? 'Award'
  const bySeason = new Map<string, { tag: string; title: string }[]>()
  for (const r of seasons) { const l = bySeason.get(r.season) ?? []; l.push({ tag: r.tag, title: r.title }); bySeason.set(r.season, l) }
  return {
    ready: true, enabled: true,
    awards: awards.map(a => ({ id: a.id, tag: a.tag, title: a.title, category: a.category, categoryLabel: label(a.category), week: a.week, weekStart: a.week_start })),
    discoveries: discoveries as HallView['discoveries'],
    accomplishments: accomplishments as HallView['accomplishments'],
    worlds: worlds as HallView['worlds'],
    showcase: showcase as HallView['showcase'],
    seasons: [...bySeason].map(([season, list]) => ({ season, awards: list })),
  }
}

/** The viewer's own trophy shelf: private awards included, only ever shown to that student. */
export async function trophyShelf(q: Queryable, studentId: string) {
  const ready = await recognitionReady(q)
  const [counts] = await q.query<Row>(`select
    (select count(*)::int from achievements_earned where student_id=$1) as achievements,
    (select count(*)::int from inventory i join content c on c.id=i.content_id where i.student_id=$1 and c.kind='title') as titles,
    (select count(*)::int from inventory i join content c on c.id=i.content_id where i.student_id=$1 and c.kind='companion') as companions,
    (select count(*)::int from inventory i join content c on c.id=i.content_id where i.student_id=$1 and c.rarity in ('legendary','mythic')) as legendary`, [studentId])
  const awards = ready ? await q.query<Row>(`select id, category, title, detail, week_label, xp_bonus from weekly_awards where student_id=$1 and status='active' order by week_start desc, awarded_at desc limit 12`, [studentId]) : []
  const work = ready ? await q.query<Row>(`select id, title, status from showcase_entries where student_id=$1 and status in ('approved','featured') order by updated_at desc limit 6`, [studentId]) : []
  return { counts, awards, work }
}
