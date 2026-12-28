// Dungeon 404 game engine. Every function takes a transaction handle and performs authoritative,
// server-side state changes. Callers are responsible for authorization (see src/lib/auth.ts).
import { BACKDROP_PREF, LOOKS, LOOK_PREF, type Look, type LookKind } from '../art/customize.ts'
import { premiumFlags } from '../premium/flags.ts'
import { availableSql, isAvailable, releasedJson } from '../collections/seasonal.ts'
import { recordCompletions } from '../collections/progress.ts'
import { incident } from './incidents.ts'
import { syncLifetimeLevel } from '../ascension/server.ts'
import { activeQuarter, clearRaceLock, raceLocked, saveRaceLock } from './race-lock.ts'
import { academicEligibility, checkpointMilestones } from './academic.ts'
import { randomInt } from 'node:crypto'
import type { Queryable, Row } from '../db.ts'
import { j } from '../db.ts'
import { normalizeConfig, levelFromXp, type GameConfig } from './config.ts'
import { managed } from '../achievements/settings.ts'
import { worldForFloor } from '../worlds.ts'
import { bellRecognition, type BellKey } from '../bell-work/recognition.ts'
import { LINES, SIGNOFFS, OPENERS, COMBO_TEMPLATES, fill, pick, type Trigger as AnnounceTrigger } from '../content/announcer.ts'
import { RARITIES, RARITY, type Rarity } from '../art/kit.ts'

export class GameError extends Error {
  status: number
  constructor(message: string, status = 400) { super(message); this.status = status }
}

export const DEFAULT_OWNED = ['frame-standard-issue', 'bg-holding-cell', 'title-the-unproven', 'title-freshly-spawned']
export const EQUIP_SLOTS = ['headwear', 'accessory', 'tool', 'artifact', 'companion', 'title', 'frame', 'background'] as const
export type EquipSlot = typeof EQUIP_SLOTS[number]

export async function getConfig(q: Queryable): Promise<GameConfig> {
  const [row] = await q.query<{ config: unknown }>('select config from settings where id = 1')
  return normalizeConfig(row?.config)
}

export async function activeSeasonId(q: Queryable): Promise<string | null> {
  const [row] = await q.query<{ id: string }>(`select id from seasons where status = 'active' limit 1`)
  return row?.id ?? null
}

export async function audit(q: Queryable, actorId: string | null, action: string, entityType: string, entityId: string, metadata: Record<string, unknown> = {}) {
  await q.query('insert into audit_log(actor_id, action, entity_type, entity_id, metadata) values ($1,$2,$3,$4,$5::jsonb)', [actorId, action, entityType, entityId, j(metadata)])
}

// ---------------------------------------------------------------- announcements
type AnnounceOpts = { studentId?: string | null; classroomId?: string | null; isPublic?: boolean; vars?: Record<string, string | number | undefined>; headline?: string; body?: string; expression?: string; payload?: Record<string, unknown> }

export async function announce(q: Queryable, trigger: AnnounceTrigger, o: AnnounceOpts) {
  const lib = LINES[trigger]
  const vars = o.vars ?? {}
  const headline = (o.headline ?? fill(pick(lib.headline), vars)).toUpperCase().slice(0, 140)
  let body = o.body ?? fill(pick(lib.body), vars)
  if (!o.body && Math.random() < 0.45) body += ' ' + pick(SIGNOFFS)
  if (!o.body && Math.random() < 0.2) body = pick(OPENERS) + ' ' + body
  await q.query(
    'insert into announcements(student_id, classroom_id, kind, headline, body, expression, payload, is_public) values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8)',
    [o.studentId ?? null, o.classroomId ?? null, trigger, headline, body.slice(0, 600), o.expression ?? pick(lib.expression), j(o.payload ?? {}), o.isPublic ?? false],
  )
}

async function celebrationsEnabled(q: Queryable, studentId: string) {
  const [r] = await q.query<{ on: boolean; classroom_id: string; crawler_name: string }>('select c.celebrations_enabled as on, s.classroom_id, s.crawler_name from students s join classrooms c on c.id = s.classroom_id where s.user_id = $1', [studentId])
  return r
}

/** Public classroom celebration (projector). Only positive, opt-in events; crawler names only. */
async function celebrate(q: Queryable, studentId: string, headline: string, body: string) {
  const c = await celebrationsEnabled(q, studentId)
  if (!c?.on) return
  await q.query(`insert into announcements(classroom_id, kind, headline, body, expression, is_public) values ($1,'celebration',$2,$3,'excited',true)`, [c.classroom_id, headline.slice(0, 140), body.replace('{crawler}', c.crawler_name).slice(0, 600)])
}

// ---------------------------------------------------------------- content helpers
export async function contentById(q: Queryable, id: string) {
  const [row] = await q.query<Row>('select * from content where id = $1', [id])
  return row ?? null
}

async function lockStudent(q: Queryable, studentId: string) {
  const [s] = await q.query<Row>('select * from students where user_id = $1 for update', [studentId])
  if (!s) throw new GameError('Crawler not found', 404)
  return s
}

/** Add a collectible to a student's inventory. Duplicates convert into salvage. */
export async function grantContent(q: Queryable, studentId: string, contentId: string, source: string, cfg?: GameConfig) {
  const item = await contentById(q, contentId)
  if (!item) return null
  const config = cfg ?? await getConfig(q)
  // An item of a collection that is not released is never handed out, whichever path asks (reward, event, loot).
  if (!isAvailable(item, config)) return null
  const existing = await q.query('select 1 from inventory where student_id = $1 and content_id = $2', [studentId, contentId])
  if (existing.length) {
    const salvage = config.salvage[item.rarity ?? 'common'] ?? 5
    await q.query('update inventory set quantity = quantity + 1 where student_id = $1 and content_id = $2', [studentId, contentId])
    await q.query('update students set salvage = salvage + $2, updated_at = now() where user_id = $1', [studentId, salvage])
    return { item, duplicate: true, salvage }
  }
  await q.query('insert into inventory(student_id, content_id, source) values ($1,$2,$3)', [studentId, contentId, source.slice(0, 60)])
  await recordCompletions(q, studentId, contentId, config, DEFAULT_OWNED)
  return { item, duplicate: false, salvage: 0 }
}

