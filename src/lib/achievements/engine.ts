// Awards the automatic achievements of one class. Everything a student receives here passes through settleClass:
//   • one short transaction for each student, behind the same row lock as XP, boxes and manual awards. It never waits for a busy
//     student and stops when Bell Work opens (bounded.ts, bell-guard.ts);
//   • behind that lock the switches and the evidence are read again, so a correction, an undone recognition, a badge taken back
//     or another run that finished first is always seen;
//   • achievements_earned allows a badge only once for each student, whatever runs at the same time.
// It never gives XP, boxes or salvage. The only item it can give is the title of a quarterly badge.
import type { Db, Queryable, Row } from '../db.ts'
import { j } from '../db.ts'
import { announce, audit, awardAchievement, getConfig } from '../game/engine.ts'
import { pastTyping, readEvidence, readQuarter, readRoom, readSeasons, type Room, type SeasonInfo } from './evidence.ts'
import { permanentProgress, quarterlyId, quarterlyKey, quarterlyProgress, type Evidence, type Grade, type Progress, type Quarter } from './rules.ts'
import { badgeByKey, quarterRows } from './texts.ts'
import type { BellState } from './bell-guard.ts'
import { bounded, Deferred, gaveWay, STATEMENT_MS, STUDENT_MS } from './bounded.ts'
import { isOn, normalizeAchievements, quarterOpened, type AchievementSettings } from './settings.ts'

/** The settings behind a lock. `share` keeps them still while one student is awarded, `update` is for changing them. */
export async function lockedSettings(q: Queryable, how: 'share' | 'update'): Promise<AchievementSettings> {
  const [row] = await q.query<{ a: unknown }>(`select config->'achievements' as a from settings where id = 1 for ${how === 'share' ? 'share' : 'update'}`)
  return normalizeAchievements(row?.a)
}
export async function writeSettings(q: Queryable, a: AchievementSettings) {
  await q.query(`update settings set config = config || jsonb_build_object('achievements', $1::jsonb), updated_at = now() where id = 1`, [j(a)])
}

export type Moment = { /** last day that is completely over */ through: string; /** school date */ today: string }
export type Ctx = { room: Room; season: SeasonInfo; quarter: Quarter; levels: number[]; settings: AchievementSettings; /** the quarterly badges of this season were started */ opened: boolean }
export async function classContext(q: Queryable, classroomId: string, season: SeasonInfo, m: Moment, settings?: AchievementSettings): Promise<Ctx | null> {
  const room = await readRoom(q, classroomId)
  if (!room) return null
  const cfg = await getConfig(q), a = settings ?? cfg.achievements
  const quarter = await readQuarter(q, season, room, m.through, m.today)
  return { room, season, quarter: { ...quarter, past: await pastTyping(q, room, quarter) }, levels: cfg.levelThresholds, settings: a, opened: quarterOpened(a, season.id) }
}

export const progressOf = (c: Ctx, e: Evidence): Progress[] => [...permanentProgress(e, c.quarter), ...(c.opened ? quarterlyProgress(e, c.quarter, { levels: c.levels }) : [])]
/** The name of the switch that belongs to a badge id. */
export const switchOf = (id: string) => quarterlyKey(id) ?? id
export type Due = { studentId: string; id: string; proof: string }

/**
 * Badges that are earned by the rules, not awarded yet and never taken back. `asIf` answers "what would happen with these
 * switches" for the preview; there, badges that are still waiting for their first publication count as published.
 */
export async function due(q: Queryable, c: Ctx, only?: string[], asIf?: (key: string) => boolean) {
  const evidence = await readEvidence(q, c.quarter, c.room, only), ids = [...evidence.keys()]
  // Owned first, taken back second: a teacher who takes a badge back in between is always seen by one of the two.
  const owned = new Set((await q.query('select student_id, achievement_id from achievements_earned where student_id = any($1::uuid[])', [ids])).map(x => `${x.student_id} ${x.achievement_id}`))
  const revoked = new Set((await q.query(`select entity_id, metadata->>'achievementId' as a from audit_log where action = 'achievement.revoke' and entity_id = any($1::text[])`, [ids])).map(x => `${x.entity_id} ${x.a}`))
  const live = new Set((await q.query(`select id from content where kind = 'achievement' and status = any($1::text[])`, [asIf ? ['published', 'review'] : ['published']])).map(x => x.id as string))
  const list: Due[] = [], progress = new Map<string, Progress[]>()
  for (const [studentId, e] of evidence) {
    const all = progressOf(c, e); progress.set(studentId, all)
    for (const p of all) if (p.earned && live.has(p.id) && (asIf ? asIf(switchOf(p.id)) : isOn(c.settings, switchOf(p.id))) && !owned.has(`${studentId} ${p.id}`) && !revoked.has(`${studentId} ${p.id}`)) list.push({ studentId, id: p.id, proof: p.proof ?? '' })
  }
  return { list, progress, evidence, owned, revoked }
}

