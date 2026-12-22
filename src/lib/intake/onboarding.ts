// New-crawler orientation state (students.prefs.onboarding: pending → done | skipped) and safe gamer tags.
// Tags are chosen from fixed, original word lists — never free text — so no student can pick an offensive name or
// impersonate a classmate. The crawler name is also the sign-in name, so a change is shown clearly to the student.
import { randomInt } from 'node:crypto'
import type { Queryable } from '../db.ts'
import { GameError, audit } from '../game/engine.ts'
import { isAppearance, PREF_KEY } from '../art/appearance.ts'

export const TAG_ADJECTIVES = ['Brave', 'Swift', 'Quiet', 'Clever', 'Lucky', 'Bold', 'Bright', 'Calm', 'Rapid', 'Steady', 'Cosmic', 'Silver', 'Crimson', 'Azure', 'Golden', 'Nimble', 'Mighty', 'Patient', 'Curious', 'Hidden'] as const
export const TAG_NOUNS = ['Falcon', 'Lantern', 'Comet', 'Golem', 'Otter', 'Pixel', 'Rune', 'Beacon', 'Badger', 'Kestrel', 'Glyph', 'Ember', 'Circuit', 'Wisp', 'Raven', 'Turtle', 'Fox', 'Cipher', 'Sprocket', 'Nova'] as const
const TAG = new RegExp(`^(${TAG_ADJECTIVES.join('|')})(${TAG_NOUNS.join('|')})([0-9]{2})$`)

export const isSafeTag = (tag: string) => TAG.test(tag)
export type OnboardingState = 'pending' | 'done' | 'skipped'
export const onboardingState = (prefs: unknown): OnboardingState => {
  const v = (prefs as Record<string, unknown> | null)?.onboarding
  return v === 'pending' || v === 'skipped' ? v : 'done'
}

export async function tagOptions(q: Queryable, count = 6) {
  const out = new Set<string>()
  for (let i = 0; out.size < count && i < 200; i++) {
    const tag = `${TAG_ADJECTIVES[randomInt(TAG_ADJECTIVES.length)]}${TAG_NOUNS[randomInt(TAG_NOUNS.length)]}${String(randomInt(100)).padStart(2, '0')}`
    if (out.has(tag)) continue
    const [taken] = await q.query('select 1 from app_users where lower(username) = lower($1) union all select 1 from students where lower(crawler_name) = lower($1)', [tag])
    if (!taken) out.add(tag)
  }
  return [...out]
}

/** One gamer-tag change during orientation. Acts only on the signed-in student (id from the session). */
export async function chooseTag(q: Queryable, studentId: string, tag: string) {
  if (!isSafeTag(tag)) throw new GameError('Choose one of the suggested crawler names.')
  const [s] = await q.query<{ prefs: Record<string, unknown>; crawler_name: string }>('select prefs, crawler_name from students where user_id = $1 for update', [studentId])
  if (!s) throw new GameError('Not found', 404)
  if (onboardingState(s.prefs) !== 'pending' || s.prefs.tagChosen) throw new GameError('Your crawler name can be changed by your teacher.')
  const [taken] = await q.query('select 1 from app_users where lower(username) = lower($1) and id <> $2 union all select 1 from students where lower(crawler_name) = lower($1) and user_id <> $2', [tag, studentId])
  if (taken) throw new GameError('That name was just taken. Pick another.')
  await q.query('update app_users set username = $2, display_name = $2 where id = $1', [studentId, tag])
  await q.query(`update students set crawler_name = $2, prefs = prefs || '{"tagChosen":true}'::jsonb, updated_at = now() where user_id = $1`, [studentId, tag])
  await audit(q, studentId, 'student.tag', 'student', studentId, { from: s.crawler_name, to: tag })
  return { tag }
}

/**
 * Resume markers for character creation (students.prefs): 'welcomed' after the first card, 'keep' when the student keeps
 * the crawler name they were given (that uses up the one free rename, like choosing a new one). Signed-in student only.
 */
export async function markOnboarding(q: Queryable, studentId: string, mark: 'welcomed' | 'keep') {
  const patch = mark === 'welcomed' ? '{"welcomed":true}' : '{"welcomed":true,"tagChosen":true}'
  const rows = await q.query(`update students set prefs = prefs || $2::jsonb where user_id = $1 and prefs->>'onboarding' = 'pending' returning user_id`, [studentId, patch])
  return { saved: rows.length === 1 }
}

export async function finishOnboarding(q: Queryable, studentId: string, state: 'done' | 'skipped') {
  // Finishing (or skipping) also ends the first-sign-in character creation redirect for self-registered crawlers.
  await q.query(`update students set prefs = (prefs - 'createCharacter') || jsonb_build_object('onboarding', $2::text) where user_id = $1`, [studentId, state])
  return { state }
}

export async function restartOnboarding(q: Queryable, studentId: string) {
  await q.query(`update students set prefs = prefs || '{"onboarding":"pending"}'::jsonb where user_id = $1`, [studentId])
}

/**
 * Saves the signed-in student's avatar appearance (art only). Free and repeatable at any time; touches only
 * students.prefs, never XP, level, currency, keycards, race, class, inventory or achievements.
 */
export async function chooseAppearance(q: Queryable, studentId: string, appearance: unknown) {
  if (!isAppearance(appearance)) throw new GameError('Choose one of the two character appearances.')
  const rows = await q.query('update students set prefs = prefs || jsonb_build_object($2::text, $3::text) where user_id = $1 returning user_id', [studentId, PREF_KEY, appearance])
  if (!rows.length) throw new GameError('Not found', 404)
  return { appearance }
}
