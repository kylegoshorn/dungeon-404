// Limits for everything the automatic achievements do in the database. They never wait for a student, and nobody waits long for them.
import type { Db, Queryable } from '../db.ts'

/** Longest wait for any lock. Shorter than the deadlock check of PostgreSQL, so this side always gives way first. */
export const LOCK_MS = 200
/** Longest single statement. */ export const STATEMENT_MS = 500
/** After this time one student's transaction stops with what it has. With the last statement a lock is held for 1.7 s at most. */
export const STUDENT_MS = 1_200
/** A process that stops answering in the middle of a transaction (a frozen or killed server function) loses its connection and its locks. */
export const SILENT_MS = 3_000

/** Not an error: somebody else was busy, or the time was up. The work stays open for a later visit. */
export class Deferred extends Error {}
/** lock not available, statement timeout, deadlock, serialization failure, silent for too long */
const GAVE_WAY = new Set(['55P03', '57014', '40P01', '40001', '25P03'])
export const gaveWay = (e: unknown) => e instanceof Deferred || GAVE_WAY.has(String((e as { code?: unknown } | null)?.code))

/** One transaction with a lock limit, a statement limit and an end. The limits belong to this transaction only. */
export async function bounded<T>(db: Db, limit: { until: number; statement?: number }, fn: (q: Queryable) => Promise<T>): Promise<T> {
  try {
    return await db.tx(async q => {
      const inTime = () => { if (Date.now() >= limit.until) throw new Deferred('Out of time') }
      inTime()
      await q.query(`select set_config('lock_timeout', $1, true), set_config('statement_timeout', $2, true), set_config('idle_in_transaction_session_timeout', $3, true)`, [String(LOCK_MS), String(limit.statement ?? STATEMENT_MS), String(SILENT_MS)])
      return fn({ query: (text, params) => { inTime(); return q.query(text, params) } })
    })
  } catch (e) { throw gaveWay(e) && !(e instanceof Deferred) ? new Deferred((e as Error).message) : e }
}