const RANK = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic']
/** One private message for each student and run, never a row of them. Nothing goes to the classroom screen. */
async function tell(q: Queryable, studentId: string, grade: Grade, got: Row[], first: boolean) {
  const text = (r: Row) => badgeByKey.get(switchOf(r.id))
  if (got.length === 1) {
    const [r] = got, b = text(r)
    return announce(q, 'achievement', { studentId, vars: { name: r.name, detail: b ? `${b.done(grade)} ${b.announce(grade)}` : r.description }, payload: { achievementId: r.id, rarity: r.rarity, celebrate: true, automatic: true } })
  }
  const best = [...got].sort((a, b) => RANK.indexOf(b.rarity) - RANK.indexOf(a.rarity))[0], names = got.map(r => r.name as string)
  let list = names.join(', ')
  if (list.length > 420) { const some = names.slice(0, 10); list = `${some.join(', ')} and ${names.length - some.length} more` }
  await announce(q, 'achievement', { studentId, headline: `Achievements unlocked: ${got.length} badges`, body: `${first ? 'H.A.L.L. went through your records. You had already earned these' : 'You earned these'}: ${list}. See them on your Achievements page.`,
    payload: { achievementIds: got.map(r => r.id), rarity: best.rarity, celebrate: true, automatic: true, ...(first ? { first: true } : {}) } })
}

export type RunResult = {
  awarded: number; students: number; failed: number
  /** not finished: no time left, the student was busy, or Bell Work opened. A later visit goes on. */ left: number
  /** switches changed or were turned off meanwhile */ stopped: boolean
  /** Bell Work opened meanwhile */ paused: boolean
}
type Opts = {
  /** nothing is running any more after this time (ms) */ until?: number
  /** Bell Work, asked again behind the locks of every student: before the awards and once more before they are saved */ bell?: (q: Queryable, studentId: string) => Promise<BellState>
  /** lets a test make two runs meet at the worst moment */ beforeAward?: (studentId: string) => Promise<void>
}
class BellWorkFirst extends Error {}
/** A student whose transaction is not started any more when less time than this is left. */
const ONE_STUDENT_MS = STUDENT_MS + STATEMENT_MS
const PLAN_STATEMENT_MS = 1_500

export async function settleClass(db: Db, c: Ctx, opts: Opts = {}): Promise<RunResult> {
  const out: RunResult = { awarded: 0, students: 0, failed: 0, left: 0, stopped: false, paused: false }, until = opts.until ?? Infinity
  if (!c.settings.on) return { ...out, stopped: true }
  const plan = await bounded(db, { until: until - PLAN_STATEMENT_MS, statement: PLAN_STATEMENT_MS }, async q => (await due(q, c)).list).catch(e => { if (gaveWay(e)) return null; throw e })
  if (!plan) return { ...out, left: 1 }
  let open = [...new Set(plan.map(x => x.studentId))].sort()
  const told = new Set<string>()
  // Whoever was busy gets one more try at the end, after everybody else.
  for (const last of [false, true]) {
    const busy: string[] = []
    for (const [i, studentId] of open.entries()) {
      const rest = () => { out.left = busy.length + open.length - i; return out }
      if (Date.now() + ONE_STUDENT_MS > until) return rest()
      await opts.beforeAward?.(studentId)
      try {
        const r = await settleStudent(db, c, studentId, opts)
        if (r === 'switches') { out.stopped = true; return out }
        out.awarded += r.awarded
        if (r.awarded && !told.has(studentId)) { told.add(studentId); out.students++ }
        if (r.more) busy.push(studentId)
      } catch (e) {
        if (e instanceof BellWorkFirst) { out.paused = true; return rest() }
        if (gaveWay(e)) busy.push(studentId)
        else { out.failed++; console.error('[achievements] one student was skipped and will be tried again', (e as Error).message) }
      }
    }
    open = busy
    if (last) out.left = busy.length
  }
  return out
}

