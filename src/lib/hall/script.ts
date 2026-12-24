// H.A.L.L. Monitor's show runner: turns a stored announcement into a spoken, captioned "segment".
// Pure module (no browser APIs) so the queue, dedupe and dialogue rules are unit-tested in Node.
// Dialogue rules: original, school-appropriate and supportive. The joke is always Glimmerdyne's
// paperwork, departments and corporate nonsense; never a student.
import { MORE_GREETING_DAY, MORE_GREETING_TIME, MORE_GREETING_TIPS, MORE_HYPE_OPENERS, MORE_INTRO_LEADS, MORE_QUIPS, MORE_REVEAL_LEADS, RARE, RETURNING } from './lines.ts'

export type Mood = 'hype' | 'smug' | 'alarm' | 'warm' | 'hush' | 'deadpan'
export type Tier = 'toast' | 'stage' | 'spotlight'
export type SfxCue = 'blip' | 'chime' | 'level' | 'achievement' | 'drumroll' | 'legendary' | 'fanfare' | 'sting' | 'reveal'
export type HallItem = { id: string; kind: string; headline: string; body?: string | null; expression?: string | null; payload?: Record<string, unknown> | null }
/** One subtitle/utterance. `say` is the speech-friendly version of `text`. `reveal` marks the moment a hidden name appears. */
export type Line = { text: string; say: string; mood: Mood; pauseAfter?: number; reveal?: boolean }
export type Segment = {
  id: string; key: string; kind: string; priority: number; tier: Tier; sfx: SfxCue
  headline: string; body: string; expression: string; lines: Line[]
  celebrate: boolean; suspense: boolean; revealName?: string; rarity?: string; amount?: number
}

// ------------------------------------------------------------------ priorities
export const PRIORITY: Record<string, number> = {
  orientation: 100, level: 90, 'loot-legendary': 88, achievement: 85, 'race-chosen': 80, 'class-chosen': 80,
  'boss-introduction':75, boss: 75, keycard: 70, 'race-unlock': 65, 'class-unlock': 65, celebration: 60, floor: 55, objective: 55,
  'event-complete': 50, event: 50, season: 50, greeting: 45, 'loot-epic': 42, loot: 35, improvement: 35,
  companion: 30, craft: 25, collection: 25, xp: 20, equip: 15, 'bell-on-time': 105, 'bell-late': 105, 'bell-excused': 105, welcome: 40, idle: 5,
}
const SPOTLIGHT = new Set(['orientation', 'level', 'achievement', 'race-chosen', 'class-chosen', 'loot-legendary'])
const STAGE = new Set(['boss-introduction','boss', 'keycard', 'race-unlock', 'class-unlock', 'floor', 'objective', 'event', 'event-complete', 'season', 'celebration', 'greeting', 'welcome', 'loot-epic', 'bell-on-time', 'bell-late', 'bell-excused'])

// ------------------------------------------------------------------ helpers
export function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}
/** Deterministic pick: the same announcement always gets the same commentary, so replays match. */
export function choose<T>(list: readonly T[], seed: number, salt = 0) { return list[((seed ^ Math.imul(salt + 1, 2654435761)) >>> 0) % list.length] }

