// Season start and rollover preview. startSeason is the existing createSeasonAction body, moved here unchanged so the
// Quarterly Setup Wizard and Campaigns share one implementation. The approved rules are:
//   • the previous active season is archived and its open Broadcast song is closed;
//   • identity (crawler name, race, class, cosmetics) and collection (inventory, achievements, loot) always carry over;
//   • XP, level, keycards and current floor reset for every student unless the administrator chooses to keep XP;
//   • floor 1 is released for every grade; objectives may be copied from the previous season.
// No other carryover or reset policy exists. rolloverPreview only reads.
import type { Queryable } from '../db.ts'
import { j } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { GameError, audit, activeSeasonId } from '../game/engine.ts'
import { FLOORS } from '../content/world.ts'
import { closeSeasonSongs } from '../broadcast.ts'
import { preserveLevelsBeforeReset } from '../ascension/server.ts'
import { startQuarterBadges } from '../achievements/engine.ts'
import { quarterAuthority } from './authority.ts'

export type SeasonInput = { name: string; theme: string; startsOn: string; endsOn: string; copyObjectives: boolean; carryXp: boolean }

export async function startSeason(q: Queryable, user: SessionUser, input: SeasonInput) {
  // An administrator, or the only teacher with active classes (the season is school-wide): src/lib/season/authority.ts.
  await quarterAuthority(q, user).catch(e => { throw new GameError(`Only an administrator can start a season here. ${(e as Error).message}`, 403) })
  const name = input.name.trim()
  if (name.length < 2 || name.length > 80) throw new GameError('Season name must be 2–80 characters')
  for (const d of [input.startsOn, input.endsOn]) if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new GameError('Dates are required')
  const prev = await activeSeasonId(q)
  if (prev) await q.query(`update seasons set status = 'archived', archived_at = now() where id = $1`, [prev])
  if (prev) await closeSeasonSongs(q, prev) // OASIS: archiving the quarter closes the open song
  const [s] = await q.query<{ id: string }>(`insert into seasons(name, theme, starts_on, ends_on, status, carryover) values ($1,$2,$3,$4,'active',$5::jsonb) returning id`,
    [name, input.theme.slice(0, 400), input.startsOn, input.endsOn, j({ identity: true, collection: true, xp: input.carryXp })])
  for (const grade of ['6th', '7th', '8th']) for (const f of FLOORS) {
    await q.query('insert into floor_states(season_id, grade, floor_number, floor_id, boss_id, released, released_at) values ($1,$2,$3,$4,$5,$6,$7)', [s.id, grade, f.number, f.id, f.boss, f.number === 1, f.number === 1 ? new Date() : null])
  }
  if (prev && input.copyObjectives) {
    await q.query(`insert into objectives(season_id, grade, floor_number, title, category, game_label, description, optional, boss_id)
      select $1, grade, floor_number, title, category, game_label, description, optional, boss_id from objectives where season_id = $2`, [s.id, prev])
  }
  // Identity and collection always carry over. XP/levels/keycards reset unless the teacher chose to keep them.
  if (!input.carryXp) await preserveLevelsBeforeReset(q)
  if (!input.carryXp) await q.query('update students set xp = 0, level = 1, copper_key = false, jade_key = false, crystal_key = false, current_floor = 1, updated_at = now()')
  // The only place where approved quarterly achievements can start: the change itself, by the person allowed to make it.
  await startQuarterBadges(q, s.id, prev)
  await audit(q, user.id, 'season.create', 'season', s.id, { previous: prev, carryXp: input.carryXp, copyObjectives: input.copyObjectives })
  return { id: s.id, previous: prev }
}

export type RolloverItem = { key: string; label: string; count: number; detail: string }
export type RolloverPreview = {
  season: { id: string; name: string; starts_on: string; ends_on: string } | null
  historical: RolloverItem[]; carried: RolloverItem[]; reset: RolloverItem[]; confirm: RolloverItem[]
}

const exists = async (q: Queryable, table: string) => !!(await q.query<{ ok: boolean }>(`select to_regclass($1) is not null as ok`, [`public.${table}`]))[0]?.ok
async function n(q: Queryable, table: string, sql: string, params: unknown[] = []) {
  if (!(await exists(q, table))) return -1
  return (await q.query<{ n: number }>(sql, params))[0]?.n ?? 0
}

