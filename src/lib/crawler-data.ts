import 'server-only'
import { backdropOf, effectOf, looksAfter } from './art/customize'
import { premiumFlags } from './premium/flags'
import { availableSql, releasedJson } from './collections/seasonal'
import { paintedArt } from './art/painted'
import { sceneForFloor, worldForFloor } from './worlds'
import {currentInstructionalWeek} from './season/server'
import { getDb, type Row } from './db'
import { getConfig, raceAvailable, classAvailable, comboDescription, DEFAULT_OWNED } from './game/engine'
import { levelProgress } from './game/config'
import { activeQuarter, raceLocked } from './game/race-lock'
import { studentBoard } from './recognition/leaderboards'

/** The painting for the current world (the "Current world" background). */
export const worldImageFor = (floor: number) => paintedArt('world-' + worldForFloor(floor).id) ?? sceneForFloor(floor)

export async function getCrawler(userId: string) {
  const db = await getDb()
  const cfg = await getConfig(db)
  const [s] = await db.query<Row>(`select s.*, c.name as classroom_name, c.grade, c.campaign_grade, c.rankings_enabled, c.celebrations_enabled
    from students s join classrooms c on c.id = s.classroom_id where s.user_id = $1`, [userId])
  if (!s) return null
  const ids = [s.race_id, s.class_id, ...Object.values(s.equipped ?? {})].filter(Boolean) as string[]
  const rows = ids.length ? await db.query<Row>(`select id, kind, name, rarity, slot, description, data from content where id = any(array(select jsonb_array_elements_text($1::jsonb)))`, [JSON.stringify(ids)]) : []
  const byId = new Map(rows.map(r => [r.id as string, r]))
  const equipped: Record<string, Row | undefined> = {}
  for (const [slot, id] of Object.entries(s.equipped ?? {})) equipped[slot] = byId.get(id as string)
  const [{ n: unopened }] = await db.query<{ n: number }>('select count(*)::int as n from loot_boxes where student_id = $1 and opened_at is null', [userId])
  const [season] = await db.query<Row>(`select id, name, theme, ends_on::text as ends_on from seasons where status = 'active' limit 1`)
  const [floorRow] = season ? await db.query<{ n: number }>(`select coalesce(max(floor_number), 1)::int as n from floor_states where season_id = $1 and grade = $2 and released`, [season.id, s.campaign_grade]) : [{ n: 1 }]
  const race = s.race_id ? byId.get(s.race_id) ?? null : null
  const klass = s.class_id ? byId.get(s.class_id) ?? null : null
  const floor = season ? await currentInstructionalWeek(db, season.id, s.campaign_grade, floorRow?.n ?? 1) : 1
  const worldImage = worldImageFor(floor), premium = premiumFlags(cfg)
  return {
    s, cfg, season: season ?? null, floor, unopened, worldImage, backdrop: backdropOf(s.prefs, worldImage), premium,
    aura: effectOf(s.prefs, 'aura', premium.auras).key, platform: effectOf(s.prefs, 'platform', premium.platforms).key,
    progress: levelProgress(s.xp, cfg.levelThresholds), race, klass, equipped,
    title: equipped.title?.name ?? klass?.data?.title ?? 'The Unproven',
    combo: comboDescription(race, klass, s.crawler_name.length + (s.level ?? 0)),
    canChooseRace: true, raceConfirmed: raceLocked(s, season as { id: string } | null ?? null), canChooseClass: s.level >= cfg.classUnlockLevel,
  }
}
export type Crawler = NonNullable<Awaited<ReturnType<typeof getCrawler>>>