export async function grantBox(q: Queryable, studentId: string, boxId: string, source: string, sourceRef: string) {
  const rows = await q.query<{ id: string }>(
    `insert into loot_boxes(student_id, box_id, source, source_ref) select $1, $2, $3, $4 where exists (select 1 from content where id = $2 and kind = 'box')
     on conflict (student_id, source_ref) do nothing returning id`, [studentId, boxId, source.slice(0, 80), sourceRef.slice(0, 120)])
  return rows[0]?.id ?? null
}

// ---------------------------------------------------------------- XP & levels
export type XpInput = { studentId: string; delta: number; reason?: string | null; category?: string; actorId: string | null; requestId?: string | null
  /** The one announcement for this award, instead of the general XP line. */
  trigger?: AnnounceTrigger }

export async function awardXp(q: Queryable, input: XpInput) {
  const delta = Math.trunc(input.delta)
  if (!Number.isInteger(delta) || delta === 0 || delta < -500 || delta > 500) throw new GameError('XP change must be between -500 and 500 and not zero')
  if (input.requestId) {
    await q.query("select pg_advisory_xact_lock(hashtextextended('xp-request:' || $1::text,0))",[input.requestId])
    const [dup] = await q.query<{ resulting_xp: number }>('select resulting_xp from xp_events where request_id = $1', [input.requestId])
    if (dup) return { xp: dup.resulting_xp, duplicate: true, levelsGained: 0, level: 0 }
  }
  const cfg = await getConfig(q)
  const s = await lockStudent(q, input.studentId)
  const newXp = Math.max(0, s.xp + delta)
  const actual = newXp - s.xp
  if (actual === 0) return { xp: s.xp, duplicate: false, levelsGained: 0, level: s.level }
  const oldLevel = levelFromXp(s.xp, cfg.levelThresholds)
  const newLevel = levelFromXp(newXp, cfg.levelThresholds)
  await syncLifetimeLevel(q, s.user_id, Math.max(oldLevel, newLevel))
  await q.query('update students set xp = $2, lifetime_xp = greatest(0, lifetime_xp + $3), level = $4, updated_at = now() where user_id = $1', [s.user_id, newXp, actual, newLevel])
  const reason = (input.reason ?? '').trim().slice(0, 200) || null
  await q.query('insert into xp_events(student_id, delta, resulting_xp, reason, category, actor_id, request_id) values ($1,$2,$3,$4,$5,$6,$7)',
    [s.user_id, actual, newXp, reason, (input.category ?? 'classroom').slice(0, 40), input.actorId, input.requestId ?? null])

  if (actual > 0) {
    await announce(q, input.trigger ?? 'xp', { studentId: s.user_id, vars: { xp: actual, reason: reason ?? 'excellent crawling' }, payload: { delta: actual } })
    await checkAchievements(q, s.user_id, ['xp'])
  }
  if (newLevel > oldLevel) await onLevelUp(q, s, oldLevel, newLevel, cfg)
  return { xp: newXp, duplicate: false, levelsGained: Math.max(0, newLevel - oldLevel), level: newLevel }
}

async function onLevelUp(q: Queryable, s: Row, oldLevel: number, newLevel: number, cfg: GameConfig) {
  const season = (await activeSeasonId(q)) ?? 'none'
  for (let L = oldLevel + 1; L <= newLevel; L++) {
    await grantBox(q, s.user_id, cfg.levelBox, `Reached level ${L}`, `level:${season}:${L}`)
    const milestone = cfg.milestoneBoxes[String(L)]
    if (milestone) await grantBox(q, s.user_id, milestone, `Level ${L} milestone`, `milestone:${season}:${L}`)
    if (L === cfg.classUnlockLevel && !s.class_id) await announce(q, 'class-unlock', { studentId: s.user_id, payload: { cta: '/crawler/character' } })
  }
  await announce(q, 'level', { studentId: s.user_id, vars: { level: newLevel }, payload: { level: newLevel, celebrate: true } })
  await celebrate(q, s.user_id, `LEVEL UP: {crawler}`.replace('{crawler}', s.crawler_name), `${s.crawler_name} reached level ${newLevel}. The accounting department has been notified.`)
  await checkAchievements(q, s.user_id, ['level'])
}

export type XpRevision={xp:number;events:number;undone:number}
/** Read under the student lock when used for a correction. Ledger rows are append-only. */
export async function xpRevision(q:Queryable,studentId:string):Promise<XpRevision>{
  const [r]=await q.query<{xp:number;events:number;undone:number}>(`select s.xp,(select count(*)::int from xp_events x where x.student_id=s.user_id) as events,(select count(*)::int from xp_events x where x.student_id=s.user_id and x.undone_at is not null) as undone from students s where s.user_id=$1`,[studentId])
  if(!r)throw new GameError('Crawler not found',404)
  return {xp:Number(r.xp),events:Number(r.events),undone:Number(r.undone)}
}