/** Read-only description of what starting a new season would do, using only the existing rules. */
export async function rolloverPreview(q: Queryable, opts: { carryXp: boolean; copyObjectives: boolean }): Promise<RolloverPreview> {
  const [season] = await q.query<{ id: string; name: string; starts_on: string; ends_on: string }>(`select id, name, starts_on::text, ends_on::text from seasons where status = 'active' limit 1`)
  const sid = season?.id ?? null
  const c = (table: string, sql: string, params: unknown[] = []) => n(q, table, sql, params)
  const students = await c('students', 'select count(*)::int as n from students')
  const withXp = await c('students', 'select count(*)::int as n from students where xp > 0 or level > 1 or current_floor > 1')
  const withKeys = await c('students', 'select count(*)::int as n from students where copper_key or jade_key or crystal_key')
  const objectives = sid ? await c('objectives', 'select count(*)::int as n from objectives where season_id = $1', [sid]) : 0
  const item = (key: string, label: string, count: number, detail: string): RolloverItem => ({ key, label, count, detail })
  const historical = [
    item('xp_events', 'XP history', await c('xp_events', 'select count(*)::int as n from xp_events'), 'Every XP event stays in the ledger and in lifetime XP.'),
    item('achievements', 'Achievements earned', await c('achievements_earned', 'select count(*)::int as n from achievements_earned'), 'Lifetime accomplishments; never removed by a new season.'),
    item('awards', 'Weekly awards and Hall of Legends records', await c('weekly_awards', 'select count(*)::int as n from weekly_awards'), 'Recorded with their week and season.'),
    item('showcase', 'Showcase entries', await c('showcase_entries', 'select count(*)::int as n from showcase_entries'), 'Kept with their original season.'),
    item('cfu', 'Check-for-understanding responses', await c('live_responses', 'select count(*)::int as n from live_responses'), 'Kept as CFU history.'),
    item('objective_progress', 'Objective completions', await c('objective_progress', 'select count(*)::int as n from objective_progress'), 'Stay attached to this season’s objectives.'),
    item('project_help', 'Project help records', await c('project_help', 'select count(*)::int as n from project_help'), 'Kept as history.'),
    item('enrollment', 'Enrollment history', await c('enrollment_history', 'select count(*)::int as n from enrollment_history'), 'Every class a student has been in.'),
    item('season', 'Current season', season ? 1 : 0, season ? `“${season.name}” is archived (read-only) and its open Broadcast song is closed.` : 'No active season yet.'),
  ].filter(i => i.count >= 0)
  const carried = [
    item('identity', 'Crawler identity', students, 'Crawler name, race, class, palette and equipped cosmetics.'),
    item('inventory', 'Collections', await c('inventory', 'select count(*)::int as n from inventory'), 'Inventory items, titles, frames and backgrounds.'),
    item('loot', 'Loot boxes', await c('loot_boxes', 'select count(*)::int as n from loot_boxes'), 'Opened and unopened boxes.'),
    item('lifetime', 'Lifetime XP', students, 'lifetime_xp is never reset.'),
    ...(opts.carryXp ? [item('xp', 'Seasonal XP, level, keycards and floor', withXp, 'Kept, because “keep XP” is selected.')] : []),
    ...(opts.copyObjectives && objectives > 0 ? [item('objectives', 'Academic objectives (copied)', objectives, 'Copied into the new season as new, uncompleted objectives.')] : []),
  ]
  const reset = opts.carryXp ? [] : [
    item('xp', 'Seasonal XP and level', withXp, 'Set to 0 XP / level 1 for every student (existing season rule).'),
    item('keys', 'Keycards', withKeys, 'Copper, jade and crystal keycards cleared.'),
    item('floor', 'Current floor', students, 'Every crawler restarts on floor 1; floor 1 is released for all grades.'),
  ]
  const confirm = [
    item('archive', 'Archive the current season', season ? 1 : 0, 'Cannot be undone from the app. Take a database backup first.'),
    ...(!opts.carryXp ? [item('reset_all', 'Reset applies to every student in every class', students, 'The existing rule is school-wide, not per class.')] : []),
    ...(!opts.copyObjectives && objectives > 0 ? [item('objectives', 'Objectives are not copied', objectives, 'The new season starts with no objectives.')] : []),
  ].filter(i => i.count > 0)
  return { season: season ?? null, historical, carried, reset, confirm }
}
