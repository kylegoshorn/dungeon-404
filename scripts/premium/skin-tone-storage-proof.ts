/** Would a skin tone, saved as one more word in students.prefs, hold? A proof on throwaway databases with fictional students. NOTHING of it is in the
 *  game: the save function below exists only in this file. Everything around it is the real code of the game (sessions, onboarding, looks, races, XP).
 *  Run: node --no-warnings --experimental-strip-types scripts/premium/skin-tone-storage-proof.ts
 *  With TEST_DATABASE_URL (a local server) it uses several real connections, so simultaneous saves are tested too. Plan: docs/art-marathon/skin-tones/PLAN.md */
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { freshDb, newStudent } from '../../tests/helpers.ts'
import { openDb, type Db, type Queryable } from '../../src/lib/db.ts'
import { GameError, awardXp, chooseIdentity, chooseLook, correctRace, equip, grantContent } from '../../src/lib/game/engine.ts'
import { chooseAppearance, finishOnboarding, markOnboarding, restartOnboarding } from '../../src/lib/intake/onboarding.ts'
import { appearanceFromPrefs } from '../../src/lib/art/appearance.ts'
import { createDemoSession } from '../../src/lib/security/sessions.ts'
if (process.env.DATABASE_URL || process.env.VERCEL) throw Error('Local throwaway databases only')

// ---- What the plan proposes, word for word as chooseAppearance does it
const TONES = ['fair', 'light', 'tan', 'brown', 'dark', 'deep'], KEY = 'skinTone'
const toneOf = (prefs: unknown) => { const v = (prefs as Record<string, unknown> | null)?.[KEY]; return typeof v === 'string' && TONES.includes(v) ? v : null }
async function saveTone(q: Queryable, studentId: string, tone: unknown) {
  if (typeof tone !== 'string' || !TONES.includes(tone)) throw new GameError('Choose one of the six skin tones.')
  const rows = await q.query('update students set prefs = prefs || jsonb_build_object($2::text, $3::text) where user_id = $1 returning user_id', [studentId, KEY, tone])
  if (!rows.length) throw new GameError('Not found', 404)
}
// ---- The question the game asks for every request (src/lib/auth.ts): who is signed in with this cookie? The student id never comes from the browser.
const sha = (t: string) => createHash('sha256').update(t).digest('hex')
const whoIs = async (q: Queryable, token: string) => (await q.query<{ id: string; role: string }>('select u.id, u.role from sessions s join app_users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now() and u.active', [sha(token)]))[0]
const act = async (d: Db, token: string, tone: unknown) => { const u = await whoIs(d, token); if (!u || u.role !== 'student') throw new Error('Not authorized'); await d.tx(q => saveTone(q, u.id, tone)) }
const signIn = async (d: Db, id: string) => { const t = randomUUID(); assert.ok(await createDemoSession(d, { userId: id, tokenHash: sha(t) })); return t }

