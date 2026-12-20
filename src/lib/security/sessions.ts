// P2-F atomic session creation (no Next.js imports; auth.ts sets the cookie afterwards).
// A session row is inserted only in the same transaction that confirms, under a row lock, that the account is still
// active and still has the credential that was verified. A PIN reset, password recovery or deactivation that commits
// first makes the check fail; one that starts later waits for this transaction and then deletes the new session.
import crypto from 'node:crypto'
import type { Db, Queryable } from '../db.ts'

/** Unchanged policy: 12 hours for every role. */
export const SESSION_HOURS = 12

export const tokenHashOf = (token: string) => crypto.createHash('sha256').update(token).digest('hex')
/** A new random session token and the hash stored in the database. */
export function newSessionToken() {
  const token = crypto.randomBytes(32).toString('base64url')
  return { token, tokenHash: tokenHashOf(token) }
}

export const insertSessionRow = (q: Queryable, tokenHash: string, userId: string) =>
  q.query(`insert into sessions(token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(hours => $3::int))`, [tokenHash, userId, SESSION_HOURS])

/** Staff and East Time accounts: a session only for the password hash that was verified, on a still-active account. */
export async function createVerifiedSession(db: Db, a: { userId: string; passwordHash: string; roles: string[]; tokenHash: string }) {
  return db.tx(async q => {
    const [u] = await q.query<{ id: string }>(
      'select id from app_users where id = $1 and active and role = any($2::text[]) and password_hash = $3 for share', [a.userId, a.roles, a.passwordHash])
    if (!u) return false
    await insertSessionRow(q, a.tokenHash, a.userId)
    return true
  })
}

/** Demonstration cards (no secret to revalidate): a session only for a still-active demonstration account. */
export async function createDemoSession(db: Db, a: { userId: string; tokenHash: string }) {
  return db.tx(async q => {
    const [u] = await q.query<{ id: string }>('select id from app_users where id = $1 and active and is_demo for share', [a.userId])
    if (!u) return false
    await insertSessionRow(q, a.tokenHash, a.userId)
    return true
  })
}

export async function pruneSessions(db: Queryable) {
  if (Math.random() < 0.1) await db.query('delete from sessions where expires_at < now()')
}
