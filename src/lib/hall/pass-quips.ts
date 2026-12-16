// A shared, deterministic calendar-day rotation. No database or random refreshes.
// The school-local date is supplied by the projector's existing schoolDate helper.
import type { HallMood } from './look.ts'

export type HallPassQuip = { mood: HallMood; text: string }
export const HALL_PASS_QUIPS: readonly HallPassQuip[] = [
  {
    "mood": "amused",
    "text": "Side quests require a hall pass."
  },
  {
    "mood": "dramatic",
    "text": "Hallway exploration requires teacher clearance."
  },
  {
    "mood": "suspicious",
    "text": "The restroom is not a fast-travel destination."
  },
  {
    "mood": "excited",
    "text": "New quest: obtain a hall pass."
  },
  {
    "mood": "neutral",
    "text": "Request permission before entering the next zone."
  },
  {
    "mood": "amused",
    "text": "The hallway is not a bonus level."
  },
  {
    "mood": "malfunctioning",
    "text": "Error 404: Hall pass not found. Ask your teacher."
  },
  {
    "mood": "dramatic",
    "text": "Even legendary crawlers need a hall pass."
  },
  {
    "mood": "amused",
    "text": "Bathroom DLC requires teacher approval."
  },
  {
    "mood": "suspicious",
    "text": "Planning a hallway adventure? Check with your teacher."
  },
  {
    "mood": "neutral",
    "text": "A hall pass is your ticket to the next map."
  },
  {
    "mood": "excited",
    "text": "Quest objective: ask for a pass."
  },
  {
    "mood": "amused",
    "text": "Open-world mode is not enabled during class."
  },
  {
    "mood": "dramatic",
    "text": "Attention, crawlers: permission comes before exploration."
  },
  {
    "mood": "shocked",
    "text": "A side quest? Already? Ask for a hall pass."
  },
  {
    "mood": "neutral",
    "text": "All hallway quests begin with teacher approval."
  },
  {
    "mood": "amused",
    "text": "Hallway tourism is not today's learning objective."
  },
  {
    "mood": "suspicious",
    "text": "The exit is not a secret shortcut."
  },
  {
    "mood": "excited",
    "text": "Achievement available: responsible hallway travel."
  },
  {
    "mood": "malfunctioning",
    "text": "Access protocol loading… Please ask your teacher."
  },
  {
    "mood": "dramatic",
    "text": "The Department of Doors requests a hall pass."
  },
  {
    "mood": "amused",
    "text": "Teleportation is unavailable. Hall passes still work."
  },
  {
    "mood": "neutral",
    "text": "Need to step out? Ask your teacher first."
  },
  {
    "mood": "suspicious",
    "text": "No, the hallway is not a hidden dungeon floor."
  },
  {
    "mood": "amused",
    "text": "Your character sheet does not include a permanent hall pass."
  },
  {
    "mood": "excited",
    "text": "Side quest unlocked? Get your teacher's approval."
  },
  {
    "mood": "dramatic",
    "text": "By order of H.A.L.L., consult your teacher."
  },
  {
    "mood": "malfunctioning",
    "text": "Hallway access token missing. Request permission."
  },
  {
    "mood": "amused",
    "text": "The water fountain is not a loot chest."
  },
  {
    "mood": "neutral",
    "text": "Before you travel, check in with your teacher."
  },
  {
    "mood": "suspicious",
    "text": "A mysterious door? Still requires permission."
  },
  {
    "mood": "excited",
    "text": "Responsible exploration is an excellent skill."
  },
  {
    "mood": "amused",
    "text": "Even speedrunners have to ask for a pass."
  },
  {
    "mood": "dramatic",
    "text": "Attention: the next zone requires a hall pass."
  },
  {
    "mood": "shocked",
    "text": "Leaving the starting area? Check with your teacher."
  },
  {
    "mood": "amused",
    "text": "A hall pass beats a teleportation spell every time."
  },
  {
    "mood": "neutral",
    "text": "Check your quest log: ask before leaving."
  },
  {
    "mood": "malfunctioning",
    "text": "Fast travel disabled. Teacher permission enabled."
  },
  {
    "mood": "suspicious",
    "text": "The hallway map is not an invitation to explore."
  },
  {
    "mood": "amused",
    "text": "Permission first. Dramatic soundtrack optional."
  },
  {
    "mood": "dramatic",
    "text": "The Office of Side Quests awaits teacher approval."
  },
  {
    "mood": "excited",
    "text": "Hallway mission? Ask, then proceed when approved."
  },
  {
    "mood": "neutral",
    "text": "Good crawlers communicate before changing zones."
  },
  {
    "mood": "amused",
    "text": "This dungeon has doors, not unrestricted portals."
  },
  {
    "mood": "suspicious",
    "text": "A shortcut to the next level? Ask your teacher."
  },
  {
    "mood": "malfunctioning",
    "text": "Permission check required. H.A.L.L. cannot issue passes."
  },
  {
    "mood": "amused",
    "text": "Hallway quests are not automatically added to your inventory."
  },
  {
    "mood": "dramatic",
    "text": "Present your hall pass, noble adventurer."
  },
  {
    "mood": "excited",
    "text": "A well-planned side quest starts with permission."
  },
  {
    "mood": "amused",
    "text": "Ask first. Save the epic adventure music for later."
  }
]

const DAY_MS = 86400000
const START = Date.parse('2026-12-16T00:00:00Z')
export function hallPassOf(date: string): HallPassQuip {
  const day = Date.parse(date + 'T00:00:00Z')
  if (!Number.isFinite(day)) return HALL_PASS_QUIPS[0]
  const offset = Math.floor((day - START) / DAY_MS)
  const n = HALL_PASS_QUIPS.length
  return HALL_PASS_QUIPS[((offset % n) + n) % n]
}