/** Reverse an XP event (teacher correction). Creates a compensating ledger entry; history is never deleted. */
export async function undoXp(q: Queryable, eventId: string, actorId: string, expected?:XpRevision) {
  const [ev] = await q.query<Row>('select id::text as id, student_id, delta, reason, undone_at, reverses_id from xp_events where id = $1::bigint for update', [eventId])
  if (!ev) throw new GameError('XP entry not found', 404)
  if (ev.undone_at) throw new GameError('That award was already undone')
  if (ev.reverses_id) throw new GameError('Corrections cannot be undone')
  const cfg = await getConfig(q)
  const s = await lockStudent(q, ev.student_id)
  if(expected){const current=await xpRevision(q,ev.student_id);if(current.xp!==expected.xp||current.events!==expected.events||current.undone!==expected.undone)throw new GameError('XP changed in another tab. Refresh before correcting it.')}
  const newXp = Math.max(0, s.xp - ev.delta)
  const actual = newXp - s.xp
  await syncLifetimeLevel(q, s.user_id, Math.max(levelFromXp(s.xp, cfg.levelThresholds), levelFromXp(newXp, cfg.levelThresholds)))
  await q.query('update xp_events set undone_at = now() where id = $1::bigint', [eventId])
  if (actual !== 0) {
    await q.query('update students set xp = $2, lifetime_xp = greatest(0, lifetime_xp + $3), level = $4, updated_at = now() where user_id = $1', [s.user_id, newXp, actual, levelFromXp(newXp, cfg.levelThresholds)])
    await q.query('insert into xp_events(student_id, delta, resulting_xp, reason, category, actor_id, reverses_id) values ($1,$2,$3,$4,$5,$6,$7::bigint)',
      [s.user_id, actual, newXp, `Correction: ${ev.reason ?? 'XP award'}`.slice(0, 200), 'correction', actorId, eventId])
  }
  await audit(q, actorId, 'xp.undo', 'xp_event', eventId, { student_id: s.user_id, delta: ev.delta })
  return { xp: newXp }
}

// ---------------------------------------------------------------- keycards (OASIS keys)
export async function setKeycard(q: Queryable, studentId: string, key: 'copper' | 'jade' | 'crystal', value: boolean, actorId: string) {
  if (!['copper', 'jade', 'crystal'].includes(key)) throw new GameError('Invalid keycard')
  const cfg = await getConfig(q)
  const s = await lockStudent(q, studentId)
  const col = `${key}_key`
  const current = !!s[col]
  if (current === value) return { changed: false }
  await q.query(`update students set ${col} = $2, updated_at = now() where user_id = $1`, [studentId, value])
  await audit(q, actorId, 'keycard.set', 'student', studentId, { key, value })
  if (value) {
    // Like OASIS: the XP bonus is granted once per keycard, even if removed and re-awarded.
    const season = (await activeSeasonId(q)) ?? 'none'
    const [already] = await q.query(`select 1 from audit_log where action = 'keycard.bonus' and entity_id = $1 and metadata->>'key' = $2 and metadata->>'season' = $3`, [studentId, key, season])
    const kc = cfg.keycards[key]
    if (!already) {
      await audit(q, actorId, 'keycard.bonus', 'student', studentId, { key, season, xp: kc.xp })
      await announce(q, 'keycard', { studentId, vars: { name: kc.label }, payload: { key } })
      if (kc.xp > 0) await awardXp(q, { studentId, delta: kc.xp, reason: `${kc.label} bonus`, category: 'keycard', actorId })
      await grantBox(q, studentId, kc.box, kc.label, `keycard:${season}:${key}`)
    }
    await checkAchievements(q, studentId, ['keycard'])
  }
  return { changed: true }
}

// ---------------------------------------------------------------- loot
function rollRarity(odds: Record<string, number>): Rarity {
  const entries = RARITIES.map(r => [r, Math.max(0, Number(odds[r] ?? 0))] as const).filter(([, w]) => w > 0)
  const total = entries.reduce((a, [, w]) => a + w, 0)
  if (total <= 0) return 'common'
  let n = randomInt(0, Math.round(total * 1000)) / 1000
  for (const [r, w] of entries) { if (n < w) return r; n -= w }
  return entries[entries.length - 1][0]
}

export async function openBox(q: Queryable, studentId: string, boxUuid: string) {
  const [box] = await q.query<Row>('select b.*, c.name as box_name, c.data as box_data from loot_boxes b join content c on c.id = b.box_id where b.id = $1 and b.student_id = $2 for update of b', [boxUuid, studentId])
  if (!box) throw new GameError('Box not found', 404)
  if (box.opened_at) {
    const item = box.result_content_id ? await contentById(q, box.result_content_id) : null
    return { alreadyOpened: true, item, rarity: box.result_rarity as Rarity, duplicate: box.was_duplicate, salvage: box.salvage_gained, boxName: box.box_name }
  }
  const cfg = await getConfig(q)
  const target = rollRarity((box.box_data?.odds ?? {}) as Record<string, number>)
  // Pick a published lootable collectible of that rarity, preferring ones the crawler does not own yet.
  // If none exist at that rarity, step DOWN then UP — the box never reveals a "near miss".
  const order = [target, ...RARITIES.slice(0, RARITIES.indexOf(target)).reverse(), ...RARITIES.slice(RARITIES.indexOf(target) + 1)]
  let chosen: Row | null = null
  for (const rarity of order) {
  const candidates = await q.query<Row>(
      `select c.id, c.name, c.kind, c.rarity, (i.content_id is not null) as owned from content c
       left join inventory i on i.content_id = c.id and i.student_id = $1
       where c.status = 'published' and c.kind in ('item','companion','title','frame','background') and c.rarity = $2
         and coalesce((c.data->>'lootable')::boolean, true)
         and ${availableSql('c', 3)}
         and exists (select 1 from students s join classrooms cl on cl.id = s.classroom_id where s.user_id = $1 and cl.campaign_grade = any(c.grades))`, [studentId, rarity, releasedJson(cfg)])
    if (!candidates.length) continue
    const fresh = candidates.filter(c => !c.owned)
    // 75% of the time prefer an undiscovered collectible when one exists: reduces duplicate frustration.
    const pool = fresh.length && randomInt(0, 100) < 75 ? fresh : candidates
    chosen = pool[randomInt(0, pool.length)]
    break
  }
  if (!chosen) throw new GameError('The loot library is empty. Ask your teacher to publish content.', 409)
  const result = await grantContent(q, studentId, chosen.id, `box:${box.box_id}`, cfg)
  await q.query('update loot_boxes set opened_at = now(), result_content_id = $2, result_rarity = $3, was_duplicate = $4, salvage_gained = $5 where id = $1',
    [boxUuid, chosen.id, chosen.rarity, result?.duplicate ?? false, result?.salvage ?? 0])
  await announce(q, 'loot', { studentId, vars: { name: chosen.name, rarity: RARITY[chosen.rarity as Rarity]?.label ?? '' }, payload: { contentId: chosen.id, rarity: chosen.rarity } })
  if (['legendary', 'mythic'].includes(chosen.rarity)) {
    const s = await celebrationsEnabled(q, studentId)
    if (s) await celebrate(q, studentId, `${RARITY[chosen.rarity as Rarity].label.toUpperCase()} DROP!`, `{crawler} found ${chosen.name}! Corporate Loot Distribution is reviewing the footage.`)
  }
  if(result?.duplicate) await incident(q,studentId,'duplicate')
  else if(chosen.rarity==='common') await incident(q,studentId,'common')
  await checkAchievements(q, studentId, ['boxes', 'collection', 'rarity'])
  return { alreadyOpened: false, item: await contentById(q, chosen.id), rarity: chosen.rarity as Rarity, duplicate: result?.duplicate ?? false, salvage: result?.salvage ?? 0, boxName: box.box_name }
}

