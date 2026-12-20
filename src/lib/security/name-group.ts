// P2-H Part 3: same-name membership serialization (no Next.js imports).
//
// The name sign-in path resolves "first name + last initial + PIN" against EVERY active student with that name (the
// "group"). A group's membership changes when a same-name student is created, reactivated or renamed into it. Those
// writes and the finalize step of a name sign-in serialize on one advisory lock per group:
//
//   membership write   pg_advisory_xact_lock        (exclusive)  `student-group:<first>|<initial>`
//   name finalize      pg_advisory_xact_lock_shared (shared)     same key, then re-reads the complete active group
//
// So a finalize either sees the committed new member (and refuses: the PIN is no longer known to be unambiguous) or
// commits its session before the member exists. Finalizes of the same group do not block one another.
//
// LOCK ORDER (extends login-locks.ts; level 0 comes first):
//   0. advisory `student-group:<key>` locks, sorted by key (ROSTER_LOCK, when used, is taken before these)
//   1. advisory `student-login:<bucket>` locks, sorted
//   2. app_users rows in id order
//   3. sessions / login_attempts rows
// Every membership write takes ALL its group locks, sorted, before any lock of levels 1–3.
//
// The crawler-name path needs no group: crawler names are unique (students_crawler_name_ci), so it never compares
// accounts with each other.
import type { Queryable } from '../db.ts'
import { cleanFirstName, cleanLastInitial } from '../identity.ts'

export const groupKey = (first: string, initial: string) => `student-group:${first.toLowerCase()}|${initial.toLowerCase()}`

/** The complete active candidate group for a (cleaned, lowercase) first name and initial; at most 13 rows. */
export function nameCandidates<T = { id: string; password_hash: string; is_demo: boolean; crawler_name: string }>(q: Queryable, first: string, initial: string) {
  return q.query<T & { id: string }>(`select u.id, u.password_hash, u.is_demo, s.crawler_name
    from students s join app_users u on u.id = s.user_id
    where u.role = 'student' and u.active and
    ((lower(to_jsonb(s)->>'first_name') = $1 and lower(to_jsonb(s)->>'last_initial') = $2)
     or (u.is_demo and to_jsonb(s)->>'first_name' is null and lower(split_part(trim(s.real_name),' ',1)) = $1
         and lower(left(regexp_replace(trim(s.real_name),'^.*[[:space:]]+',''),1)) = $2))
    order by u.id limit 13`, [first, initial])
}

/** Level 0, exclusive: call first in a membership-changing transaction, with every key it will need. */
export async function lockNameGroups(q: Queryable, keys: string[]) {
  const sorted = [...new Set(keys)].sort()
  if (sorted.length) await q.query(`select pg_advisory_xact_lock(hashtextextended(k, 0)) from unnest($1::text[]) with ordinality as t(k, i) order by i`, [sorted])
}

/** Level 0, shared: the finalize step of a name sign-in. */
export async function lockNameGroupShared(q: Queryable, key: string) {
  await q.query('select pg_advisory_xact_lock_shared(hashtextextended($1::text, 0))', [key])
}

/** Group keys of existing students (as the candidate query would match them). Students without a name group are skipped. */
export async function groupKeysOf(q: Queryable, userIds: string[]) {
  if (!userIds.length) return []
  // Raw name parts from SQL, lower-cased here exactly as sign-in lower-cases the typed name (studentSignInName), so a
  // membership write and a finalize of the same group always compute the same key.
  const rows = await q.query<{ f: string | null; i: string | null }>(`select
      case when to_jsonb(s)->>'first_name' is not null then to_jsonb(s)->>'first_name'
           when u.is_demo then split_part(trim(s.real_name),' ',1) end as f,
      case when to_jsonb(s)->>'first_name' is not null then to_jsonb(s)->>'last_initial'
           when u.is_demo then left(regexp_replace(trim(s.real_name),'^.*[[:space:]]+',''),1) end as i
    from students s join app_users u on u.id = s.user_id where u.id = any($1::uuid[])`, [userIds])
  return rows.filter(r => r.f && r.i).map(r => groupKey(r.f!, r.i!))
}

/** Group key for a new or renamed student's structured name (validated with the same cleaning as sign-in). */
export function groupKeyForName(first: string, initial: string) {
  return groupKey(cleanFirstName(first).toLowerCase(), cleanLastInitial(initial).toLowerCase())
}

/**
 * Exclusive group locks for existing students (reactivation): level 0, before any row lock. The names are read again
 * after locking; a rename that committed in between (renameStudent holds the old key too) adds its new key.
 */
export async function lockGroupsOf(q: Queryable, userIds: string[]) {
  let held = new Set<string>()
  for (let i = 0; i < 3; i++) {
    const keys = await groupKeysOf(q, userIds)
    const missing = keys.filter(k => !held.has(k))
    if (!missing.length) return
    await lockNameGroups(q, missing)
    held = new Set([...held, ...missing])
  }
}

/**
 * The one sanctioned way to change a student's first name or last initial (P2-H). Locks the OLD and NEW groups
 * (level 0, sorted) before anything else, so an in-flight name sign-in of either group finalizes before or after.
 * The caller authorizes (assertStudents) inside the same transaction.
 */
export async function renameStudent(q: Queryable, studentId: string, first: string, initial: string) {
  const f = cleanFirstName(first), i = cleanLastInitial(initial)
  const [old] = await groupKeysOf(q, [studentId])
  await lockNameGroups(q, [groupKey(f, i), ...(old ? [old] : [])])
  const changed = await q.query(`update students set first_name = $2, last_initial = $3, real_name = $2 || ' ' || $3 || '.' where user_id = $1 returning user_id`, [studentId, f, i])
  return changed.length === 1
}
