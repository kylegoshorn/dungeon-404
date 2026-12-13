// Template-based content generator: works with no paid AI at all. It mixes curated word banks with
// existing art keys, so every result is school-appropriate and renders with the shared art kit.
// Results are always saved as drafts that a teacher must review and publish.
import { randomInt } from 'node:crypto'
import { ART_KEYS, ACH_CATEGORIES, type StudioInput, type StudioKind } from './schema.ts'
import { RARITIES } from '../art/kit.ts'

const pick = <T,>(a: readonly T[]): T => a[randomInt(a.length)]
const COLORS = ['#ef3e4a', '#ff8a1f', '#ffd23f', '#5ee06b', '#22c7b8', '#3fa7ff', '#8b5cf6', '#b46bff', '#ff4f8b', '#b8c1d4']
const ADJ = ['Mildly Haunted', 'Corporate-Approved', 'Slightly Sticky', 'Overclocked', 'Laminated', 'Suspiciously Shiny', 'Recalled', 'Deluxe', 'Budget', 'Experimental', 'Ceremonial', 'Unpatched', 'Self-Assembling', 'Very Polite', 'Extremely Loud', 'Pre-Owned', 'Limited Edition', 'Waterproof (Allegedly)', 'Emergency', 'Decorative']
const NOUN: Record<string, [string, string][]> = {
  headwear: [['Hard Hat', 'helmet'], ['Thinking Cap', 'cap'], ['Party Crown', 'crown'], ['Beanie', 'beanie'], ['Top Hat', 'tophat'], ['Safety Goggles', 'goggles'], ['Propeller Cap', 'propeller'], ['Wizard Hat', 'wizardhat']],
  accessory: [['Lanyard Badge', 'badge'], ['Bow Tie', 'bowtie'], ['Scarf', 'scarf'], ['Cape', 'cape'], ['Wristwatch', 'watch'], ['Backpack', 'backpack'], ['Medal', 'medal'], ['Necklace', 'necklace']],
  tool: [['Keyboard', 'keyboard'], ['Stapler of Destiny', 'stamp'], ['Pencil', 'pencil'], ['USB Stick', 'usb'], ['Spatula', 'spatula'], ['Magnifier', 'magnifier'], ['Calculator', 'calculator'], ['Broom', 'broom'], ['Clipboard', 'clipboard']],
  artifact: [['Floppy Disk', 'floppy'], ['Rubber Duck', 'duck'], ['Mystery Orb', 'orb'], ['Snack Pack', 'snack'], ['Energy Battery', 'battery'], ['Golden Semicolon', 'semicolon'], ['Desk Plant', 'plant'], ['Lucky Dice', 'dice'], ['Toaster', 'toaster']],
}
const EFFECTS = ['+3 confidence during group work (fictional)', 'Makes typing sounds 12% more dramatic', 'Grants immunity to boring loading screens (not really)', 'Increases snack morale by an unknown amount', 'Glows faintly when you read the directions', 'Does absolutely nothing, but with style', 'Reminds you to save your work', 'Slightly improves posture, according to marketing']
const DESC = ['Issued by the {dept}. Nobody remembers requesting it.', 'Found in a vending machine on Floor {n}. The receipt says "no refunds".', 'A {theme}-themed collectible approved by the {dept} after a 40-minute meeting.', 'Marketing called this "revolutionary". Engineering called it "fine".', 'Returned to the dungeon three times. It keeps coming back.']
const DEPTS = ['Department of Redundancy Department', 'Loot Distribution Office', 'Ministry of Mild Inconvenience', 'Corporate Snack Logistics', 'Office of Unnecessary Paperwork', 'Customer Experience Basement']
const RACE_A = ['Turbo', 'Pocket', 'Moss', 'Neon', 'Velvet', 'Static', 'Crunchy', 'Cloud', 'Pixel', 'Marshmallow', 'Chrome', 'Gummy']
const RACE_B = ['Goblin', 'Golem', 'Sprite', 'Gremlin', 'Owlkin', 'Yeti', 'Frogfolk', 'Bot', 'Wisp', 'Mothling', 'Squid', 'Toaster']
const CLASS_A = ['Spreadsheet', 'Hall Pass', 'Recess', 'Glue Stick', 'Firewall', 'Cafeteria', 'Bluetooth', 'Locker', 'Thumb Drive', 'Whiteboard', 'Fire Drill', 'Homework']
const CLASS_B = ['Ranger', 'Paladin', 'Bard', 'Monk', 'Alchemist', 'Druid', 'Knight', 'Sorcerer', 'Rogue (Polite)', 'Tactician', 'Summoner', 'Engineer']
const TITLE_A = ['Supreme', 'Assistant to the', 'Honorary', 'Probationary', 'Certified', 'Galactic', 'Part-Time', 'Regional']
const TITLE_B = ['Bug Whisperer', 'Keeper of the Stapler', 'Loading Screen Survivor', 'Snack Diplomat', 'Captain of Comments', 'Semicolon Collector', 'Wi-Fi Negotiator', 'Margin Enthusiast']
const COMP = ['Byte', 'Pickles', 'Sir Reginald', 'Noodle', 'Doodle', 'Captain Crumbs', 'Mochi', 'Gizmo', 'Pebble', 'Turbo', 'Biscuit', 'Waffles']
const COMP_B = ['the Helpful', 'the Unbothered', 'of Accounts Payable', 'the Tiny', 'Esq.', 'the Third', 'the Supervisor']
const QUIPS = ['Did you save your work? I am asking for a friend.', 'I believe in you. The System is still deciding.', 'Have you tried reading the directions? Bold move.', 'Snack break in T-minus never.', 'You are doing great. I checked.', 'I filed a report about how awesome that was.']
const ACH_A = ['Ctrl+S Champion', 'First Try (Mostly)', 'Debug Detective', 'Quiet Genius', 'Team Player Protocol', 'Margin Master', 'Keyboard Ninja', 'Persistence Module', 'Question Quality Inspector', 'Clean Desk Initiative']
const EV_A = ['The Great Password Panic', 'Operation Quiet Keyboard', 'Snack Shortage Simulation', 'The Firewall Fiasco', 'Project Progress Rally', 'The Bell Work Blitz', 'Typing Tournament of Mild Importance']
const BOSS_A = ['The Infinite Scroll', 'The Unsaved Document', 'The Syntax Sphinx', 'The Missing Bracket', 'The Pop-Up Hydra', 'The 404 Wraith']
const AD = ['Tired of thinking? Try GlimmerThink™, now with 30% fewer thoughts.', 'Glimmerdyne Insurance: because the dungeon is legally a hallway.', 'New! Bottled Recess. Shake well. Do not drink.', 'Glimmerdyne Cloud: it is just someone else\'s locker.', 'Upgrade to Premium Air today. Breathing has never been this exclusive.']