/** Craft a missing collectible from salvage — the guaranteed path to any loot collectible. */
export async function craft(q: Queryable, studentId: string, contentId: string) {
  const cfg = await getConfig(q)
  const item = await contentById(q, contentId)
  if (!item || item.status !== 'published' || !['item', 'companion', 'title', 'frame', 'background'].includes(item.kind)) throw new GameError('That collectible cannot be crafted')
  if (!isAvailable(item, cfg)) throw new GameError('That collection is not open yet')
  if (item.data?.lootable === false) throw new GameError('That collectible is earned another way')
  const s = await lockStudent(q, studentId)
  const [owned] = await q.query('select 1 from inventory where student_id = $1 and content_id = $2', [studentId, contentId])
  if (owned) throw new GameError('You already own that collectible')
  const cost = cfg.craftCost[item.rarity ?? 'common'] ?? 999999
  if (s.salvage < cost) throw new GameError(`Crafting needs ${cost} salvage. You have ${s.salvage}.`)
  await q.query('update students set salvage = salvage - $2, updated_at = now() where user_id = $1', [studentId, cost])
  await q.query('insert into inventory(student_id, content_id, source) values ($1,$2,$3)', [studentId, contentId, 'crafted'])
  await recordCompletions(q, studentId, contentId, cfg, DEFAULT_OWNED)
  await announce(q, 'craft', { studentId, vars: { name: item.name } })
  await checkAchievements(q, studentId, ['craft', 'collection', 'rarity'])
  return { item, cost }
}

// ---------------------------------------------------------------- achievements
/** `quiet`: no message and no classroom screen; the automatic run sends one message of its own (lib/achievements/engine.ts). */
export async function awardAchievement(q: Queryable, studentId: string, achievementId: string, actorId: string | null, note?: string, opts: { quiet?: boolean } = {}) {
  await lockStudent(q,studentId)
  const ach = await contentById(q, achievementId)
  if (!ach || ach.kind !== 'achievement' || !['published', 'approved'].includes(ach.status)) throw new GameError('Achievement not available')
  const rows = await q.query('insert into achievements_earned(student_id, achievement_id, awarded_by, note) values ($1,$2,$3,$4) on conflict do nothing returning achievement_id', [studentId, achievementId, actorId, note?.slice(0, 200) ?? null])
  if (!rows.length) return { awarded: false }
  if (!opts.quiet) await announce(q, 'achievement', { studentId, vars: { name: ach.name, detail: `${ach.description} ${ach.data?.announce ?? ''}`.trim() }, payload: { achievementId, rarity: ach.rarity, celebrate: true } })
  // The title of a quarterly badge is given once and never turns into salvage, also when a teacher awards the badge again.
  if (ach.data?.reward && ach.data.quarterly) await q.query('insert into inventory(student_id, content_id, source) select $1, id, $3 from content where id = $2 on conflict do nothing', [studentId, String(ach.data.reward), `achievement:${achievementId}`.slice(0, 60)])
  else if (ach.data?.reward) await grantContent(q, studentId, String(ach.data.reward), `achievement:${achievementId}`)
  if (actorId) await audit(q, actorId, 'achievement.award', 'student', studentId, { achievementId, note })
  if (!opts.quiet && !['Assignment completion','Academic improvement'].includes(String(ach.data?.category))) await celebrate(q, studentId, `ACHIEVEMENT: ${ach.name}`, `{crawler} unlocked "${ach.name}". ${ach.data?.announce ?? ''}`)
  return { awarded: true }
}

export async function revokeAchievement(q: Queryable, studentId: string, achievementId: string, actorId: string, note?: string) {
  await lockStudent(q, studentId)
  const rows = await q.query('delete from achievements_earned where student_id = $1 and achievement_id = $2 returning achievement_id', [studentId, achievementId])
  if (!rows.length) return { revoked: false }
  // A quarterly badge and its title are one thing: the title goes back too, also when the student is wearing it.
  const [title] = await q.query<{ id: string }>(`delete from inventory i using content a where a.id = $2 and a.data->>'quarterly' is not null and i.student_id = $1 and i.content_id = a.data->>'reward' returning i.content_id as id`, [studentId, achievementId])
  if (title) await q.query(`update students set equipped = equipped - 'title', updated_at = now() where user_id = $1 and equipped->>'title' = $2`, [studentId, title.id])
  await audit(q, actorId, 'achievement.revoke', 'student', studentId, { achievementId, ...(note ? { note: note.slice(0, 200) } : {}), ...(title ? { title: title.id } : {}) })
  return { revoked: true }
}