const ACRONYMS = new Set(['XP', 'CFU', 'AI', 'OK', 'ID', 'NEMS', 'HP', 'SQL', 'CSS', 'HTML', 'USB', 'FAQ'])
/** Headlines are stored in capitals; speech engines tend to spell those out. Sentence-case them for speaking. */
export function sentenceCase(s: string) {
  const out = s.split(/(\s+)/).map(w => {
    const bare = w.replace(/[^A-Za-z]/g, '')
    if (ACRONYMS.has(bare) || bare.length <= 1) return w
    return w === w.toUpperCase() ? w.toLowerCase() : w
  }).join('')
  return out.replace(/^(\W*)([a-z])/, (_, a: string, b: string) => a + b.toUpperCase()).replace(/([.!?:]\s+)([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase())
}
/** Make a line pleasant for browser text-to-speech. */
export function speechify(s: string) {
  return s
    .replace(/H\.A\.L\.L\./g, 'Hall')
    .replace(/\+(\d)/g, 'plus $1')
    .replace(/\bXP\b/g, 'X P')
    .replace(/\bCFU\b/g, 'C F U')
    .replace(/\b404\b/g, 'four oh four')
    .replace(/&/g, ' and ')
    .replace(/★/g, ' star')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}✕]/gu, '')
    .replace(/[“”]/g, '"').replace(/\s{2,}/g, ' ').trim()
}
function line(text: string, mood: Mood, extra: Partial<Line> = {}): Line {
  const clean = text.replace(/\s{2,}/g, ' ').trim()
  return { text: clean, say: speechify(clean), mood, ...extra }
}
/** "NEW ACHIEVEMENT: CODE WHISPERER" → "Code Whisperer" (used for dramatic reveals and introductions). */
export function nameFrom(headline: string) {
  const i = headline.indexOf(':')
  const raw = (i >= 0 ? headline.slice(i + 1) : headline).trim()
  return raw.toLowerCase().replace(/(^|[\s\-(])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase())
}
/** Split a long body into caption-sized sentences (and shorter utterances, which browsers handle better). */
export function sentences(body: string, max = 180) {
  const parts = body.match(/[^.!?]+[.!?]+["')]*|[^.!?]+$/g)?.map(s => s.trim()).filter(Boolean) ?? []
  const out: string[] = []
  for (const p of parts) {
    const last = out[out.length - 1]
    if (last && last.length + p.length + 1 <= 90) out[out.length - 1] = `${last} ${p}`
    else out.push(p.length > max ? p.slice(0, max - 1) + '…' : p)
  }
  return out
}

// ------------------------------------------------------------------ the writers' room
// Sprint 7 expanded banks (src/lib/hall/lines.ts) are merged into each table below.
export const HYPE_OPENERS = [
  'Stop the presses. Actually, keep the presses. We need them for this.',
  'Cue the lights. Cue the fog machine. Someone find the fog machine.',
  'Attention, dungeon. This is not a drill. Drills require a permit.',
  'Ladies, gentlemen, and slimes, eyes on the monitor, please.',
  'The Department of Big Moments has approved this big moment.',
  'Hold on to your jumpsuits.',
  ...MORE_HYPE_OPENERS,
]
const QUIPS: Record<string, string[]> = {
  level: [
    'Accounting has been notified. Accounting has fainted. Accounting is fine.',
    'The Department of Ceilings is raising the ceiling. Again. They are running out of ceiling.',
    'Glimmerdyne would like to congratulate you and also ask that you stop being this efficient. Kidding. Mostly.',
    'A new form has been filed: Form L-V-L, Request to Be Even More Awesome. Approved.',
    'An intern is reloading the confetti cannon. The intern is also cheering.',
  ],
  achievement: [
    'This accomplishment has been laminated by the Office of Lamination.',
    'Seventeen managers are now scheduling a meeting about how impressed they are.',
    'The trophy room has been told to make space. The trophy room is a closet. It is trying.',
    'Corporate legal reviewed this achievement and found it, quote, extremely legit.',
  ],
  'loot-legendary': [
    'Code gold. Code gold. Security, please escort this item to its very own velvet rope.',
    'Our loot department did not think this one was actually in the boxes. Someone check the boxes.',
    'The insurance office has been informed. The insurance office has requested a lie-down.',
    'Legendary item detected. Every cosmetic in the dungeon just stood up a little straighter.',
  ],
  'loot-epic': ['That is an epic pull. Corporate Loot Distribution is pretending this was the plan.', 'Epic rarity confirmed. The shiny-ness meter is reading "very."'],
  loot: ['Inventory updated. Please equip responsibly.', 'The box has been recycled into a slightly smaller box.', 'Another fine product of Corporate Loot Distribution.'],
  'race-chosen': ['Your paperwork has been stamped forty-seven times. That is the good number.', 'The Bureau of Fictional Species welcomes you. Please collect your imaginary badge.'],
  'class-chosen': ['Human Resources has printed your new name tag. Spelling is probably correct.', 'Your job title is now longer than most of our job titles. Excellent.'],
  boss: ['The class wins by knowledge. The boss has been offered a desk job.', 'Teamwork confirmed. The boss is filing a complaint with nobody.'],
  keycard: ['Security has been instructed to nod respectfully when you pass.', 'New access granted. The doors are not real, but the respect is.'],
  'race-unlock': ['Head to your character screen when you are ready. No rush. The paperwork waits.'],
  'class-unlock': ['The Employment Office is open. Bring a pencil. We lost ours.'],
  objective: ['That one is real progress. The System is not joking about this one.', 'Your teacher signed off on it. That is the best signature there is.'],
  floor: ['Please mind the gap between floors. The gap is also educational.', 'Elevator status: still not invented.'],
  xp: ['Number go up.', 'The accounting department has updated its spreadsheet. Again.', 'Deposited. No paperwork required. Okay, a little paperwork.'],
  default: ['H.A.L.L. Monitor out. Please do not unplug me.', 'This message was approved by the Department of Redundancy. Twice.', 'Keep crawling.',
    'Apologies for the static. A pigeon is sitting on the antenna. The pigeon has been asked to leave.',
    'My speech module just rebooted. Everything I said before this was brilliant. Please assume so.'],
}
for (const [k, v] of Object.entries(MORE_QUIPS)) QUIPS[k] = [...(QUIPS[k] ?? []), ...v.filter(x => !(QUIPS[k] ?? []).includes(x))]
const REVEAL_LEADS = [
  'The Department of Accomplishments has verified a brand new achievement. It is called',
  'After a thorough review by three committees and one very serious goose, the achievement is',
  'Please open the golden envelope. The envelope is paper. The achievement is',
  ...MORE_REVEAL_LEADS,
]
const INTRO_LEADS = [
  'Presenting, for the first time anywhere in this dungeon, our newest',
  'Please welcome to the stage, freshly processed by Human Resources, the one, the only',
  'Clear the hallway. Here comes the dungeon\'s newest',
  ...MORE_INTRO_LEADS,
]
const GREETING_TIME: Record<'morning' | 'midday' | 'afternoon' | 'evening', string[]> = {
  morning: ['Good morning, {name}. The coffee machine is still booting. You are already here. Impressive.', 'Rise and crawl, {name}. The dungeon\'s morning announcements are now in session.'],
  midday: ['Welcome back, {name}. The dungeon kept your seat warm. Metaphorically. It has no seats.', 'Hello again, {name}. The System noticed you. The System notices everything. Respectfully.'],
  afternoon: ['Good afternoon, {name}. Corporate has declared this the most productive afternoon on record. They say that every afternoon.', 'Afternoon check-in, {name}. All floors report: still floors.'],
  evening: ['Good evening, {name}. Working late? The Department of Overtime is proud and slightly confused.', 'Evening shift, {name}. The dungeon lights are on. Someone forgot to turn them off. Glimmerdyne blames the lights.'],
}
for (const k of Object.keys(GREETING_TIME) as (keyof typeof GREETING_TIME)[]) GREETING_TIME[k].push(...MORE_GREETING_TIME[k])
const GREETING_DAY = [
  'Today is officially a Sunday. The dungeon is mostly napping.',
  'It is Monday. The Department of Mondays has filed its weekly apology.',
  'It is Tuesday, the most Tuesday day of the week.',
  'It is Wednesday. Halfway there. The dungeon is cheering quietly.',
  'It is Thursday. Friday has been sighted on the horizon.',
  'It is Friday. Corporate has approved one extra unit of enthusiasm.',
  'It is Saturday. You are crawling on a Saturday? Legendary dedication.',
]
const GREETING_TIPS = [
  'Remember: asking for help is a legendary move.',
  'Today\'s forecast: seventy-two degrees with a chance of learning.',
  'Hydration check. The water fountain is real and judgment free.',
  'Your companion says hi. It cannot talk. It said it anyway.',
  'Reminder: grades live in the gradebook. Hats live here.',
  ...MORE_GREETING_TIPS,
]
/** All lines for one weekday: the original line first, then the Sprint 7 additions. */
const dayLines = (day: number) => [GREETING_DAY[day], ...(MORE_GREETING_DAY[day] ?? [])]

// ------------------------------------------------------------------ segment builder
function rarityOf(item: HallItem) { return String(item.payload?.rarity ?? '').toLowerCase() }
function variant(item: HallItem) {
  if (item.kind !== 'loot') return item.kind
  const r = String(item.payload?.rarity ?? '').toLowerCase()
  return r === 'legendary' || r === 'mythic' ? 'loot-legendary' : r === 'epic' ? 'loot-epic' : 'loot'
}
const SFX: Record<string, SfxCue> = {
  level: 'level', achievement: 'drumroll', 'loot-legendary': 'legendary', 'loot-epic': 'reveal', 'race-chosen': 'fanfare', 'class-chosen': 'fanfare',
  orientation: 'fanfare', greeting: 'chime', welcome: 'chime', boss: 'fanfare', keycard: 'achievement', floor: 'sting', event: 'sting',
  'bell-on-time': 'achievement', 'bell-late': 'chime', 'bell-excused': 'chime',
}

/** Dedupe key: the same game moment must never play twice, even if it arrives by two routes. */
export function keyFor(item: HallItem) {
  const p = item.payload ?? {}
  const ref = p.achievementId ?? p.level ?? p.raceId ?? p.classId ?? p.bossId ?? p.key ?? p.floor
  return ref !== undefined && ['achievement', 'level', 'race-chosen', 'class-chosen', 'boss', 'keycard', 'floor'].includes(item.kind)
    ? `${item.kind}:${String(ref)}` : `id:${item.id}`
}

export function buildSegment(item: HallItem): Segment {
  const kind = variant(item)
  const seed = hash(item.id + item.kind)
  const headline = item.headline.trim()
  const body = (item.body ?? '').trim()
  const tier: Tier = SPOTLIGHT.has(kind) ? 'spotlight' : STAGE.has(kind) ? 'stage' : 'toast'
  const lines: Line[] = []
  const bodyLines = (mood: Mood) => sentences(body).forEach(s => lines.push(line(s, mood)))
  const quipKey = kind === 'loot' && (rarityOf(item) === 'rare' || rarityOf(item) === 'uncommon') ? `loot-${rarityOf(item)}` : kind
  // About one announcement in twenty-five closes with a rare line instead (same choice on every replay).
  const quip = (mood: Mood = 'deadpan') => lines.push(line(seed % 25 === 11 ? choose(RARE, seed, 9) : choose(QUIPS[quipKey] ?? QUIPS.default, seed, 7), mood))
  let suspense = false, revealName: string | undefined
  const rarity = item.payload?.rarity ? String(item.payload.rarity) : undefined

  switch (kind) {
    case 'achievement': {
      suspense = true; revealName = nameFrom(headline)
      lines.push(line('Drumroll, please.', 'hush', { pauseAfter: 700 }))
      lines.push(line(`${choose(REVEAL_LEADS, seed, 1)}…`, 'hush', { pauseAfter: 500 }))
      lines.push(line(`${revealName}!`, 'hype', { reveal: true }))
      bodyLines('warm'); quip()
      break
    }
    case 'level':
      lines.push(line(choose(HYPE_OPENERS, seed, 2), 'hype'))
      lines.push(line(sentenceCase(headline) + '!', 'hype'))
      bodyLines('smug'); quip()
      break
    case 'loot-legendary':
      lines.push(line(rarity === 'mythic' ? 'Wait. Wait wait wait. Is that… mythic?' : 'Hold everything. Is that… legendary?', 'alarm', { pauseAfter: 400 }))
      lines.push(line(sentenceCase(headline) + '!', 'hype', { reveal: true }))
      bodyLines('smug'); quip('alarm')
      revealName = nameFrom(headline)
      break
    case 'race-chosen':
    case 'class-chosen': {
      revealName = nameFrom(headline)
      lines.push(line(`${choose(INTRO_LEADS, seed, 3)}…`, 'hush', { pauseAfter: 400 }))
      lines.push(line(`${revealName}!`, 'hype', { reveal: true }))
      bodyLines('warm'); quip()
      break
    }
    case 'xp':
      lines.push(line(sentenceCase(headline) + '.', 'warm'))
      bodyLines('deadpan')
      if (seed % 3 === 0) quip()
      break
    case 'bell-on-time':
    case 'bell-late':
    case 'bell-excused':
      lines.push(line(sentenceCase(headline), kind === 'bell-on-time' ? 'hype' : 'warm'))
      bodyLines('warm')
      break
    default:
      lines.push(line(sentenceCase(headline) + (/[.!?]$/.test(headline) ? '' : '.'), tier === 'toast' ? 'warm' : 'hype'))
      bodyLines(tier === 'toast' ? 'deadpan' : 'warm')
      if (tier !== 'toast' || seed % 2 === 0) quip()
  }
  return {
    id: item.id, key: keyFor(item), kind, priority: PRIORITY[kind] ?? 30, tier, sfx: SFX[kind] ?? (tier === 'toast' ? 'blip' : 'achievement'),
    headline, body, expression: item.expression || (tier === 'spotlight' ? 'excited' : 'smug'), lines: lines.filter(l => l.text),
    celebrate: Boolean(item.payload?.celebrate) || tier === 'spotlight', suspense, revealName, rarity,
    amount: kind === 'xp' && Number.isFinite(Number(item.payload?.delta)) ? Number(item.payload?.delta) : undefined,
  }
}

// ------------------------------------------------------------------ greetings & orientation (client-generated)
export function timeOfDay(d: Date): keyof typeof GREETING_TIME {
  const h = d.getHours()
  return h < 11 ? 'morning' : h < 13 ? 'midday' : h < 17 ? 'afternoon' : 'evening'
}
/**
 * The daily check-in. `daysAway` (counted on this device only) switches the opening to a welcome-back line
 * after three or more days away, and to a longer one after a week.
 */
export function greeting(name: string, d: Date, opts: { daysAway?: number } = {}): Segment {
  const day = d.toISOString().slice(0, 10)
  const seed = hash(day + name)
  const away = opts.daysAway ?? 0
  const opener = away >= 7 ? choose(RETURNING.long, seed, 4) : away >= 3 ? choose(RETURNING.short, seed, 4) : choose(GREETING_TIME[timeOfDay(d)], seed, 1)
  const first = opener.replace('{name}', name)
  const lines = [line(first, away >= 3 ? 'hype' : 'warm'), line(choose(dayLines(d.getDay()), seed, 3), 'deadpan'), line(choose(GREETING_TIPS, seed, 2), 'warm')]
  return { id: `greeting-${day}`, key: `greeting:${day}:${name}`, kind: 'greeting', priority: PRIORITY.greeting, tier: 'stage', sfx: 'chime',
    headline: 'DAILY CHECK-IN', body: lines.map(l => l.text).join(' '), expression: 'smug', lines, celebrate: false, suspense: false }
}
export const ORIENTATION = [
  'Welcome, {name}, to Dungeon 404: The Classroom Crawl. I am H.A.L.L. Monitor, your announcer.',
  'I was installed to supervise one hallway. Then a clerical error in the Department of Redundancy promoted me to run the entire dungeon. I have been very excited ever since.',
  'Here is how it works. Your real work happens in class. When your teacher awards experience points, I announce it. Loudly.',
  'Experience points raise your level. Levels unlock loot boxes, a race, and a class. Everything you win is cosmetic. Your grades stay safely in the gradebook.',
  'Your System Feed keeps every announcement, and you can replay any of them. My voice, sounds, volume, and subtitles live behind the H.A.L.L. button.',
  'That concludes orientation. Glimmerdyne thanks you for reading the handbook. Nobody reads the handbook. You are already a legend.',
]
export function orientation(name: string): Segment {
  const lines = ORIENTATION.map((t, i) => line(t.replace('{name}', name), i === 0 || i === 5 ? 'hype' : 'warm'))
  return { id: 'orientation', key: `orientation:${name}`, kind: 'orientation', priority: PRIORITY.orientation, tier: 'spotlight', sfx: 'fanfare',
    headline: 'CRAWLER ORIENTATION', body: lines.map(l => l.text).join(' '), expression: 'excited', lines, celebrate: false, suspense: false }
}

// ------------------------------------------------------------------ queue rules
/** Small cosmetic moments. Doing the same thing again replaces the waiting announcement instead of adding another. */
const COSMETIC = new Set(['equip', 'companion', 'craft', 'collection', 'loot'])
/** Moments a student must not lose by skipping everything: Bell Work receipts, and orientation (played once). */
export const mustHear = (s: Pick<Segment, 'kind'>) => s.kind.startsWith('bell-') || s.kind === 'orientation'
/** Of several waiting cosmetic announcements of one kind, only the newest is played. All stay in the System Feed. */
function oncePer(list: Segment[]) {
  const last = new Map<string, Segment>()
  for (const s of list) if (COSMETIC.has(s.kind)) last.set(s.kind, s)
  return list.filter(s => !COSMETIC.has(s.kind) || last.get(s.kind) === s)
}
export const QUEUE_LIMIT = 6
/**
 * Insert new segments into the waiting queue. Rules:
 *  - a segment whose key has already played (or is waiting) is dropped (no repeats, no double-routes);
 *  - several XP deposits collapse into one "XP received" segment so the queue never becomes a roll call;
 *  - order is priority first, then arrival;
 *  - the queue is capped; the lowest-priority, oldest small items are dropped first (they stay in the System Feed).
 */
export function enqueue(queue: Segment[], incoming: Segment[], played: ReadonlySet<string>): Segment[] {
  const seen = new Set([...played, ...queue.map(s => s.key)])
  let next = [...queue]
  for (const s of incoming) {
    if (seen.has(s.key)) continue
    seen.add(s.key); next.push(s)
  }
  const xp = next.filter(s => s.kind === 'xp')
  if (xp.length > 1) {
    const total = xp.reduce((n, s) => n + (s.amount ?? (Number(/[+]?(\d+)/.exec(s.headline)?.[1]) || 0)), 0)
    const merged: Segment = {
      ...xp[0], amount: total, id: xp.map(s => s.id).join('+'), key: xp.map(s => s.key).join('+'), headline: total ? `+${total} XP RECEIVED` : 'XP RECEIVED',
      body: `${xp.length} separate deposits.`,
      lines: [line(total ? `Plus ${total} X P received, in ${xp.length} separate deposits.` : `${xp.length} X P deposits received.`, 'warm'), line('The accounting department needs a moment. And a snack.', 'deadpan')],
    }
    next = [...next.filter(s => s.kind !== 'xp'), merged]
  }
  next = oncePer(next)
  next = next.map((s, i) => ({ s, i })).sort((a, b) => b.s.priority - a.s.priority || a.i - b.i).map(x => x.s)
  while (next.length > QUEUE_LIMIT) {
    let drop = next.length - 1
    for (let i = next.length - 1; i >= 0; i--) if (next[i].priority < next[drop].priority) drop = i
    next.splice(drop, 1)
  }
  return next
}

/** Rough speaking time, used as a watchdog when a browser forgets to say it finished. */
export function estimateMs(text: string, rate = 1) { return Math.round((700 + text.length * 68) / rate) }
/** Voice settings per mood, layered on the user's volume. Pitch and rate are kept moderate so cheap voices stay intelligible. */
export const MOOD_VOICE: Record<Mood, { rate: number; pitch: number }> = {
  hype: { rate: 1.08, pitch: 1.15 }, smug: { rate: 0.98, pitch: 0.85 }, alarm: { rate: 1.15, pitch: 1.25 },
  warm: { rate: 1.0, pitch: 1.0 }, hush: { rate: 0.88, pitch: 0.8 }, deadpan: { rate: 0.95, pitch: 0.75 },
}
