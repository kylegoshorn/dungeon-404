// Three-world presentation layer (Sprint 6). Pure module: no database or framework imports.
//
// The database still stores nine `floor_number`s per grade campaign (floor_states, objectives,
// boss defeats). This module presents them as OASIS's three worlds without changing any stored data:
//   floor N  ==  academic Week N   (1..9)
//   World = ceil(N / 3):  1–3 Boot Sector · 4–6 Code Caverns · 7–9 Nexus Heights
// The floor at the end of each world (3, 6, 9) is that world's major boss encounter; the other
// floors keep their bosses as smaller weekly encounters. Individual XP levels (1–20) are separate.
// See WORLD_STRUCTURE.md for the future schema changes this layer stands in for.
import { WORLD_GROUPS } from './cfu/model.ts'

export const BRAND = {
  presenter: 'THE OASIS PRESENTS',
  title: 'DUNGEON 404',
  subtitle: 'THE CLASSROOM CRAWL',
  tagline: 'Education is mandatory. Escape not found.',
  premise: 'Glimmerdyne Interstellar Edutainment Holdings has acquired the educational entertainment division of the OASIS and transformed it into a classroom dungeon-crawling competition. H.A.L.L. Monitor, a hallway supervisor promoted by clerical error, is your announcer.',
} as const

export type World = {
  number: 1 | 2 | 3; id: string; name: string; weeks: [number, number, number]; bossWeek: number
  setting: string; summary: string; accent: string; glow: string; scene: string
}
export const WORLDS: readonly World[] = [
  { number: 1, id: 'boot-sector', name: WORLD_GROUPS[0], weeks: [1, 2, 3], bossWeek: 3, accent: '#f2a93b', glow: '#ff8a1f', scene: '/art/crawl/floor-1.webp',
    setting: 'Industrial technology and computer infrastructure', summary: 'Orientation and foundational learning. The dungeon boots up, one humming server rack at a time.' },
  { number: 2, id: 'code-caverns', name: WORLD_GROUPS[1], weeks: [4, 5, 6], bossWeek: 6, accent: '#3fd6c4', glow: '#22c7b8', scene: '/art/crawl/floor-5.webp',
    setting: 'Underground technological environments', summary: 'Character development and deeper challenges beneath the circuitry.' },
  { number: 3, id: 'nexus-heights', name: WORLD_GROUPS[2], weeks: [7, 8, 9], bossWeek: 9, accent: '#b98cff', glow: '#b46bff', scene: '/art/crawl/floor-9.webp',
    setting: 'Monumental futuristic architecture', summary: 'Advanced challenges and final projects at the top of the OASIS skyline.' },
]
export const WEEKS = 9

/** Clamp any stored floor number (the schema allows 1–99) into the nine-week season. */
export function weekForFloor(floor: number) { return Math.min(WEEKS, Math.max(1, Math.floor(Number(floor) || 1))) }
export function worldForWeek(week: number): World { return WORLDS[Math.ceil(weekForFloor(week) / 3) - 1] }
export function worldForFloor(floor: number): World { return worldForWeek(weekForFloor(floor)) }
/** 1, 2 or 3: which week of its world this is. */
export function weekInWorld(week: number) { return ((weekForFloor(week) - 1) % 3) + 1 }
/** True for the end-of-world encounter (weeks 3, 6, 9). Other weeks' bosses are weekly encounters. */
export function isMajorBossWeek(week: number) { return weekForFloor(week) % 3 === 0 }
export function sceneForFloor(floor: number) { return `/art/crawl/floor-${weekForFloor(floor)}.webp` }

/** "World 1 · Boot Sector · Week 2" */
export function locationLabel(floor: number) {
  const w = weekForFloor(floor), wd = worldForWeek(w)
  return `World ${wd.number} · ${wd.name} · Week ${w}`
}
/** Short form for chips: "Boot Sector · Wk 2" */
export function shortLocation(floor: number) { const w = weekForFloor(floor); return `${worldForWeek(w).name} · Wk ${w}` }