/** Evaluate automatic achievements. Teacher-only achievements are never auto-awarded. */
export async function checkAchievements(q: Queryable, studentId: string, kinds: string[]) {
  const [s] = await q.query<Row>('select * from students where user_id = $1 for update', [studentId])
  if (!s) return
    if (kinds.includes('academic')) {
    for(const milestone of await checkpointMilestones(q,studentId)) {
      if(!milestone.eligible) continue
      await q.query(`insert into content(id,kind,name,rarity,description,data,status,origin) values ($1,'achievement',$2,'common','Verified checkpoint accomplishment.',$3::jsonb,'published','library') on conflict(id) do nothing`,
        [milestone.id,milestone.name,j({category:'Academic improvement',classified:milestone.classified,trigger:{type:'teacher'},condition:'Verified completed checkpoint evidence.',glyph:'book',color:'#b46bff'})])
      const [blocked]=await q.query("select 1 from audit_log where action='achievement.revoke' and entity_id=$1 and metadata->>'achievementId'=$2 limit 1",[studentId,milestone.id])
      if(!blocked) await awardAchievement(q,studentId,milestone.id,null)
    }
    const evidence=await academicEligibility(q,studentId)
    const awards=[
      ['ach-project-launch-day',evidence.project],
      ['ach-quiz-survivor',evidence.quiz],
      ['ach-unexpected-character-development',evidence.improved]
    ] as const
    for (const [id,eligible] of awards) {
      const [blocked]=await q.query("select 1 from audit_log where action='achievement.revoke' and entity_id=$1 and metadata->>'achievementId'=$2 limit 1",[studentId,id])
      const content=await contentById(q,id)
      if(eligible && !blocked && content?.status==='published') await awardAchievement(q,studentId,id,null)
    }
  }
  const candidates = await q.query<Row>(`select c.id, c.data from content c where c.kind = 'achievement' and c.status = 'published'
    and c.data->'trigger'->>'type' = any(array(select jsonb_array_elements_text($2::jsonb)))
    and not exists (select 1 from achievements_earned e where e.student_id = $1 and e.achievement_id = c.id)`, [studentId, j(kinds.flatMap(k => k === 'keycard' ? ['keycard', 'all-keycards'] : [k]))])
  if (!candidates.length) return
  const stat = async (sql: string) => Number((await q.query<{ n: number }>(sql, [studentId]))[0]?.n ?? 0)
  const cache: Record<string, number> = {}
  let bell: Set<BellKey> | undefined, auto: GameConfig | undefined
  const get = async (key: string, sql: string) => (cache[key] ??= await stat(sql))
  for (const c of candidates) {
    const t = c.data.trigger as { type: string; level?: number; count?: number; key?: string; rarity?: string; floor?: number }
    let ok = false
    switch (t.type) {
      case 'xp': ok = s.lifetime_xp > 0; break
      case 'level': ok = s.level >= (t.level ?? 999); break
      case 'race': ok = !!s.race_id; break
      case 'class': ok = !!s.class_id; break
      case 'companion': ok = !!s.equipped?.companion; break
      case 'title': ok = !!s.equipped?.title; break
      case 'equip': ok = ['headwear', 'accessory', 'tool', 'artifact'].some(k => !!s.equipped?.[k]); break
      case 'keycard': ok = !!s[`${t.key}_key`]; break
      case 'all-keycards': ok = s.copper_key && s.jade_key && s.crystal_key; break
      case 'boxes': ok = (await get('boxes', 'select count(*)::int as n from loot_boxes where student_id = $1 and opened_at is not null')) >= (t.count ?? 1); break
      case 'collection': ok = (await get('coll', `select count(*)::int as n from inventory where student_id = $1 and content_id not in ('frame-standard-issue','bg-holding-cell','title-the-unproven','title-freshly-spawned')`)) >= (t.count ?? 1); break
      case 'rarity': ok = (await stat(`select count(*)::int as n from inventory i join content c on c.id = i.content_id where i.student_id = $1 and c.rarity = '${RARITIES.includes(t.rarity as Rarity) ? t.rarity : 'mythic'}'`)) > 0; break
      case 'craft': ok = (await get('craft', `select count(*)::int as n from inventory where student_id = $1 and source = 'crafted'`)) > 0; break
      case 'objectives': ok = (await get('obj', `select count(*)::int as n from objective_progress where student_id = $1 and status = 'complete'`)) >= (t.count ?? 1); break
      case 'event': ok = (await get('event', 'select count(*)::int as n from event_participants p join classroom_events e on e.id = p.event_id where p.student_id = $1 and e.status = \'completed\' and p.contributions > 0')) > 0; break
      case 'boss': ok = (await get('boss', `select count(*)::int as n from floor_states f join classrooms c on c.campaign_grade = f.grade join students s on s.classroom_id = c.id join seasons se on se.id = f.season_id and se.status = 'active' where s.user_id = $1 and f.boss_defeated_at is not null`)) > 0; break
      // Once a teacher used its switch, a Bell Work badge belongs to the automatic achievements, also while it is off.
      case 'bell-work': if (managed(auto ??= await getConfig(q), c.id)) break; bell ??= await bellRecognition(q, studentId); ok = bell.has(t.key as BellKey); break
      case 'floor': ok = (await get('floor', `select coalesce(max(f.floor_number),0)::int as n from floor_states f join classrooms c on c.campaign_grade = f.grade join students s on s.classroom_id = c.id join seasons se on se.id = f.season_id and se.status = 'active' where s.user_id = $1 and f.released`)) >= (t.floor ?? 99); break
    }
    const [blocked]=ok ? await q.query("select 1 from audit_log where action='achievement.revoke' and entity_id=$1 and metadata->>'achievementId'=$2 limit 1",[studentId,c.id]):[]
    if (ok && !blocked) await awardAchievement(q, studentId, c.id, null)
  }
}