/** One short transaction. A student who is busy with something else, or may hand in Bell Work, is left alone. */
function settleStudent(db: Db, c: Ctx, studentId: string, opts: Opts): Promise<'switches' | { awarded: number; more: boolean }> {
  const began = Date.now(), bellFirst = async (q: Queryable) => {
    const b = await opts.bell?.(q, studentId)
    if (b?.open) throw new BellWorkFirst('Bell Work is open')
    if (b?.mine) throw new Deferred('This student may still hand in Bell Work')
  }
  return bounded(db, { until: began + STUDENT_MS }, async q => {
    // Never stands in line for a student: an answer, XP or a correction that is being saved goes first.
    if (!(await q.query('select 1 from students where user_id = $1 for update skip locked', [studentId])).length) throw new Deferred('The student is busy')
    const now = await lockedSettings(q, 'share')
    if (!now.on || now.version !== c.settings.version) return 'switches'
    await bellFirst(q)
    const { list } = await due(q, { ...c, settings: now }, [studentId]), got: Row[] = [], done: Due[] = []
    for (const x of list) {
      if (got.length && Date.now() > began + STUDENT_MS / 2) break // a slow connection: save these, the rest follows
      if ((await awardAchievement(q, studentId, x.id, null, x.proof, { quiet: true })).awarded) got.push((await q.query('select id, name, rarity, description from content where id = $1', [x.id]))[0])
      done.push(x)
    }
    if (!got.length) return { awarded: 0, more: false }
    const [before] = await q.query(`select 1 from audit_log where action = 'achievement.auto' and entity_id = $1 limit 1`, [studentId])
    await tell(q, studentId, c.room.grade, got, !before)
    await audit(q, null, 'achievement.auto', 'student', studentId, { season: c.season.id, classroom: c.room.id, through: c.quarter.through, badges: done.map(({ id, proof }) => ({ id, proof })) })
    await bellFirst(q) // opened by hand in this very moment: take everything back and go on later
    return { awarded: got.length, more: done.length < list.length }
  })
}

/**
 * Starts the approved quarterly badges. Called in one place only: inside the transaction in which an authorized person starts the
 * next quarter (season/rollover.ts). A visit, a restart, a deployment or a calendar edit never comes here.
 *
 * The approval names the quarter that was running when it was given, and it is used up by the change FROM that quarter to the next
 * one, whether the badges start or not. Asking again for the same quarter changes nothing.
 */
export async function startQuarterBadges(q: Queryable, seasonId: string, previousId: string | null): Promise<SeasonInfo | null> {
  const a = await lockedSettings(q, 'update'), next = a.next
  if (!next || quarterOpened(a, seasonId)) return null
  const season = (await readSeasons(q)).find(s => s.id === seasonId)
  const why = !season?.active ? 'not the running quarter' : next.from !== previousId ? 'approved for another quarter' : !a.on ? 'automatic achievements were off' : null
  if (!season || why) {
    await writeSettings(q, { ...a, next: null, version: a.version + 1 })
    await audit(q, null, 'achievements.approval-expired', 'season', seasonId, { approvedAt: next.at, approvedIn: next.from, why })
    return null
  }
  await createQuarterRows(q, season)
  await writeSettings(q, { ...a, next: null, version: a.version + 1, opened: [...a.opened, { id: season.id, at: new Date().toISOString() }] })
  await audit(q, next.by, 'achievements.quarter-start', 'season', season.id, { approvedAt: next.at, approvedIn: next.from, badges: quarterRows(season).length })
  return season
}
/** `lootable: false` keeps the titles out of boxes, crafting and gifts. An existing row is never changed. */
export async function createQuarterRows(q: Queryable, s: SeasonInfo) {
  for (const [i, r] of quarterRows(s).entries()) {
    const b = r.badge
    if (r.title) await q.query(`insert into content(id, kind, name, rarity, description, data, status, origin, season_id, sort_order, published_at) values ($1,'title',$2,'rare',$3,$4::jsonb,'published','library',$5,$6,now()) on conflict (id) do nothing`,
      [r.title.id, r.title.name, r.title.description, j({ lootable: false, quarterly: s.id }), s.id, 1200 + i])
    await q.query(`insert into content(id, kind, name, rarity, description, data, status, origin, season_id, sort_order, published_at) values ($1,'achievement',$2,$3,$4,$5::jsonb,'published','library',$6,$7,now()) on conflict (id) do nothing`,
      [r.id, b.name, b.rarity, b.done('8th'), j({ category: b.category, condition: r.condition, announce: b.announce('8th'), glyph: b.glyph, color: b.color, trigger: { type: 'quarterly', key: b.key }, reward: r.title?.id ?? null, xp: 0, quarterly: s.id }), s.id, 1100 + i])
  }
}
export { quarterlyId }
