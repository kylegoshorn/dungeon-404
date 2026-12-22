// Individual student creation (teacher "Add student"), outside Next.js so it is testable. P2-H:
//   * the PIN is validated server-side (exactly six digits) and hashed BEFORE the transaction (prepareStudentPin);
//   * inside the transaction, authorization and every uniqueness rule are checked again, the new student's same-name
//     group is locked exclusively (level 0, see security/name-group.ts) before anything else is locked or written;
//   * the account is marked six-digit compliant (migration 080) and audited without the PIN.
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { GameError, audit } from '../game/engine.ts'
import { assertClassroom } from '../access.ts'
import { identityMinimized, cleanFirstName, cleanLastInitial, minimalName } from '../identity.ts'
import { openEnrollment } from './enrollment.ts'
import { groupKey, lockNameGroups } from '../security/name-group.ts'
import { markSixDigit, type PreparedPin } from '../security/pin-policy.ts'

export const CRAWLER = /^[A-Za-z0-9_-]{3,20}$/
export type NewStudentInput = { classroomId: string; realName: string; crawlerName: string }

export async function createStudent(q: Queryable, user: SessionUser, input: NewStudentInput, pin: Pick<PreparedPin, 'hash'>, opts: { isDemo: boolean; reason?: 'manual' | 'registration'; prefs?: Record<string, unknown> }) {
  // Authorization first (a teacher may add students only to their own classroom), checked inside the transaction.
  await assertClassroom(q, user, input.classroomId)
  let real = input.realName.trim().replace(/\s+/g, ' ')
  let minimal: { first: string; initial: string } | null = null
  if (await identityMinimized(q)) {
    // Only a first name and a last initial are stored (never a full surname).
    const m = /^(.+?)\s+(\S)\.?$/u.exec(real)
    if (!m) throw new GameError('Enter the first name and last initial only, for example "Ana R."')
    minimal = { first: cleanFirstName(m[1]), initial: cleanLastInitial(m[2]) }
    real = minimalName(minimal.first, minimal.initial)
  }
  if (real.length < 2 || real.length > 80) throw new GameError('Name must be 2–80 characters')
  if (!CRAWLER.test(input.crawlerName)) throw new GameError('Crawler name: 3–20 letters, numbers, - or _')
  // Level 0: the same-name group this student joins (name sign-ins of that group finalize either before or after).
  if (minimal) await lockNameGroups(q, [groupKey(minimal.first, minimal.initial)])
  const [dup] = await q.query('select 1 from app_users where lower(username) = lower($1)', [input.crawlerName])
  if (dup) throw new GameError('That crawler name is taken')
  // S13-1: real accounts on a deployment with demo mode off must not be flagged is_demo (demo accounts cannot sign in there).
  const [u] = await q.query<{ id: string }>(`insert into app_users(role, username, display_name, password_hash, is_demo) values ('student',$1,$1,$2,$3) returning id`, [input.crawlerName, pin.hash, opts.isDemo])
  if (minimal) await q.query(`insert into students(user_id, classroom_id, real_name, first_name, last_initial, crawler_name, prefs) values ($1,$2,$3,$4,$5,$6,$7::jsonb)`, [u.id, input.classroomId, real, minimal.first, minimal.initial, input.crawlerName, JSON.stringify({ onboarding: 'pending', ...opts.prefs })])
  else await q.query(`insert into students(user_id, classroom_id, real_name, crawler_name, prefs) values ($1,$2,$3,$4,$5::jsonb)`, [u.id, input.classroomId, real, input.crawlerName, JSON.stringify({ onboarding: 'pending', ...opts.prefs })])
  await markSixDigit(q, [u.id])
  await openEnrollment(q, u.id, input.classroomId, opts.reason ?? 'manual', user.id)
  for (const d of ['frame-standard-issue', 'bg-holding-cell', 'title-the-unproven', 'title-freshly-spawned']) await q.query(`insert into inventory(student_id, content_id, source) values ($1,$2,'starter') on conflict do nothing`, [u.id, d])
  await q.query(`insert into announcements(student_id, kind, headline, body, expression) values ($1,'welcome','WELCOME, CRAWLER','Welcome to Dungeon 404. Education is mandatory. Escape not found.','excited')`, [u.id])
  await audit(q, user.id, 'student.create', 'student', u.id, { classroomId: input.classroomId })
  return { id: u.id }
}
