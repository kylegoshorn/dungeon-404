// Sprint 12 · Leaderboards. Reads XP only (never grades, help, attendance or objectives) and never changes
// how XP is calculated. Public boards show the top N by gamer tag; nobody below the cutoff is listed,
// so the lowest-performing students are never displayed. Opted-out students are excluded entirely.
import type { Queryable, Row } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { assertClassroom } from '../access.ts'
import { SCHOOL_ZONE } from '../season/calendar.ts'
import { recognitionReady, weekOf, assertStaff } from './awards.ts'
import { recognitionSettings } from './hall.ts'

export type Scope = 'class' | 'grade' | 'school'
export type Period = 'week' | 'season' | 'lifetime'
export const SCOPES: Scope[] = ['class', 'grade', 'school']
export const PERIODS: Period[] = ['week', 'season', 'lifetime']
export type Ranked = { id: string; tag: string; xp: number; level: number; rank: number }

/** OASIS tie order: XP desc, gamer tag (case-insensitive), then id. Ties share a rank. Zero-XP rows are not ranked. */
export function rankRows(rows: { id: string; tag: string; xp: number; level?: number }[]): Ranked[] {
  const sorted = rows.filter(r => r.xp > 0).sort((a, b) => b.xp - a.xp || a.tag.toLowerCase().localeCompare(b.tag.toLowerCase()) || a.id.localeCompare(b.id))
  let rank = 0, prev = -1
  return sorted.map((r, i) => { if (r.xp !== prev) { rank = i + 1; prev = r.xp } return { id: r.id, tag: r.tag, xp: r.xp, level: r.level ?? 1, rank } })
}

const xpExpr = (period: Period) => period === 'season' ? 's.xp' : period === 'lifetime' ? 's.lifetime_xp'
  : `coalesce((select sum(x.delta) from xp_events x where x.student_id=s.user_id and x.undone_at is null and x.reverses_id is null and x.created_at >= ($2::date)::timestamp at time zone '${SCHOOL_ZONE}'), 0)::int`

async function scopeClasses(q: Queryable, classroom: Row, scope: Scope): Promise<{ ok: boolean; reason?: string; ids: string[] }> {
  if (scope === 'class') return classroom.rankings_enabled ? { ok: true, ids: [classroom.id] } : { ok: false, reason: 'Your teacher has class rankings turned off.', ids: [] }
  if (!(await recognitionReady(q))) return { ok: false, reason: 'Grade and school boards are not installed yet.', ids: [] }
  const col = scope === 'grade' ? 'grade_board' : 'school_board'
  const mine = await recognitionSettings(q, classroom.id)
  if (!mine[col]) return { ok: false, reason: `Your class has not joined the ${scope === 'grade' ? 'grade' : 'schoolwide'} board.`, ids: [] }
  const rows = await q.query<{ id: string }>(`select c.id from classrooms c join recognition_settings r on r.classroom_id=c.id and r.${col}
    where c.active ${scope === 'grade' ? 'and c.campaign_grade=$1' : ''}`, scope === 'grade' ? [classroom.campaign_grade] : [])
  return { ok: true, ids: rows.map(r => r.id) }
}

async function candidates(q: Queryable, classIds: string[], period: Period) {
  const hidden = (await recognitionReady(q)) ? 'and not exists (select 1 from recognition_prefs p where p.student_id=s.user_id and p.hide_from_boards)' : ''
  return q.query<{ id: string; tag: string; xp: number; level: number }>(`select s.user_id as id, s.crawler_name as tag, ${xpExpr(period)} as xp, s.level
    from students s join app_users u on u.id=s.user_id and u.active
    where s.classroom_id in (select (jsonb_array_elements_text($1::jsonb))::uuid) ${hidden}`, period === 'week' ? [JSON.stringify(classIds), weekOf()] : [JSON.stringify(classIds)])
}

/** Projector view: honor the class switch and expose only public tag and level. */
export async function classProjectorBoard(q: Queryable, classroom: { id: string; rankings_enabled: boolean }) {
  if (!classroom.rankings_enabled) return []
  return rankRows(await candidates(q, [classroom.id], 'season')).slice(0, 5)
    .map(({ tag, level }) => ({ tag, level }))
}

export type StudentBoard = { scope: Scope; period: Period; available: boolean; reason?: string; size: number; rows: (Omit<Ranked, 'id'> & { you: boolean })[]; youListed: boolean; hidden: boolean }

/** A student's view. Returns only gamer tag, XP, level and rank for the top N. */
export async function studentBoard(q: Queryable, studentId: string, scope: Scope, period: Period): Promise<StudentBoard> {
  if (!SCOPES.includes(scope) || !PERIODS.includes(period)) throw new Error('Invalid board')
  const [me] = await q.query<Row>('select s.user_id, c.* from students s join classrooms c on c.id=s.classroom_id where s.user_id=$1', [studentId])
  if (!me) throw new Error('Not found')
  const set = await recognitionSettings(q, me.id)
  const size = set.board_size
  const sc = await scopeClasses(q, me, scope)
  const hidden = (await recognitionReady(q)) ? !!(await q.query<Row>('select 1 from recognition_prefs where student_id=$1 and hide_from_boards', [studentId]))[0] : false
  if (!sc.ok) return { scope, period, available: false, reason: sc.reason, size, rows: [], youListed: false, hidden }
  const ranked = rankRows(await candidates(q, sc.ids, period)).filter(r => r.rank <= size).slice(0, size)
  return { scope, period, available: true, size, hidden, youListed: ranked.some(r => r.id === studentId),
    rows: ranked.map(({ id, ...r }) => ({ ...r, you: id === studentId })) }
}

/** Personal progress: always available, never compared to anyone. */
export async function personalProgress(q: Queryable, studentId: string) {
  const week = weekOf()
  const last = new Date(Date.parse(week + 'T12:00:00Z') - 7 * 86400000).toISOString().slice(0, 10)
  const [r] = await q.query<Row>(`select s.xp as season, s.lifetime_xp as lifetime, s.level,
    coalesce((select sum(delta) from xp_events x where x.student_id=s.user_id and x.undone_at is null and x.reverses_id is null and x.created_at >= ($2::date)::timestamp at time zone '${SCHOOL_ZONE}'),0)::int as week,
    coalesce((select sum(delta) from xp_events x where x.student_id=s.user_id and x.undone_at is null and x.reverses_id is null and x.created_at >= ($3::date)::timestamp at time zone '${SCHOOL_ZONE}' and x.created_at < ($2::date)::timestamp at time zone '${SCHOOL_ZONE}'),0)::int as last_week
    from students s where s.user_id=$1`, [studentId, week, last])
  return { week: Math.max(0, r.week), lastWeek: Math.max(0, r.last_week), season: r.season, lifetime: r.lifetime, level: r.level }
}

/** Teacher view: the full class with real names (staff only, never projected). */
export async function teacherBoard(q: Queryable, user: SessionUser, classroomId: string, period: Period) {
  assertStaff(user)
  if (!PERIODS.includes(period)) throw new Error('Invalid period')
  await assertClassroom(q, user, classroomId)
  const ready = await recognitionReady(q)
  return q.query<Row>(`select s.user_id, s.real_name, s.crawler_name, s.level, ${xpExpr(period)} as xp,
      ${ready ? 'coalesce((select hide_from_boards from recognition_prefs p where p.student_id=s.user_id),false)' : 'false'} as hidden
    from students s join app_users u on u.id=s.user_id and u.active where s.classroom_id=$1 order by 5 desc, s.crawler_name`, period === 'week' ? [classroomId, weekOf()] : [classroomId])
}
