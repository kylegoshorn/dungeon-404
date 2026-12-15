// Sprint 18 · Boss checkpoint alignment PREVIEW. Read-only: it compares the curriculum's Boss days with the game's
// scheduled encounters and reports conflicts. It activates no progression policy and changes no XP threshold,
// level, Boss eligibility, loot, keycard or achievement. Boss completion still requires verified academic evidence.
import { WORLDS } from '../worlds.ts'

/** Curriculum Boss checkpoints by grade (day numbers), as set out for this quarter. */
export const BOSS_CHECKPOINTS: Record<string, number[]> = { '6th': [13, 24, 43], '7th': [13, 29, 38], '8th': [8, 23, 40] }
/** The game's existing encounter weeks (end of each world). */
export const ENCOUNTER_WEEKS = [3, 6, 9]

export type AlignmentRow = {
  checkpoint: number; day: number; title: string | null; curriculumWorld: string; bossInTitle: boolean
  date: string | null; week: number | null; gameWorld: string | null; encounterWeek: number; encounterWorld: string; conflicts: string[]
}
export function bossAlignment(grade: string, items: { day_number: number | null; title: string; world: string }[], dateOf: (day: number) => string | null, dates: string[]): AlignmentRow[] {
  return (BOSS_CHECKPOINTS[grade] ?? []).map((day, i) => {
    const item = items.find(x => x.day_number === day) ?? null
    const date = dateOf(day), idx = date ? dates.indexOf(date) : -1
    const week = idx >= 0 ? Math.min(9, Math.floor(idx / 5) + 1) : null
    const gameWorld = week ? WORLDS[Math.ceil(week / 3) - 1].name : null
    const encounterWeek = ENCOUNTER_WEEKS[i], encounterWorld = WORLDS[i].name
    const conflicts: string[] = []
    if (!item) conflicts.push(`No Day ${day} in the curriculum`)
    else if (!/boss/i.test(item.title)) conflicts.push(`Day ${day} is not titled as a Boss Battle`)
    if (item && item.world && !new RegExp(`\\b${i + 1}\\b|${encounterWorld.split(' ')[0]}`, 'i').test(item.world)) conflicts.push(`Curriculum World “${item.world}” differs from ${encounterWorld}`)
    if (!date) conflicts.push('Not scheduled (no date)')
    else if (week !== encounterWeek) conflicts.push(`Falls in week ${week}; the game's encounter is week ${encounterWeek}`)
    return { checkpoint: i + 1, day, title: item?.title ?? null, curriculumWorld: item?.world ?? '', bossInTitle: Boolean(item && /boss/i.test(item.title)), date, week, gameWorld, encounterWeek, encounterWorld, conflicts }
  })
}