// ---------------------------------------------------------------- identity & equipment
export function comboDescription(race: Row | null, klass: Row | null, seed?: number) {
  if (!race || !klass) return null
  return fill(pick(COMBO_TEMPLATES, seed), { race: race.name, class: klass.name, raceAbility: race.data?.ability ?? 'mystery', classAbility: klass.data?.ability ?? 'confidence' })
}

/** Every published race is open from level 1. Rarity, level and achievements no longer matter (they still do for loot). */
export function raceAvailable(race: Row) {
  return (race.kind ?? 'race') === 'race'
}
export function classAvailable(klass: Row, level: number, cfg: GameConfig, ownedContent: Set<string>) {
  if (level < cfg.classUnlockLevel) return false
  if (ownedContent.has(klass.id)) return true
  return level >= (Number(klass.data?.unlockLevel) || 0)
}

/**
 * Race: any published race, confirmed once per academic quarter (race-lock.ts). Confirming the race the student already
 * has is allowed and locks it. Class: unlock level and change cooldown exactly as before; the two never affect each other.
 */
export async function chooseIdentity(q: Queryable, studentId: string, choice: { raceId?: string | null; classId?: string | null }) {
  const cfg = await getConfig(q)
  const s = await lockStudent(q, studentId)
  const quarter = await activeQuarter(q)
  const locked = raceLocked(s, quarter)
  const owned = new Set((await q.query<{ content_id: string }>('select content_id from inventory where student_id = $1', [studentId])).map(r => r.content_id))
  const changingClass = Boolean(choice.classId && s.class_id && choice.classId !== s.class_id)
  if (changingClass && s.identity_changed_at && cfg.identityChangeCooldownDays > 0) {
    const next = new Date(new Date(s.identity_changed_at).getTime() + cfg.identityChangeCooldownDays * 86400000)
    if (next > new Date()) throw new GameError(`Class changes are available again on ${next.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}. No cost — just a short cooldown.`)
  }
  let race: Row | null = null, klass: Row | null = null, confirmRace = false
  if (choice.raceId) {
    if (locked && choice.raceId !== s.race_id) throw new GameError(`Your race is locked for ${quarter?.name ?? 'this quarter'}. You can choose again next quarter. Picked by accident? Ask your teacher.`)
    if (choice.raceId !== s.race_id) {
      race = await contentById(q, choice.raceId)
      if (!race || race.kind !== 'race' || race.status !== 'published') throw new GameError('Unknown race')
    }
    confirmRace = !locked
  }
  if (choice.classId && choice.classId !== s.class_id) {
    klass = await contentById(q, choice.classId)
    if (!klass || klass.kind !== 'class' || klass.status !== 'published') throw new GameError('Unknown class')
    if (!classAvailable(klass, s.level, cfg, owned)) throw new GameError('That class is not unlocked yet')
  }
  if (!race && !klass && !confirmRace) return { changed: false }
  if (race || klass) await q.query('update students set race_id = coalesce($2, race_id), class_id = coalesce($3, class_id), identity_changed_at = case when $4::boolean then now() else identity_changed_at end, updated_at = now() where user_id = $1',
    [studentId, race?.id ?? null, klass?.id ?? null, changingClass])
  if (confirmRace) {
    await saveRaceLock(q, studentId, choice.raceId!, quarter)
    await audit(q, studentId, 'race.lock', 'student', studentId, { from: s.race_id ?? null, to: choice.raceId, quarter: quarter?.id ?? null })
  }
  if (race) await announce(q, 'race-chosen', { studentId, vars: { name: race.name, blurb: race.description }, payload: { raceId: race.id, celebrate: true } })
  if (klass) await announce(q, 'class-chosen', { studentId, vars: { name: klass.name, intro: klass.data?.intro ?? '' }, payload: { classId: klass.id, celebrate: true } })
  if (race || klass) await checkAchievements(q, studentId, ['race', 'class'])
  return { changed: true }
}

/**
 * Teacher correction of an accidental race choice (the caller has checked that the student is in their classes).
 * With a race: sets and locks it. Without: opens the choice again; the current race stays until the student confirms.
 * Earned and allocated Ascension points, XP, class and collection are never touched. Always audited, with the reason.
 */
export async function correctRace(q: Queryable, actorId: string, studentId: string, opts: { raceId?: string | null; reason: string }) {
  const reason = typeof opts.reason === 'string' ? opts.reason.trim() : ''
  if (reason.length < 3 || reason.length > 200) throw new GameError('Write a short reason (3 to 200 characters)')
  const s = await lockStudent(q, studentId)
  const quarter = await activeQuarter(q), before = { race: s.race_id ?? null, locked: raceLocked(s, quarter) }
  if (opts.raceId) {
    const race = await contentById(q, opts.raceId)
    if (!race || race.kind !== 'race' || race.status !== 'published') throw new GameError('Unknown race')
    await q.query('update students set race_id = $2, updated_at = now() where user_id = $1', [studentId, race.id])
    await saveRaceLock(q, studentId, race.id, quarter)
    await checkAchievements(q, studentId, ['race'])
  } else await clearRaceLock(q, studentId)
  await audit(q, actorId, 'race.correct', 'student', studentId, { from: before.race, wasLocked: before.locked, to: opts.raceId ?? null, reopened: !opts.raceId, quarter: quarter?.id ?? null, reason })
  return { raceId: opts.raceId ?? before.race, locked: Boolean(opts.raceId) }
}