const fill = (s: string, theme: string) => s.replace('{dept}', pick(DEPTS)).replace('{n}', String(randomInt(1, 10))).replace('{theme}', theme || 'dungeon')

export function cleanTheme(theme: string) {
  return theme.replace(/[^A-Za-z0-9 '\-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40)
}

export function generate(kind: StudioKind, themeRaw = ''): StudioInput {
  const theme = cleanTheme(themeRaw)
  const T = theme ? `${theme.replace(/\b\w/g, c => c.toUpperCase())} ` : ''
  const rarity = pick(['common', 'common', 'uncommon', 'uncommon', 'rare', 'epic', 'legendary', ...(randomInt(10) === 0 ? ['mythic'] : [])]) as (typeof RARITIES)[number]
  switch (kind) {
    case 'item': {
      const slot = pick(['headwear', 'accessory', 'tool', 'artifact'] as const)
      const [noun, glyph] = pick(NOUN[slot])
      return { kind, name: `${pick(ADJ)} ${T}${noun}`, rarity, slot, description: fill(pick(DESC), theme), data: { glyph, color: pick(COLORS), effect: pick(EFFECTS), lootable: true } }
    }
    case 'race': return { kind, name: `${T}${pick(RACE_A)} ${pick(RACE_B)}`, rarity, description: `A ${rarity} crawler species. ${fill(pick(DESC), theme)}`, data: { art: pick(ART_KEYS.portrait), lore: `First catalogued by the ${pick(DEPTS)}.`, ability: `${pick(['Snack', 'Signal', 'Patience', 'Focus', 'Bounce'])} ${pick(['Boost', 'Protocol', 'Mode', 'Field'])}`, abilityText: 'A purely cosmetic ability with no effect on grades or XP.', unlock: rarity === 'common' || rarity === 'uncommon' ? { type: 'starter' } : { type: 'level', level: randomInt(6, 16) }, colorable: true } }
    case 'class': return { kind, name: `${T}${pick(CLASS_A)} ${pick(CLASS_B)}`, rarity, description: pick(['Wields office supplies with honor.', 'Solves problems loudly, then quietly.', 'Takes notes nobody asked for. Somehow always right.']), data: { glyph: pick(ART_KEYS.glyph), color: pick(COLORS), ability: `${pick(['Tactical', 'Strategic', 'Unnecessary'])} ${pick(['Organization', 'Brainstorm', 'Persistence'])}`, abilityText: 'A purely cosmetic ability with no effect on grades or XP.', title: `${pick(TITLE_A)} ${pick(TITLE_B)}`, intro: `NEW CLASS DETECTED. The ${pick(DEPTS)} has been notified.`, unlockLevel: null } }
    case 'title': return { kind, name: `${pick(TITLE_A)} ${T}${pick(TITLE_B)}`.trim(), rarity, description: fill(pick(DESC), theme), data: { lootable: true } }
    case 'companion': return { kind, name: `${pick(COMP)} ${pick(COMP_B)}`, rarity, description: `A ${theme ? theme + '-loving ' : ''}companion who requires no feeding, cleaning or maintenance.`, data: { art: pick(ART_KEYS.companion), quips: [pick(QUIPS), pick(QUIPS)].filter((v, i, a) => a.indexOf(v) === i), lootable: true } }
    case 'frame': return { kind, name: `${T}${pick(['Neon', 'Hazard', 'Golden', 'Pixel', 'Circuit'])} Frame`, rarity, description: fill(pick(DESC), theme), data: { art: pick(ART_KEYS.frame), lootable: true } }
    case 'background': return { kind, name: `${T}${pick(['Server Room', 'Break Room', 'Supply Closet', 'Rooftop', 'Vending Alcove'])}`, rarity, description: fill(pick(DESC), theme), data: { art: pick(ART_KEYS.background), lootable: true } }
    case 'achievement': return { kind, name: `${T}${pick(ACH_A)}`.trim(), rarity, description: 'Recognizes a positive classroom habit.', data: { glyph: pick(ART_KEYS.glyph), color: pick(COLORS), category: pick(ACH_CATEGORIES), condition: 'Teacher confirms the behavior was demonstrated.', announce: 'The System has updated its predictions. Again.', trigger: { type: 'teacher' } } }
    case 'event': return { kind, name: `${T}${pick(EV_A)}`.trim(), description: `ATTENTION CRAWLERS. ${fill(pick(DESC), theme)}`, data: { glyph: pick(['megaphone', 'bolt', 'flag', 'clock', 'trophy']), color: pick(COLORS), objective: pick(['Complete bell work within three minutes.', 'Finish today\'s typing practice.', 'Attempt problems independently before asking for help.', 'Reach a project checkpoint.']), mode: pick(['individual', 'collective']), goal: pick([10, 20, 25, 50]) } }
    case 'boss': return { kind, name: `${T}${pick(BOSS_A)}`.trim(), description: 'A floor guardian defeated through a teacher-confirmed project milestone.', data: { art: pick(ART_KEYS.boss), concept: pick(['Unsaved work', 'Syntax errors', 'Distractions', 'Procrastination']), intro: 'A new guardian blocks the stairwell. It looks unimpressed.', defeat: 'The guardian has been defeated. Management is drafting a strongly worded memo.' } }
    case 'ad': return { kind, name: `${pick(['Glimmer', 'Dyne', 'Corp'])}${pick(['Snacks', 'Cloud', 'Air', 'Think'])}™`, description: pick(AD), data: {} }
  }
}
