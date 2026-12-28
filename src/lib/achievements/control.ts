// What the teacher can change about the automatic achievements. Every change is checked, locked and written to the audit history.
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { activeSeasonId, audit, awardAchievement, contentById, GameError, revokeAchievement } from '../game/engine.ts'
import { ensureBellAchievements } from '../bell-work/recognition.ts'
import { quarterAuthority } from '../season/authority.ts'
import { assertStudents } from '../access.ts'
import { badgeByKey, SWITCHES } from './texts.ts'
import { PERMANENT } from './rules.ts'
import { lockedSettings, writeSettings } from './engine.ts'
import type { AchievementSettings } from './settings.ts'

/** The switches are the same for the whole school, like the quarter: an administrator, or the only teacher with active classes. */
export async function mayControl(q: Queryable, user: SessionUser) {
  return quarterAuthority(q, user).catch(() => { throw new GameError('These switches are the same for every class, and another teacher has active classes too. Ask an administrator to change them.', 403) })
}
async function change(q: Queryable, user: SessionUser, action: string, fn: (a: AchievementSettings) => Promise<{ next: AchievementSettings; detail: Record<string, unknown> } | null>) {
  await mayControl(q, user)
  const a = await lockedSettings(q, 'update'), r = await fn(a)
  if (!r) return a
  const next = { ...r.next, version: a.version + 1 }
  await writeSettings(q, next)
  await audit(q, user.id, action, 'settings', '1', r.detail)
  return next
}

/** Switches the whole feature or single badges. Only real changes are saved. Nothing is awarded here. */
export async function setSwitches(q: Queryable, user: SessionUser, patch: { on?: boolean; badges?: Record<string, boolean> }) {
  const wanted = Object.entries(patch.badges ?? {})
  for (const [key, v] of wanted) {
    if (typeof v !== 'boolean') throw new GameError('Invalid switch')
    if (!SWITCHES.includes(key)) throw new GameError(badgeByKey.has(key) ? `${badgeByKey.get(key)!.name} needs boss battles for each class. It cannot be switched on yet.` : 'Unknown badge')
  }
  if (patch.on !== undefined && typeof patch.on !== 'boolean') throw new GameError('Invalid switch')
  return change(q, user, 'achievements.switch', async a => {
    const badges = Object.fromEntries(wanted.filter(([k, v]) => a.badges[k] !== v && (v || Object.hasOwn(a.badges, k)))), on = patch.on ?? a.on
    if (!Object.keys(badges).length && on === a.on) return null
    const start = Object.keys(badges).filter(k => badges[k] && (PERMANENT as readonly string[]).includes(k))
    if (start.some(k => k.startsWith('ach-bell-'))) await ensureBellAchievements(q)
    for (const id of start) {
      // Badges that never had their first publication are published now. One that somebody retired stays retired.
      await q.query(`update content set status = 'published', published_at = coalesce(published_at, now()), updated_at = now() where id = $1 and kind = 'achievement' and status = 'review'`, [id])
      const row = await contentById(q, id)
      if (row?.status !== 'published') throw new GameError(`${badgeByKey.get(id)!.name} is not published. Publish it in the Content Studio first.`)
    }
    return { next: { ...a, on, since: on && !a.on ? new Date().toISOString() : a.since, badges: { ...a.badges, ...badges } }, detail: { ...(on === a.on ? {} : { on }), ...(Object.keys(badges).length ? { badges } : {}) } }
  })
}

/** Approves the quarterly badges for the quarter after the running one. The running quarter never changes, whatever happens to its dates. */
export const approveNextQuarter = (q: Queryable, user: SessionUser) => change(q, user, 'achievements.quarter-approve', async a => {
  if (a.next) return null
  const from = await activeSeasonId(q)
  if (!from) throw new GameError('No quarter is running. Start one first; the approval is for the quarter after it.')
  return { next: { ...a, next: { at: new Date().toISOString(), by: user.id, from } }, detail: { from } }
})
export const cancelNextQuarter = (q: Queryable, user: SessionUser) => change(q, user, 'achievements.quarter-cancel', async a => (a.next ? { next: { ...a, next: null }, detail: { approvedAt: a.next.at, from: a.next.from } } : null))

const reasonOf = (note: unknown) => { const t = typeof note === 'string' ? note.trim() : ''; if (t.length < 3) throw new GameError('Write a few words why. It is kept in the history.'); return t.slice(0, 200) }
const ours = (id: string) => badgeByKey.has(id) || /^ach-ch-[0-9a-f]{8}-/.test(id)
/** Taken back for good: the automatic run never gives this badge to this student again. A teacher still can. */
export async function takeBack(q: Queryable, user: SessionUser, studentId: string, achievementId: string, note: string) {
  const why = reasonOf(note); await assertStudents(q, user, [studentId])
  if (!ours(achievementId)) throw new GameError('Unknown badge')
  if (!(await revokeAchievement(q, studentId, achievementId, user.id, why)).revoked) throw new GameError('This student does not have that badge any more.')
}
export async function giveByHand(q: Queryable, user: SessionUser, studentId: string, achievementId: string, note: string) {
  const why = reasonOf(note); await assertStudents(q, user, [studentId])
  if (!ours(achievementId)) throw new GameError('Unknown badge')
  if (!(await awardAchievement(q, studentId, achievementId, user.id, why)).awarded) throw new GameError('This student already has that badge.')
}
/** The records behind a badge were corrected later, and the teacher decides that the student keeps it. */
export async function keepBadge(q: Queryable, user: SessionUser, studentId: string, achievementId: string) {
  await assertStudents(q, user, [studentId])
  const [has] = await q.query('select 1 from achievements_earned where student_id = $1 and achievement_id = $2', [studentId, achievementId])
  if (!has || !ours(achievementId)) throw new GameError('This student does not have that badge any more.')
  await audit(q, user.id, 'achievement.keep', 'student', studentId, { achievementId })
}
