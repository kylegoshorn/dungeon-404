// Secret hashing and verification shared by sign-in, recovery and tests (no Next.js imports).
import { randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto'

export function verifySecret(stored: string | null, given: string) {
  if (!stored || !given) return false
  const [algo, n, saltB64, hashB64] = stored.split('$')
  if (algo !== 'scrypt') return false
  const expected = Buffer.from(hashB64, 'base64')
  const actual = scryptSync(given, Buffer.from(saltB64, 'base64'), expected.length, { N: Number(n), r: 8, p: 1 })
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

/** New student access codes: 6 random digits from a CSPRNG, never a trivially guessable pattern. */
export function newAccessCode() {
  for (;;) { const c = String(randomInt(100000, 1000000)); if (!weakCode(c)) return c }
}
export const NEW_CODE = /^\d{6,10}$/
export function weakCode(c: string) {
  if (/^(\d)\1+$/.test(c)) return true
  const up = '01234567890123456789', down = '98765432109876543210'
  return up.includes(c) || down.includes(c)
}
/** Temporary teacher password for audited recovery: 16 URL-safe characters (~96 bits). */
export const tempPassword = () => randomBytes(12).toString('base64url')
