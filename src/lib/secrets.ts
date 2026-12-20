// Secret hashing and verification shared by sign-in, recovery and tests (no Next.js imports).
// `crypto` is imported as a namespace object so test instrumentation can observe every scrypt call.
import crypto from 'node:crypto'

const SCRYPT_N = 16384

/** Synchronous verification. Blocks the event loop for one hash (~25 ms): sign-in and recovery use verifySecretAsync. */
export function verifySecret(stored: string | null, given: string) {
  if (!stored || !given) return false
  const [algo, n, saltB64, hashB64] = stored.split('$')
  if (algo !== 'scrypt') return false
  const expected = Buffer.from(hashB64, 'base64')
  const actual = crypto.scryptSync(given, Buffer.from(saltB64, 'base64'), expected.length, { N: Number(n), r: 8, p: 1 })
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected)
}

// ── P2-F: bounded asynchronous scrypt ────────────────────────────────────────────────────────────────
// At most SCRYPT_CONCURRENCY hashes run at once in this process (decision 5: 2, measured against 3). The rest of the
// libuv threadpool (4 threads by default) stays free for file and DNS work, and other requests keep running.
// These limits are PER PROCESS. Each Vercel instance has its own; the security limits (8 per account and 120 per network
// in ten minutes) are enforced in the database and hold across every instance.
export const SCRYPT_CONCURRENCY = 2
/** Hash jobs admitted (running + queued) per process before new sign-ins get a "busy" reply. */
export const HASH_QUEUE_MAX = 256

let running = 0
const queue: (() => void)[] = []
async function limited<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= SCRYPT_CONCURRENCY) await new Promise<void>(resolve => queue.push(resolve))  // slot handed over directly
  else running++
  try { return await fn() } finally { const next = queue.shift(); if (next) next(); else running-- }
}
const scryptAsync = (secret: string, salt: Buffer, length: number, N: number) =>
  limited(() => new Promise<Buffer>((resolve, reject) => {
    try { crypto.scrypt(secret, salt, length, { N, r: 8, p: 1 }, (e, key) => e ? reject(e) : resolve(key)) } catch (e) { reject(e) }
  }))

let admitted = 0
/**
 * Reserve room for `jobs` hashes before any await, so a burst cannot overrun the per-process bound.
 * Returns a release function, or null when the process is saturated (the caller answers "busy"; nothing is counted).
 */
export function admitHashJobs(jobs: number): (() => void) | null {
  if (admitted + jobs > HASH_QUEUE_MAX) return null
  admitted += jobs
  let done = false
  return () => { if (!done) { done = true; admitted -= jobs } }
}
/** Advisory pre-check only (no admission): could `jobs` more hashes be admitted right now? */
export const hashRoomFor = (jobs: number) => admitted + jobs <= HASH_QUEUE_MAX
/** Current per-process hashing load (diagnostics and tests). */
export const scryptLoad = () => ({ running, queued: queue.length, admitted })

/** Verify without blocking the event loop. A malformed stored hash rejects (callers fail closed). */
export async function verifySecretAsync(stored: string | null, given: string) {
  if (!stored || !given) return false
  const [algo, n, saltB64, hashB64] = stored.split('$')
  if (algo !== 'scrypt') return false
  const expected = Buffer.from(hashB64, 'base64')
  const actual = await scryptAsync(given, Buffer.from(saltB64, 'base64'), expected.length, Number(n))
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected)
}

/** Same format as seed.ts hashSecret, without blocking. Credential changes call this BEFORE opening a transaction. */
export async function hashSecretAsync(secret: string) {
  const salt = crypto.randomBytes(16)
  const hash = await scryptAsync(secret, salt, 32, SCRYPT_N)
  return `scrypt$${SCRYPT_N}$${salt.toString('base64')}$${hash.toString('base64')}`
}
/** A well-formed hash nothing matches: keeps "no candidates" as slow as a real check. */
export const DUMMY_HASH = `scrypt$${SCRYPT_N}$${Buffer.alloc(16).toString('base64')}$${Buffer.alloc(32).toString('base64')}`

/**
 * New student access codes: exactly 6 random digits from a CSPRNG over 000000–999999 (leading zeros kept: always a
 * string), never a trivially guessable pattern. Same as security/pin-policy.ts newStudentPin.
 */
export function newAccessCode() {
  for (;;) { const c = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0'); if (!weakCode(c)) return c }
}
/** P2-H: exactly six digits for every new or reset student PIN (was 6–10). */
export const NEW_CODE = /^\d{6}$/
export function weakCode(c: string) {
  if (/^(\d)\1+$/.test(c)) return true
  const up = '01234567890123456789', down = '98765432109876543210'
  return up.includes(c) || down.includes(c)
}
/** Temporary teacher password for audited recovery: 16 URL-safe characters (~96 bits). */
export const tempPassword = () => crypto.randomBytes(12).toString('base64url')