export async function equip(q: Queryable, studentId: string, slot: EquipSlot, contentId: string | null) {
  if (!EQUIP_SLOTS.includes(slot)) throw new GameError('Unknown equipment slot')
  const s = await lockStudent(q, studentId)
  const equipped = { ...(s.equipped ?? {}) }
  if (contentId) {
    const item = await contentById(q, contentId)
    const kindForSlot: Record<string, string> = { companion: 'companion', title: 'title', frame: 'frame', background: 'background' }
    const okKind = kindForSlot[slot] ? item?.kind === kindForSlot[slot] : item?.kind === 'item' && item?.slot === slot
    if (!item || !okKind) throw new GameError('That does not fit in this slot')
    const [own] = await q.query('select 1 from inventory where student_id = $1 and content_id = $2', [studentId, contentId])
    if (!own && !DEFAULT_OWNED.includes(contentId)) throw new GameError('You do not own that collectible yet')
    equipped[slot] = contentId
    // A collected backdrop chosen now is worn instead of the level-unlocked background (lib/art/customize.ts backdropOf).
    await q.query(`update students set equipped = $2::jsonb, prefs = case when $3::boolean then prefs || jsonb_build_object($4::text, 'item') else prefs end, updated_at = now() where user_id = $1`, [studentId, j(equipped), slot === 'background', BACKDROP_PREF])
    await announce(q, slot === 'companion' ? 'companion' : 'equip', { studentId, vars: { name: item.name } })
  } else {
    delete equipped[slot]
    await q.query('update students set equipped = $2::jsonb, updated_at = now() where user_id = $1', [studentId, j(equipped)])
  }
  await checkAchievements(q, studentId, ['companion', 'equip', 'title'])
  return { equipped }
}

/** Level-unlocked border or background. Cosmetic only: no inventory row, loot, salvage or XP is involved. A look that
 *  was chosen stays chosen if XP is later corrected downward; only choosing a new one checks the level. */
export async function chooseLook(q: Queryable, studentId: string, kind: LookKind, key: string) {
  const list: readonly Look[] | undefined = Object.hasOwn(LOOKS, kind) ? LOOKS[kind] : undefined
  const look = list?.find(l => l.key === key)
  if (!look) throw new GameError('Unknown customization')
  if ((kind === 'aura' && !premiumFlags(await getConfig(q)).auras) || (kind === 'platform' && !premiumFlags(await getConfig(q)).platforms)) throw new GameError('Your teacher has not opened that yet')
  const s = await lockStudent(q, studentId)
  if (s.level < look.level) throw new GameError(`${look.name} unlocks at level ${look.level}`)
  await q.query('update students set prefs = prefs || jsonb_build_object($2::text, $3::text) || $4::jsonb, updated_at = now() where user_id = $1', [studentId, LOOK_PREF[kind], key, j(kind === 'scene' ? { [BACKDROP_PREF]: 'scene' } : {})])
  return { kind, key }
}

export async function setPalette(q: Queryable, studentId: string, palette: string) {
  const [ok] = await q.query(`select 1 from content where kind = 'color' and status = 'published' and data->>'key' = $1`, [palette])
  if (!ok) throw new GameError('Unknown color')
  await q.query('update students set palette = $2, updated_at = now() where user_id = $1', [studentId, palette])
}

// ---------------------------------------------------------------- objectives, floors & bosses
export async function setObjectiveStatus(q: Queryable, objectiveId: string, studentIds: string[], status: 'complete' | 'excused' | 'clear', actorId: string) {
  const [obj] = await q.query<Row>('select * from objectives where id = $1', [objectiveId])
  if (!obj) throw new GameError('Objective not found', 404)
  let changed = 0
  for (const sid of [...new Set(studentIds)].sort()) {
    await lockStudent(q,sid)
    const [previous]=await q.query('select status from objective_progress where objective_id=$1 and student_id=$2',[objectiveId,sid])
    if (status === 'clear') {
      const r = await q.query('delete from objective_progress where objective_id = $1 and student_id = $2 returning student_id', [objectiveId, sid])
      changed += r.length
      continue
    }
    const r = await q.query(`insert into objective_progress(objective_id, student_id, status, verified_by) values ($1,$2,$3,$4)
      on conflict (objective_id, student_id) do update set status = excluded.status, verified_by = excluded.verified_by, verified_at = now()
      returning (xmax = 0) as inserted`, [objectiveId, sid, status, actorId])
    if (r.length) {
      changed++
      if (status === 'complete') {
        if(previous?.status!=='complete') await announce(q, 'objective', { studentId: sid, vars: { name: obj.title } })
        await checkAchievements(q, sid, ['objectives','academic'])
      }
    }
  }
  await audit(q, actorId, `objective.${status}`, 'objective', objectiveId, { count: studentIds.length })
  return { changed }
}

async function studentsInCampaign(q: Queryable, grade: string) {
  return q.query<{ user_id: string; classroom_id: string }>('select s.user_id, s.classroom_id from students s join classrooms c on c.id = s.classroom_id join app_users u on u.id = s.user_id where c.campaign_grade = $1 and c.active and u.active', [grade])
}