export async function getDashboard(c: Crawler) {
  const db = await getDb()
  const uid = c.s.user_id as string
  const [achievements, objectives, announcements, collection, events, ads, nextClasses] = await Promise.all([
    db.query<Row>(`select c.id, c.kind, c.name, c.rarity, c.data, c.description, e.earned_at from achievements_earned e join content c on c.id = e.achievement_id where e.student_id = $1 order by e.earned_at desc limit 4`, [uid]),
    c.season ? db.query<Row>(`select o.id, o.title, o.category, o.game_label, o.optional, o.floor_number, o.due_on::text as due_on, p.status
      from objectives o left join objective_progress p on p.objective_id = o.id and p.student_id = $1
      where o.season_id = $2 and o.grade = $3 and o.floor_number <= $4 order by (p.status is not null), o.floor_number desc, o.due_on nulls last limit 8`, [uid, c.season.id, c.s.campaign_grade, c.floor]) : Promise.resolve([]),
    db.query<Row>(`select id::text, kind, headline, body, expression, created_at, seen_at from announcements where student_id = $1 or (classroom_id = $2 and is_public) order by created_at desc limit 6`, [uid, c.s.classroom_id]),
    db.query<Row>(`select (select count(*)::int from content where status = 'published' and kind in ('race','class','item','companion','achievement','title','frame','background') and ${availableSql('content', 4)}
        and (data->>'quarterly' is null or id in (select content_id from inventory where student_id = $1) or id in (select achievement_id from achievements_earned where student_id = $1))) as total,
      (select count(*)::int from inventory i join content c on c.id = i.content_id where i.student_id = $1 and c.kind in ('item','companion','title','frame','background')) +
      (select count(*)::int from achievements_earned where student_id = $1) + (case when $2::text is null then 0 else 1 end) + (case when $3::text is null then 0 else 1 end) as owned`, [uid, c.s.race_id, c.s.class_id, releasedJson(c.cfg)]),
    db.query<Row>(`select id, name, announcement, art, mode, goal, progress, objective, ends_at from classroom_events where status = 'active' and $1 = any(classroom_ids) order by created_at desc`, [c.s.classroom_id]),
    db.query<Row>(`select name, description from content where kind = 'ad' and status = 'published' order by random() limit 1`),
    db.query<Row>(`select name, (data->>'unlockLevel')::int as level from content where kind = 'class' and status = 'published' and (data->>'unlockLevel') is not null and (data->>'unlockLevel')::int > $1 order by 2 limit 1`, [c.s.level]),
  ])
  const board = await studentBoard(db, uid, 'class', 'season')
  const ranking = board.available ? board.rows : null
  const cfg = c.cfg
  const upcoming: { label: string; at: number }[] = []
  const L = c.s.level as number
  if (!c.progress.max) upcoming.push({ label: `Standard Compensation Box`, at: L + 1 })
  for (const [lvl, box] of Object.entries(cfg.milestoneBoxes)) if (Number(lvl) > L) { upcoming.push({ label: box.replace('box-', '').replace(/-/g, ' ').replace(/\b\w/g, m => m.toUpperCase()) + ' (milestone)', at: Number(lvl) }); break }
  if (L < cfg.classUnlockLevel) upcoming.push({ label: 'Class selection', at: cfg.classUnlockLevel })
  for (const k of nextClasses) upcoming.push({ label: `Class: ${k.name}`, at: k.level })
  upcoming.push(...looksAfter(c.s.level))
  upcoming.sort((a, b) => a.at - b.at)
  return { achievements, objectives, announcements, collection: collection[0] as { total: number; owned: number }, events, ad: ads[0], ranking, upcoming: upcoming.slice(0, 5) }
}

export async function getSelectionData(c: Crawler) {
  const db = await getDb()
  const uid = c.s.user_id as string
  const [races, classes, owned, quarter] = await Promise.all([
    db.query<Row>(`select id, kind, name, rarity, description, data from content where kind = 'race' and status = 'published' order by sort_order, name`),
    db.query<Row>(`select id, kind, name, rarity, description, data from content where kind = 'class' and status = 'published' order by sort_order, name`),
    db.query<{ content_id: string }>('select content_id from inventory where student_id = $1', [uid]),
    activeQuarter(db),
  ])
  const ownedSet = new Set(owned.map(o => o.content_id))
  const cooldownUntil = c.s.identity_changed_at && c.cfg.identityChangeCooldownDays > 0 ? new Date(new Date(c.s.identity_changed_at).getTime() + c.cfg.identityChangeCooldownDays * 86400000) : null
  return {
    races: races.map(r => ({ ...r, available: raceAvailable(r), requirement: '' })),
    classes: classes.map(k => ({ ...k, available: classAvailable(k, c.s.level, c.cfg, ownedSet), requirement: `Level ${Math.max(c.cfg.classUnlockLevel, Number(k.data?.unlockLevel) || 0)}` })),
    raceLock: { locked: raceLocked(c.s, quarter), quarter: quarter?.name ?? null, endsOn: quarter?.ends_on ?? null },
    cooldownUntil: cooldownUntil && cooldownUntil > new Date() ? cooldownUntil.toISOString() : null,
  }
}

export async function getInventory(uid: string) {
  const db = await getDb()
  const rows = await db.query<Row>(`select c.id, c.kind, c.name, c.rarity, c.slot, c.description, c.data, i.quantity, i.first_acquired_at, i.source from inventory i join content c on c.id = i.content_id where i.student_id = $1 order by c.kind, c.name`, [uid])
  const defaults = await db.query<Row>(`select id, kind, name, rarity, slot, description, data, 1 as quantity from content where id = any(array(select jsonb_array_elements_text($1::jsonb))) and not exists (select 1 from inventory i where i.student_id = $2 and i.content_id = content.id)`, [JSON.stringify(DEFAULT_OWNED), uid])
  const colors = await db.query<Row>(`select id, kind, name, data from content where kind = 'color' and status = 'published' order by sort_order`)
  return { items: [...rows, ...defaults], colors }
}
