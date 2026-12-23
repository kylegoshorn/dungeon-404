// New-crawler orientation state (students.prefs.onboarding: pending → done | skipped) and safe gamer tags.
// A student may keep the generated name, take a suggested one (fixed, original word lists) or type their own, checked by
// crawler-name.ts. The crawler name is also the sign-in name, so a change is shown clearly to the student.
import { randomInt } from 'node:crypto'
import type { Queryable } from '../db.ts'
import { GameError, audit } from '../game/engine.ts'
import { CRAWLER_NAME, RESERVED_WORD, checkCrawlerName, letters, nameSkeleton, nameWords } from './crawler-name.ts'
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

/** Every rule, including the ones that compare with other people. Throws a message the student can act on. */
export async function assertCrawlerName(q: Queryable, studentId: string, name: string) {
  const [s] = await q.query<{ first_name: string | null; last_initial: string | null; real_name: string; classroom_id: string }>('select first_name, last_initial, real_name, classroom_id from students where user_id = $1', [studentId])
  if (!s) throw new GameError('Not found', 404)
  const parts = s.real_name.trim().split(/\s+/)
  const c = checkCrawlerName(name, { first: s.first_name ?? parts[0], initial: s.last_initial ?? parts.at(-1)?.[0] })
  if (!c.ok) throw new GameError(c.reason)
  const [taken] = await q.query('select 1 from app_users where lower(username) = lower($1) and id <> $2 union all select 1 from students where lower(crawler_name) = lower($1) and user_id <> $2', [name, studentId])
  if (taken) throw new GameError('That name is taken. Pick another.')
  const skeleton = nameSkeleton(name)
  // Look-alikes of another crawler anywhere, and names built from a staff member's name.
  const others = await q.query<{ name: string }>('select crawler_name as name from students where user_id <> $1', [studentId])
  if (others.some(o => nameSkeleton(o.name) === skeleton)) throw new GameError('That name looks too much like another crawler’s. Pick another.')
  const staff = await q.query<{ name: string }>("select display_name as name from app_users where role in ('teacher','admin')")
  const words = nameWords(name), flat = letters(name)
  const surnames = staff.flatMap(t => t.name.toLowerCase().split(/[^a-z]+/)).filter(w => w.length >= 5 && !RESERVED_WORD.has(w))
  if (surnames.some(w => words.includes(w) || flat.includes(w))) throw new GameError('That name could be mistaken for staff or the game. Try a different one.')
  // "Ana R." as a classmate's crawler name would identify them.
  const mates = await q.query<{ real_name: string }>('select real_name from students where classroom_id = $1 and user_id <> $2', [s.classroom_id, studentId])
  if (mates.some(m => { const p = m.real_name.normalize('NFD').toLowerCase().split(/\s+/).map(x => x.replace(/[^a-z]/g, '')); return p.length > 1 && p[0].length >= 2 && [p.join(''), p[0] + p.at(-1)![0]].includes(flat) })) throw new GameError('That name looks like someone’s real name. Pick another.')
}

async function rename(q: Queryable, studentId: string, name: string) {
  try {
    await q.query('update app_users set username = $2, display_name = $2 where id = $1', [studentId, name])
    await q.query('update students set crawler_name = $2, updated_at = now() where user_id = $1', [studentId, name])
  } catch (e) {
    // Two students asked for the same name at once: the unique index lets one through.
    if ((e as { code?: string }).code === '23505') throw new GameError('That name was just taken. Pick another.')
    throw e
  }
}

/** One crawler-name choice during character creation. Acts only on the signed-in student (id from the session). */
export async function chooseTag(q: Queryable, studentId: string, tag: string) {
  const [s] = await q.query<{ prefs: Record<string, unknown>; crawler_name: string }>('select prefs, crawler_name from students where user_id = $1 for update', [studentId])
  if (!s) throw new GameError('Not found', 404)
  if (onboardingState(s.prefs) !== 'pending' || s.prefs.tagChosen) throw new GameError('Your crawler name can be changed by your teacher.')
  tag = tag.trim()
  await assertCrawlerName(q, studentId, tag)
  await rename(q, studentId, tag)
  await q.query(`update students set prefs = (prefs - 'renameRequested') || '{"tagChosen":true}'::jsonb where user_id = $1`, [studentId])
  await audit(q, studentId, 'student.tag', 'student', studentId, { from: s.crawler_name, to: tag, typed: !isSafeTag(tag) })
  return { tag }
}

/**
 * Teacher correction of a crawler name. The caller has already checked that this student is in the teacher's classes.
 * With a name: sets it. Without: a new generated name, and `again` also lets the student choose once more.
 */
export async function moderateCrawlerName(q: Queryable, actorId: string, studentId: string, opts: { name?: string; again?: boolean } = {}) {
  const [s] = await q.query<{ crawler_name: string }>('select crawler_name from students where user_id = $1 for update', [studentId])
  if (!s) throw new GameError('Not found', 404)
  let name = opts.name?.trim() ?? ''
  if (name) {
    if (!CRAWLER_NAME.test(name)) throw new GameError('Crawler name: 3–20 letters, numbers, - or _')
    await assertCrawlerName(q, studentId, name)
  } else {
    name = (await tagOptions(q, 1))[0]
    if (!name) throw new GameError('No generated name is available. Type one.')
  }
  await rename(q, studentId, name)
  if (opts.again) await q.query(`update students set prefs = (prefs - 'tagChosen' - 'welcomed') || '{"onboarding":"pending","renameRequested":true}'::jsonb where user_id = $1`, [studentId])
  await audit(q, actorId, 'student.tag_moderate', 'student', studentId, { from: s.crawler_name, to: name, again: !!opts.again })
  return { name }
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