const db = await freshDb() as Db & { url?: string }, server = !!db.url, more: Db[] = [], say = (t: string) => console.log('  ok  ' + t)
const device = async () => { if (!db.url) return db; const d = await openDb({ url: db.url }); more.push(d); return d }
const prefs = async (d: Queryable, id: string) => (await d.query<{ prefs: Record<string, unknown> }>('select prefs from students where user_id = $1', [id]))[0].prefs
/** Everything the database holds, except sessions. */
const everything = async () => { const out: Record<string, string> = {}; for (const { t } of await db.query<{ t: string }>(`select table_name as t from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' and table_name not in ('sessions') order by 1`)) out[t] = JSON.stringify((await db.query<{ r: unknown }>(`select to_jsonb(x) as r from "${t}" x order by to_jsonb(x)::text`)).map(r => r.r)); return out }
try {
  const [{ v }] = await db.query<{ v: string }>("select current_setting('server_version') as v"); console.log(`PostgreSQL ${v}${server ? ', several connections' : ' in memory, one connection'}`)
  const mk = async () => { const s = await newStudent(db); await db.query('update app_users set is_demo = true where id = $1', [s.user_id]); return s.user_id }

  // 1. No migration: the column, its type and its only rule are there already.
  const [col] = await db.query<Record<string, string>>(`select data_type, is_nullable, column_default from information_schema.columns where table_name = 'students' and column_name = 'prefs'`)
  assert.deepEqual(col, { data_type: 'jsonb', is_nullable: 'NO', column_default: "'{}'::jsonb" }); say('no migration: students.prefs exists, is never empty, and has room for one more word')

  // 2. Students that exist today. Nobody has the word, nobody is changed by reading, all see today's picture.
  const old = await db.query<{ user_id: string; prefs: unknown }>('select user_id, prefs from students'); assert.ok(old.length > 10 && old.every(s => toneOf(s.prefs) === null))
  for (const p of [null, undefined, {}, [], 'x', { skinTone: null }, { skinTone: 5 }, { skinTone: 'blue' }, { skinTone: 'constructor' }, { skinTone: ['tan'] }]) assert.equal(toneOf(p), null); say(`existing characters: all ${old.length} demo students have no tone, so they keep today's picture; a damaged value counts as no choice`)

  // 3. A save changes one word of one row and nothing else in the whole database.
  const a = await mk(), b = await mk(); await db.tx(q => chooseAppearance(q, a, 'girl'))
  const before = await everything(); await db.tx(q => saveTone(q, a, 'dark')); const after = await everything()
  assert.deepEqual(Object.keys(after).filter(t => after[t] !== before[t]), ['students']); const rows = (x: Record<string, string>) => new Map((JSON.parse(x.students) as Record<string, any>[]).map(r => [r.user_id, r])), [x, y] = [rows(before), rows(after)]
  for (const [id, r] of y) assert.deepEqual(r, id === a ? { ...x.get(id)!, prefs: { ...x.get(id)!.prefs, skinTone: 'dark' } } : x.get(id)); say(`one word in one row changes; the other ${Object.keys(after).length - 1} tables and ${y.size - 1} students stay the same, also XP, race, items, currency`)

  // 4. Two devices, later sessions, a new server process.
  const ipad = await device(), laptop = await device(), t1 = await signIn(ipad, a), t2 = await signIn(laptop, a)
  await act(ipad, t1, 'fair'); assert.equal(toneOf(await prefs(laptop, (await whoIs(laptop, t2)).id)), 'fair'); await act(laptop, t2, 'deep'); assert.equal(toneOf(await prefs(ipad, a)), 'deep')
  await db.query('delete from sessions where user_id = $1', [a]); const t3 = await signIn(await device(), a); assert.equal(toneOf(await prefs(await device(), (await whoIs(db, t3)).id)), 'deep'); say(`${server ? 'separate connections' : 'one connection'}: chosen on one device, seen on the other, still there after signing out and in again`)

  // 5. Who may save.
  const t = await signIn(db, b), [teacher] = await db.query<{ id: string }>(`select id from app_users where role = 'teacher' and is_demo limit 1`), tt = await signIn(db, teacher.id), mine = await prefs(db, a)
  await act(db, t, 'light'); assert.deepEqual(await prefs(db, a), mine); assert.equal(toneOf(await prefs(db, b)), 'light')
  await assert.rejects(act(db, tt, 'tan'), /Not authorized/); await assert.rejects(act(db, randomUUID(), 'tan'), /Not authorized/)
  await db.query(`update sessions set expires_at = now() - interval '1 minute' where token_hash = $1`, [sha(t)]); await assert.rejects(act(db, t, 'tan'), /Not authorized/)
  const tl = await signIn(db, b); await db.query('update app_users set active = false where id = $1', [b]); await assert.rejects(act(db, tl, 'tan'), /Not authorized/); await db.query('update app_users set active = true where id = $1', [b]); assert.equal(toneOf(await prefs(db, b)), 'light')
  for (const bad of ['', 'Tan', 'blue', 'constructor', '__proto__', null, undefined, 3, {}, ['tan'], { toString: () => 'tan' }, "tan'; drop table students; --", 'x'.repeat(1e5)]) await assert.rejects(db.tx(q => saveTone(q, a, bad)), /six skin tones/)
  await assert.rejects(db.tx(q => saveTone(q, randomUUID(), 'tan')), /Not found/); assert.deepEqual(await prefs(db, a), mine); say('only the signed-in student changes the own tone; teachers, signed-out, expired and deactivated accounts and 13 wrong values are refused')

  // 6. Everything else that writes students.prefs today leaves the word alone, and the word leaves everything else alone.
  const c = await mk(), keep = async (what: string) => assert.equal(toneOf(await prefs(db, c)), 'brown', what); await db.tx(q => saveTone(q, c, 'brown'))
  const race = async (n: string) => (await db.query<{ id: string }>(`select id from content where kind = 'race' and status = 'published' and id = $1`, ['race-' + n]))[0].id
  await db.tx(q => restartOnboarding(q, c)); await keep('restart'); await db.tx(q => markOnboarding(q, c, 'keep')); await keep('mark'); await db.tx(q => finishOnboarding(q, c, 'done')); await keep('finish')
  await db.tx(q => chooseAppearance(q, c, 'boy')); await keep('appearance'); for (const delta of [450, 450]) await db.tx(q => awardXp(q, { studentId: c, delta, actorId: null, requestId: randomUUID() })); await keep('xp')
  await db.tx(q => chooseLook(q, c, 'border', 'cyber-cyan')); await keep('border'); await db.tx(q => grantContent(q, c, 'bg-holding-cell', 'Fictional')); await db.tx(q => equip(q, c, 'background', 'bg-holding-cell')); await keep('background')
  const human = await race('human'), robot = await race('robot'); await db.tx(q => chooseIdentity(q, c, { raceId: human })); await keep('race'); await db.tx(q => correctRace(q, teacher.id, c, { raceId: robot, reason: 'Fictional correction' })); await keep('robot'); await db.tx(q => correctRace(q, teacher.id, c, { raceId: human, reason: 'Fictional correction' })); await keep('human again')
  const p = await prefs(db, c); assert.equal(appearanceFromPrefs(p), 'boy'); assert.equal(p.onboarding, 'done'); say('onboarding, boy or girl, borders, backgrounds, race and its correction, and XP keep the tone; a Robot keeps it stored and is Human in the same tone again')
  const writers: string[] = []; for (const f of readdirSync('src', { recursive: true }) as string[]) if (/\.tsx?$/.test(f)) for (const m of readFileSync('src/' + f, 'utf8').matchAll(/set [^`']*?prefs = [^`]{0,80}/g)) writers.push(m[0])
  assert.ok(writers.length >= 10); for (const w of writers) assert.match(w, /prefs = (\(?prefs\b|case when \$3::boolean then prefs \|\|)/, w); say(`all ${writers.length} places in the code that write students.prefs add to it or take out one named word; none replaces it`)

  // 7. The same second: a tone on the iPad, boy or girl on the laptop, a border on a phone. Nothing may be lost.
  if (server) {
    const [d1, d2, d3] = await Promise.all([device(), device(), device()])
    for (let i = 0; i < 40; i++) { const tone = TONES[i % 6], look = i % 2 ? 'boy' : 'girl', edge = i % 3 ? 'standard' : 'cyber-cyan'; await Promise.all([d1.tx(q => saveTone(q, c, tone)), d2.tx(q => chooseAppearance(q, c, look)), d3.tx(q => chooseLook(q, c, 'border', edge))]); const n = await prefs(db, c); assert.deepEqual([toneOf(n), appearanceFromPrefs(n), n.portraitBorder], [tone, look, edge]) }
    say('40 rounds of three different choices at the same moment on three connections: none was lost')
  } else console.log('  --  simultaneous saves need TEST_DATABASE_URL')
  // 8. Taking the feature back: an older version of the game ignores the word and goes on working.
  await db.tx(q => chooseAppearance(q, c, 'girl')); assert.equal(appearanceFromPrefs(await prefs(db, c)), 'girl'); await db.query('update students set prefs = prefs - $1::text', [KEY]); assert.ok((await db.query<{ prefs: unknown }>('select prefs from students')).every(s => toneOf(s.prefs) === null)); say('taking it back: today\'s code ignores the word; one statement would remove it, without touching anything else')
  console.log('PASS')
} finally { for (const d of more) await d.close(); await db.close() }
