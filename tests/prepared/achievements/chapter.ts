// SPRINT 1 PREPARATION · the twelve quarterly badges exactly as proposed for approval. NOT part of the application.
// Every word a student would read is in this file. Nothing here is final until Kyle approves it.
import { GOALS, quarterlyId, type Grade } from './rules.ts'

export type Proposal = {
  key: (typeof import('./rules.ts').QUARTERLY)[number]
  name: string; rarity: 'common' | 'uncommon' | 'rare' | 'epic'; glyph: string; color: string; category: string
  /** goal in a full quarter; 0 = a share of everything that was held, decided on the last class day */ usual: number
  /** what a locked badge says; `n` is this student's own target */ requirement: (n: number, g?: Grade) => string
  /** shown once earned */ description: string
  /** what the System says */ announce: string
  /** text-only title, never in boxes, never craftable; null = the badge itself is the reward */ title: { name: string; description: string } | null
}
const CHECKS = 'Checks on days you were absent or excused do not count.'
/** "Steady" in the words of each grade. Without a grade: the general sentence stored with the badge. */
const steady = (g?: Grade) => (g === '6th' ? 'A week is steady when your weekly typing is done and you miss no more than one lesson check.' : g ? 'A week is steady when you miss no more than one Bell Work answer or lesson check.' : 'A week is steady when you miss no more than one piece of class work.')
const s = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export const CHAPTER: Proposal[] = [
  { key: 'systems-check', name: 'Systems Check', rarity: 'common', glyph: 'chip', color: '#3fa7ff', category: 'Assignment completion', usual: 1,
    requirement: () => 'Take part in one lesson check this quarter.',
    description: 'You took part in your first lesson check of the quarter.',
    announce: 'All systems respond. One crawler, fully operational. We are as surprised as you are.', title: null },
  { key: 'signal-strength', name: 'Signal Strength', rarity: 'common', glyph: 'wifi', color: '#22c7b8', category: 'Assignment completion', usual: 5,
    requirement: n => `Take part in ${s(n, 'lesson check')} this quarter, right or wrong.${n === GOALS.signal ? ' If your class has fewer, 3 out of 4 is enough.' : ''}`,
    description: 'You kept taking part in lesson checks.',
    announce: 'Five bars. The Dungeon can hear you thinking from here.', title: null },
  { key: 'full-diagnostics', name: 'Full Diagnostics', rarity: 'rare', glyph: 'magnifier', color: '#8b5cf6', category: 'Assignment completion', usual: 0,
    requirement: () => `Take part in 9 out of 10 lesson checks of the whole quarter, right or wrong. One miss is always fine. ${CHECKS}`,
    description: 'You took part in lesson checks all through the quarter.',
    announce: 'Diagnostics complete. Nothing is wrong with you. We kept checking anyway.', title: { name: 'Certified Diagnostician', description: 'Earned with Full Diagnostics.' } },
  { key: 'good-answer', name: 'Good Answer, Crawler', rarity: 'uncommon', glyph: 'bulb', color: '#ffd23f', category: 'Assignment completion', usual: 20,
    requirement: n => `Give ${s(n, 'correct answer')} in lesson checks this quarter.${n === GOALS.answers ? ' If your class gets fewer questions, half of them is enough.' : ''}`,
    description: 'You collected a solid stack of correct answers.',
    announce: 'Correct. Again. The Dungeon is starting to take this personally.', title: null },
  { key: 'well-informed', name: 'Suspiciously Well Informed', rarity: 'epic', glyph: 'book', color: '#ffb020', category: 'Assignment completion', usual: 0,
    requirement: () => `Get 3 out of 4 lesson check questions right over the whole quarter. ${CHECKS}`,
    description: 'You gave correct answers all quarter long.',
    announce: 'An investigation found the cause of your correct answers. You learned things.', title: { name: 'Keeper of Good Answers', description: 'Earned with Suspiciously Well Informed.' } },
  { key: 'steady-week', name: 'Steady Week', rarity: 'common', glyph: 'clock', color: '#5ee06b', category: 'Assignment completion', usual: 1,
    requirement: (_, g) => `Finish one steady week. ${steady(g)} Days you were absent or excused do not count against you.`,
    description: 'You kept up with your class work for a whole week.',
    announce: 'One full week without an incident report. Legal is framing it.', title: null },
  { key: 'steady-stride', name: 'Steady Stride', rarity: 'uncommon', glyph: 'sneaker', color: '#4fd18b', category: 'Assignment completion', usual: 3,
    requirement: (n, g) => `Finish ${s(n, 'steady week')} this quarter. They do not have to be in a row. ${steady(g)}`,
    description: 'You kept your pace over several weeks.',
    announce: 'You are moving at a sustainable speed. This is not covered in our training materials.', title: null },
  { key: 'steady-quarter', name: 'Steady Quarter', rarity: 'epic', glyph: 'medal', color: '#ff8a1f', category: 'Assignment completion', usual: 8,
    requirement: (n, g) => `Finish ${s(n, 'steady week')} this quarter. They do not have to be in a row. ${steady(g)}`,
    description: 'You kept up with your class work through most of the quarter.',
    announce: 'Reliability confirmed. Please do not tell the other machines.', title: { name: 'The Dependable One', description: 'Earned with Steady Quarter.' } },
  { key: 'fresh-finds', name: 'Fresh Finds', rarity: 'common', glyph: 'package', color: '#c99a62', category: 'Collection milestones', usual: 8,
    requirement: n => `Add ${s(n, 'new collectible')} to your collection this quarter. Opening boxes and crafting both count.`,
    description: 'Your collection grew this quarter.',
    announce: 'New items detected. Your backpack has filed for an extension.', title: null },
  { key: 'express-elevator', name: 'Express Elevator', rarity: 'uncommon', glyph: 'rocket', color: '#ff5fa2', category: 'Level progression', usual: 12,
    requirement: n => `Climb ${s(n, 'level')} this quarter.`,
    description: 'You climbed fast this quarter.',
    announce: 'Going up. Please keep all limbs, tails and tentacles inside the level.', title: null },
  { key: 'first-boss-down', name: 'First Boss Down', rarity: 'uncommon', glyph: 'sword', color: '#ef3e4a', category: 'Seasonal completion', usual: 1,
    requirement: () => 'Beat one world boss together with your class this quarter.',
    description: 'Your class beat a world boss.',
    announce: 'One boss down. Human Resources will be in touch with the boss.', title: null },
  { key: 'clean-sweep', name: 'Clean Sweep', rarity: 'rare', glyph: 'broom', color: '#b46bff', category: 'Seasonal completion', usual: 3,
    requirement: n => `Be here when your class beats ${n === 1 ? 'the world boss' : `all ${n} world bosses`} of this quarter. Only bosses since you joined count.`,
    description: 'Your class beat every world boss of the quarter.',
    announce: 'Every boss defeated. Management is hiring. Management is also hiding.', title: { name: 'Boss Cleanup Crew', description: 'Earned with Clean Sweep.' } },
]

/** The quarter's short name goes into its titles, so a title from one quarter never turns into a duplicate in the next. */
export const quarterLabel = (seasonName: string) => seasonName.split(':')[0].trim().slice(0, 24)
export function chapterRows(seasonId: string, seasonName: string) {
  return CHAPTER.map(c => ({ ...c, id: quarterlyId(seasonId, c.key), condition: c.requirement(c.usual),
    title: c.title ? { ...c.title, id: quarterlyId(seasonId, c.key).replace('ach-ch-', 'title-ch-'), name: `${c.title.name} · ${quarterLabel(seasonName)}` } : null }))
}
