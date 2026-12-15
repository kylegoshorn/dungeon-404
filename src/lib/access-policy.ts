// Deployment access policy: who may use demo logins and administrator access.
// Pure functions over an env object (no Next.js imports) so they are unit-tested directly.
import { createHash, timingSafeEqual } from 'node:crypto'

type Env = Record<string, string | undefined>

/** Running as a hosted deployment (Vercel, or a production server connected to a real database). */
export function isDeployed(env: Env = process.env) {
  return !!env.VERCEL || (env.NODE_ENV === 'production' && !!env.DATABASE_URL)
}

/**
 * Whether this deployment has a database. A hosted deployment with no DATABASE_URL (e.g. preview and staging
 * once the only hosted database is production) shows an explicit "not connected" page instead of falling back
 * to anything else. Local development without a URL uses the embedded database, so it is always "configured".
 */
export function databaseConfigured(env: Env = process.env) {
  return !env.VERCEL || !!env.DATABASE_URL
}

/**
 * Demo one-click logins. Hosted deployments must opt in with DEMO_MODE=true; local development
 * defaults to on so `npm run dev` works out of the box.
 */
export function demoModeEnabled(env: Env = process.env) {
  if (env.DEMO_MODE === 'true') return true
  if (env.DEMO_MODE === 'false') return false
  return !isDeployed(env)
}

/**
 * Password / access-code sign-in. Demonstration accounts have published passwords (README), so on a
 * deployment they may only enter through the demo cards, which enforce DEMO_MODE and DEMO_PASSCODE
 * (and ADMIN_PASSCODE for the administrator). Real accounts are unaffected; local development is unaffected.
 */
export function passwordLoginAllowed(isDemoAccount: boolean, env: Env = process.env) {
  return !isDemoAccount || !isDeployed(env)
}

export const MIN_ADMIN_PASSCODE = 12

/** The configured administrator passcode, or null when unset/too short (admin access then disabled when deployed). */
export function adminPasscode(env: Env = process.env) {
  const p = env.ADMIN_PASSCODE ?? ''
  return p.length >= MIN_ADMIN_PASSCODE ? p : null
}

/** Constant-time string comparison (hashes first so lengths never leak). */
export function safeEqual(a: string, b: string) {
  const x = createHash('sha256').update(a).digest()
  const y = createHash('sha256').update(b).digest()
  return timingSafeEqual(x, y) && a.length === b.length
}

export type AdminGate = { ok: true } | { ok: false; reason: 'disabled' | 'passcode' }

/**
 * Administrator sign-in gate. Locally: open (development, tests). Deployed: requires ADMIN_PASSCODE
 * (≥12 characters) to be configured AND supplied, on top of the account password or demo switch.
 * With no ADMIN_PASSCODE configured, administrator access is disabled on deployments.
 */
export function adminGate(given: string | null | undefined, env: Env = process.env): AdminGate {
  if (!isDeployed(env)) return { ok: true }
  const expected = adminPasscode(env)
  if (!expected) return { ok: false, reason: 'disabled' }
  return safeEqual(String(given ?? ''), expected) ? { ok: true } : { ok: false, reason: 'passcode' }
}

/** Value of the admin binding cookie: ties an admin session to the passcode in force when it was created. */
export function adminBinding(sessionToken: string, env: Env = process.env) {
  const p = adminPasscode(env) ?? ''
  return createHash('sha256').update(`d404-admin:${sessionToken}:${p}`).digest('base64url')
}

/**
 * Whether an existing admin session is still allowed. Deployed: only if a passcode is configured and the
 * binding cookie matches it, so removing or changing ADMIN_PASSCODE immediately ends all admin sessions.
 */
export function adminSessionValid(sessionToken: string, binding: string | null | undefined, env: Env = process.env) {
  if (!isDeployed(env)) return true
  if (!adminPasscode(env) || !binding) return false
  return safeEqual(binding, adminBinding(sessionToken, env))
}

/** What the demo-passcode cookie stores: a hash, never the passcode itself. */
export function demoPassToken(passcode: string) {
  return createHash('sha256').update(`d404-demo:${passcode}`).digest('base64url')
}