export async function setFloorReleased(q: Queryable, seasonId: string, grade: string, floor: number, released: boolean, actorId: string, silent = false) {
  const rows = await q.query<Row>('update floor_states set released = $4, released_at = case when $4 then coalesce(released_at, now()) else null end where season_id = $1 and grade = $2 and floor_number = $3 and released is distinct from $4 returning floor_id', [seasonId, grade, floor, released])
  if (!rows.length) {
    const [exists]=await q.query('select 1 from floor_states where season_id=$1 and grade=$2 and floor_number=$3',[seasonId,grade,floor])
    if(!exists)throw new GameError('Floor not found',404)
    return
  }
  await audit(q, actorId, released ? 'floor.release' : 'floor.lock', 'floor', `${grade}:${floor}`, { seasonId })
  if (released) {
    const f = await contentById(q, rows[0].floor_id)
    for (const s of await studentsInCampaign(q, grade)) {
      if(!silent) await announce(q, 'floor', { studentId: s.user_id, vars: { floor, name: f?.name, intro: f?.data?.announce ?? f?.description }, payload: { floor } })
      await checkAchievements(q, s.user_id, ['floor'])
    }
    const classes = await q.query<{ id: string }>('select id from classrooms where campaign_grade = $1 and active', [grade])
    for (const c of silent?[]:classes) await q.query(`insert into announcements(classroom_id, kind, headline, body, expression, is_public) values ($1,'floor',$2,$3,'smug',true)`, [c.id, `WEEK ${floor} NOW OPEN · ${worldForFloor(floor).name.toUpperCase()}: ${f?.name ?? ''}`.slice(0, 140), String(f?.data?.announce ?? '')])
  }
}

export async function setBossDefeated(q: Queryable, seasonId: string, grade: string, floor: number, defeated: boolean, actorId: string) {
  const rows = await q.query<Row>('update floor_states set boss_defeated_at = case when $4 then coalesce(boss_defeated_at, now()) else null end where season_id = $1 and grade = $2 and floor_number = $3 and (boss_defeated_at is not null) is distinct from $4 returning boss_id', [seasonId, grade, floor, defeated])
  if (!rows.length) {
    const [exists]=await q.query('select 1 from floor_states where season_id=$1 and grade=$2 and floor_number=$3',[seasonId,grade,floor])
    if(!exists)throw new GameError('Floor not found',404)
    return
  }
  await audit(q, actorId, defeated ? 'boss.defeat' : 'boss.reset', 'floor', `${grade}:${floor}`, { seasonId })
  if (defeated && rows[0].boss_id) {
    const b = await contentById(q, rows[0].boss_id)
    for (const s of await studentsInCampaign(q, grade)) {
      await announce(q, 'boss', { studentId: s.user_id, vars: { name: b?.name, defeat: b?.data?.defeat }, payload: { bossId: b?.id } })
      await checkAchievements(q, s.user_id, ['boss'])
    }
    const classes = await q.query<{ id: string }>('select id from classrooms where campaign_grade = $1 and active', [grade])
    for (const c of classes) await q.query(`insert into announcements(classroom_id, kind, headline, body, expression, is_public) values ($1,'boss',$2,$3,'excited',true)`, [c.id, `BOSS DEFEATED: ${b?.name ?? ''}`.slice(0, 140), String(b?.data?.defeat ?? '')])
  }
}

// ---------------------------------------------------------------- classroom events
export async function contributeToEvent(q: Queryable, eventId: string, studentIds: string[], amount: number, actorId: string) {
  const [ev] = await q.query<Row>('select * from classroom_events where id = $1 for update', [eventId])
  if (!ev) throw new GameError('Event not found', 404)
  if (ev.status !== 'active') throw new GameError('That event is not active')
  if (!Number.isInteger(amount) || amount < 1 || amount > 100) throw new GameError('Contribution must be 1–100')
  const valid = await q.query<{ user_id: string }>('select user_id from students where user_id = any(array(select jsonb_array_elements_text($1::jsonb))::uuid[]) and classroom_id = any(array(select jsonb_array_elements_text($2::jsonb))::uuid[])', [j(studentIds), j(ev.classroom_ids)])
  for (const s of valid) {
    await q.query('insert into event_participants(event_id, student_id, contributions) values ($1,$2,$3) on conflict (event_id, student_id) do update set contributions = event_participants.contributions + excluded.contributions', [eventId, s.user_id, amount])
  }
  const [{ progress }] = await q.query<{ progress: number }>('update classroom_events set progress = progress + $2 where id = $1 returning progress', [eventId, valid.length * amount])
  await audit(q, actorId, 'event.contribute', 'event', eventId, { students: valid.length, amount })
  return { progress, goal: ev.goal, counted: valid.length }
}

export async function completeEvent(q: Queryable, eventId: string, actorId: string) {
  const [ev] = await q.query<Row>('select * from classroom_events where id = $1 for update', [eventId])
  if (!ev) throw new GameError('Event not found', 404)
  if (ev.status === 'completed') return { rewarded: 0 }
  await q.query(`update classroom_events set status = 'completed', completed_at = now() where id = $1`, [eventId])
  const participants = await q.query<{ student_id: string }>('select student_id from event_participants where event_id = $1 and contributions > 0 and rewarded_at is null', [eventId])
  for (const p of participants) {
    if (ev.reward_content_id) await grantContent(q, p.student_id, ev.reward_content_id, `event:${eventId}`)
    await q.query('update event_participants set rewarded_at = now() where event_id = $1 and student_id = $2', [eventId, p.student_id])
    await announce(q, 'event-complete', { studentId: p.student_id, vars: { name: ev.name } })
    await checkAchievements(q, p.student_id, ['event'])
  }
  for (const cid of ev.classroom_ids as string[]) await q.query(`insert into announcements(classroom_id, kind, headline, body, expression, is_public) values ($1,'event-complete',$2,$3,'proud',true)`, [cid, `EVENT COMPLETE: ${ev.name}`.slice(0, 140), 'The class completed the event together. Participating crawlers have received their rewards.'])
  await audit(q, actorId, 'event.complete', 'event', eventId, { rewarded: participants.length })
  return { rewarded: participants.length }
}
