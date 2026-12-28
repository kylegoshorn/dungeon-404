// Every word a student or teacher reads about the automatic achievements. Numbers always come from the rules (rules.ts), so a
// requirement, its progress bar and the award cannot disagree. Grade 6 reads about weekly typing, never about Bell Work.
import { GOALS, INACTIVE, PERMANENT, QUARTERLY, quarterlyId, type Grade, type QuarterlyKey } from './rules.ts'

/** What a badge says about a student. Taking part and showing knowledge are never mixed up. */
export type Kind = 'taking part' | 'showing what you know' | 'recognized by your teacher' | 'collecting' | 'with your class'
export const KIND_LABEL: Record<Kind, string> = {
  'taking part': 'Taking part', 'showing what you know': 'Showing what you know', 'recognized by your teacher': 'Recognized by your teacher', collecting: 'Collecting and leveling', 'with your class': 'With your class',
}
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic'
export type Badge = {
  /** what the switch is called in the settings: the content id, or the key of a quarterly badge */ key: string
  name: string; rarity: Rarity; glyph: string; color: string; kind: Kind
  /** what an open badge says; `n` is this student's own goal */ requirement: (g: Grade, n: number) => string
  /** what an earned badge says */ done: (g: Grade) => string
  /** what the System says */ announce: (g: Grade) => string
  /** one plain sentence for the teacher: what it is counted from */ source: string
}
const six = (g: Grade) => g === '6th'
const s = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const AWAY = 'Days you were absent or excused do not count.'
const always = (t: string) => () => t

const p = (key: string, name: string, rarity: Rarity, glyph: string, color: string, kind: Kind, source: string, requirement: Badge['requirement'], done: string | Badge['done'], announce: string | Badge['announce']): Badge =>
  ({ key, name, rarity, glyph, color, kind, source, requirement, done: typeof done === 'string' ? always(done) : done, announce: typeof announce === 'string' ? always(announce) : announce })
const OPENINGS = 'Bell Work answers in grades 7 and 8, confirmed weekly typing in grade 6'

/** The thirteen permanent badges. Names, rarity and colors stay as they always were. */
export const PERMANENT_BADGES: Badge[] = [
  p('ach-tutorial-wasnt-optional', 'The Tutorial Wasn\'t Optional', 'common', 'book', '#3fa7ff', 'taking part', 'The welcome tour, finished to the end', () => 'Finish the welcome tour.', 'You finished the welcome tour.',
    'Our analytics show 0% of crawlers usually do this. You have broken our analytics.'),
  p('ach-great-question', 'Great Question, Crawler', 'common', 'megaphone', '#3fa7ff', 'recognized by your teacher', 'Your Quick XP “Great question”', () => 'Ask a question your teacher recognizes with XP.', 'You asked a question that helped the class.',
    'Questions are the Wi-Fi of learning. You have improved the signal for everyone.'),
  p('ach-helpful-crawler', 'Officially Helpful Crawler', 'uncommon', 'envelope', '#4fd18b', 'recognized by your teacher', `Your Quick XP “Helping a classmate” on ${GOALS.recognized} different days`, (_, n) => `Get recognized for helping a classmate on ${n} different days.`, 'You helped classmates understand something without doing it for them.',
    'You shared knowledge without sharing answers. That is the good kind of loot.'),
  p('ach-focused-like-a-laser', 'Focused Like a Laser', 'uncommon', 'eye', '#ef3e4a', 'recognized by your teacher', `Your Quick XP “Focused work” on ${GOALS.recognized} different days`, (_, n) => `Get recognized for focused work on ${n} different days.`, 'You stayed locked in during class.',
    'Your focus was so intense the projector got nervous.'),
  p('ach-keyboard-gladiator', 'Keyboard Gladiator', 'rare', 'keyboard', '#b46bff', 'taking part', `Weekly typing you confirmed in ${GOALS.typingWeeks} weeks, over any number of quarters`, (_, n) => `Finish your weekly typing in ${n} different weeks. They do not have to be in a row or in one quarter.`, 'You finished your weekly typing again and again.',
    'The keyboard has requested a short vacation.'),
  p('ach-home-row-hero', 'Home Row Hero', 'uncommon', 'keyboard', '#22c7b8', 'taking part', `Weekly typing you confirmed in ${GOALS.typingQuarter} weeks of one quarter`, (_, n) => `Finish your weekly typing in ${n} weeks of one quarter.`, 'You kept up your weekly typing.',
    'F and J are honored to have been touched by you.'),
  p('ach-mini-challenge-master', 'Mini-Challenge Master', 'rare', 'flag', '#22c7b8', 'taking part', `Every required mini-challenge you verified in a quarter, at least ${GOALS.miniLeast}`, () => `Complete every required mini-challenge of a quarter. There have to be at least ${GOALS.miniLeast}. Decided when the quarter is over.`, 'You completed every required mini-challenge of a quarter.',
    'The mini-challenges have been fully challenged. They need a moment.'),
  p('ach-bell-first-signal', 'First Signal Received', 'common', 'headset', '#5fd3c6', 'taking part', OPENINGS, g => (six(g) ? 'Finish your weekly typing for the first time.' : 'Send in your first Bell Work answer.'), g => (six(g) ? 'You finished your first week of typing.' : 'You sent in your first Bell Work answer.'),
    g => (six(g) ? 'H.A.L.L. logged a clear transmission from your keyboard. The archive approves of your fingers.' : 'H.A.L.L. logged a clear transmission from your terminal. The archive now knows your handwriting. Digitally.')),
  p('ach-bell-on-time-streak', 'Before the Bell', 'uncommon', 'clock', '#f2c14e', 'taking part', `${GOALS.onTime} Bell Work answers on time in grades 7 and 8, ${GOALS.typingOnTime} weeks of confirmed typing in grade 6`, (g, n) => (six(g) ? `Finish your weekly typing in ${n} different weeks.` : `Send in ${n} Bell Work answers on time. They do not have to be in a row.`), g => (six(g) ? 'You were ready at the keyboard, week after week.' : 'You were ready before the bell, again and again.'),
    g => (six(g) ? 'Two weeks in, your keyboard already recognizes you. It is being professional about it.' : 'Ten times the doors opened and you were already at your station. H.A.L.L. has stopped double-checking.')),
  p('ach-bell-full-week', 'Full Week Uplink', 'uncommon', 'clipboard', '#7cc46b', 'taking part', `${OPENINGS}: one complete week`,
    g => (six(g) ? `Finish your weekly typing and take part in every lesson check of the same week. ${AWAY}` : `Send in every Bell Work answer of one week. At least ${GOALS.fullWeekLeast} have to be due. ${AWAY}`), g => (six(g) ? 'One whole week, typing and lesson checks complete.' : 'One whole week, no missing Bell Work.'),
    'Every channel this week reported in. H.A.L.L. filed the week under "complete" and did not need a footnote.'),
  p('ach-bell-world-complete', 'World Log Complete', 'rare', 'map', '#6ea8ff', 'taking part', `${OPENINGS}: every week of one world, at least ${GOALS.worldLeast}, in calendar weeks for now`,
    g => `${six(g) ? 'Finish your weekly typing in every week of one world.' : 'Send in every Bell Work answer in one world.'} At least ${GOALS.worldLeast} weeks have to count. ${AWAY}`, 'One world, no gaps in the log.',
    'One world, zero gaps in the log. H.A.L.L. stamped the world file and slid it into the good drawer.'),
  p('ach-bell-quarter-complete', 'Quarter Archive Sealed', 'epic', 'book', '#b46bff', 'taking part', `${OPENINGS}: every week of a whole quarter, at least ${GOALS.sealedLeast}`,
    g => `${six(g) ? 'Finish your weekly typing in every week of a whole quarter.' : 'Send in every Bell Work answer of a whole quarter.'} At least ${GOALS.sealedLeast} weeks have to count. ${AWAY} Decided when the quarter is over.`, 'A whole quarter, sealed and filed.',
    g => (six(g) ? 'A whole quarter of typing, every week accounted for. H.A.L.L. sealed the quarter archive with the fancy wax.' : 'A whole quarter of Bell Work, every one accounted for. H.A.L.L. sealed the quarter archive with the fancy wax.')),
  p('ach-bell-makeup-recovery', 'Signal Recovered', 'common', 'loop', '#ff9f6b', 'taking part', 'Makeup Bell Work after an absence in grades 7 and 8, the typing of a week with an absence in grade 6',
    g => (six(g) ? 'After an absence, still finish the typing of that week.' : 'After an absence, send in the makeup answer your teacher opened for you.'), 'You came back and closed the gap.',
    'The day you were away is back in the record. H.A.L.L. patched the gap and noted the repair was done properly.'),
]

export type QuarterBadge = Badge & {
  key: QuarterlyKey; category: string
  /** goal in a full quarter, or null when a share of everything counts */ usual: ((g: Grade) => number) | null
  /** a title is text only: never in boxes, never craftable. null = the badge itself is the reward */ title: { name: string; description: string } | null
  active: boolean
}
const CHECKS = 'Checks on days you were absent or excused, and checks your teacher cancelled, do not count.'
const CANCELLED = ' Checks your teacher cancelled do not count.'
const steady = (g: Grade) => (six(g) ? 'A week is steady when your weekly typing is done and you miss no more than one lesson check.' : 'A week is steady when you miss no more than one Bell Work answer or lesson check.')
const q = (key: QuarterlyKey, name: string, rarity: Rarity, glyph: string, color: string, kind: Kind, category: string, source: string, usual: number | ((g: Grade) => number) | null, requirement: Badge['requirement'], done: string, announce: string, title: QuarterBadge['title'] = null): QuarterBadge =>
  ({ ...p(key, name, rarity, glyph, color, kind, source, requirement, done, announce), key, category, usual: typeof usual === 'number' ? () => usual : usual, title, active: !(INACTIVE as readonly string[]).includes(key) })
const WORK = 'Assignment completion', LESSONS = 'Lesson checks you hold (CFU), without the ones you cancel'

export const QUARTER_BADGES: QuarterBadge[] = [
  q('systems-check', 'Systems Check', 'common', 'chip', '#3fa7ff', 'taking part', WORK, LESSONS, 1,
    () => 'Take part in one lesson check this quarter.', 'You took part in your first lesson check of the quarter.', 'All systems respond. One crawler, fully operational. We are as surprised as you are.'),
  q('signal-strength', 'Signal Strength', 'common', 'wifi', '#22c7b8', 'taking part', WORK, LESSONS, GOALS.signal,
    (_, n) => `Take part in ${s(n, 'lesson check')} this quarter, right or wrong.${n === GOALS.signal ? ` If your class has fewer, 3 out of 4 is enough. There have to be at least ${GOALS.signalLeast}.` : ''}${CANCELLED}`, 'You kept taking part in lesson checks.', 'Five bars. The Dungeon can hear you thinking from here.'),
  q('full-diagnostics', 'Full Diagnostics', 'rare', 'magnifier', '#8b5cf6', 'taking part', WORK, `${LESSONS}, 9 out of 10 over the whole quarter`, null,
    () => `Take part in 9 out of 10 lesson checks of the whole quarter, right or wrong. One miss is always fine. There have to be at least ${GOALS.diagnosticsLeast}. ${CHECKS}`, 'You took part in lesson checks all through the quarter.', 'Diagnostics complete. Nothing is wrong with you. We kept checking anyway.', { name: 'Certified Diagnostician', description: 'Earned with Full Diagnostics.' }),
  q('good-answer', 'Good Answer, Crawler', 'uncommon', 'bulb', '#ffd23f', 'showing what you know', WORK, 'Correct answers in lesson checks', GOALS.answers,
    (_, n) => `Give ${s(n, 'correct answer')} in lesson checks this quarter.${n === GOALS.answers ? ` If your class gets fewer questions, half of them is enough. There have to be at least ${GOALS.answersLeast}.` : ''}${CANCELLED}`, 'You collected a solid stack of correct answers.', 'Correct. Again. The Dungeon is starting to take this personally.'),
  q('well-informed', 'Suspiciously Well Informed', 'epic', 'book', '#ffb020', 'showing what you know', WORK, 'Correct answers in lesson checks, 3 out of 4 over the whole quarter', null,
    () => `Get 3 out of 4 lesson check questions right over the whole quarter. There have to be at least ${GOALS.informedLeast}. ${CHECKS}`, 'You gave correct answers all quarter long.', 'An investigation found the cause of your correct answers. You learned things.', { name: 'Keeper of Good Answers', description: 'Earned with Suspiciously Well Informed.' }),
  q('steady-week', 'Steady Week', 'common', 'clock', '#5ee06b', 'taking part', WORK, 'Bell Work or weekly typing, and lesson checks', 1,
    g => `Finish one steady week. ${steady(g)} ${AWAY}`, 'You kept up with your class work for a whole week.', 'One full week without an incident report. Legal is framing it.'),
  q('steady-stride', 'Steady Stride', 'uncommon', 'sneaker', '#4fd18b', 'taking part', WORK, 'Bell Work or weekly typing, and lesson checks', GOALS.stride,
    (g, n) => `Finish ${s(n, 'steady week')} this quarter. They do not have to be in a row. ${steady(g)}`, 'You kept your pace over several weeks.', 'You are moving at a sustainable speed. This is not covered in our training materials.'),
  q('steady-quarter', 'Steady Quarter', 'epic', 'medal', '#ff8a1f', 'taking part', WORK, 'Bell Work or weekly typing, and lesson checks', g => GOALS.steady[g],
    (g, n) => `Finish ${s(n, 'steady week')} this quarter. They do not have to be in a row. ${steady(g)}`, 'You kept up with your class work through most of the quarter.', 'Reliability confirmed. Please do not tell the other machines.', { name: 'The Dependable One', description: 'Earned with Steady Quarter.' }),
  q('fresh-finds', 'Fresh Finds', 'common', 'package', '#c99a62', 'collecting', 'Collection milestones', 'New items from boxes and crafting', GOALS.finds,
    (_, n) => `Add ${s(n, 'new collectible')} to your collection this quarter. Opening boxes and crafting both count.`, 'Your collection grew this quarter.', 'New items detected. Your backpack has filed for an extension.'),
  q('express-elevator', 'Express Elevator', 'uncommon', 'rocket', '#ff5fa2', 'collecting', 'Level progression', 'Levels climbed with this quarter’s XP', GOALS.levels,
    (_, n) => `Climb ${s(n, 'level')} this quarter.`, 'You climbed fast this quarter.', 'Going up. Please keep all limbs, tails and tentacles inside the level.'),
  // Approved and written down, but not active: they wait for boss battles that belong to one class.
  q('first-boss-down', 'First Boss Down', 'uncommon', 'sword', '#ef3e4a', 'with your class', 'Seasonal completion', 'Waits for boss battles of each class (a later sprint)', 1,
    () => 'Beat one world boss together with your class this quarter.', 'Your class beat a world boss.', 'One boss down. Human Resources will be in touch with the boss.'),
  q('clean-sweep', 'Clean Sweep', 'rare', 'broom', '#b46bff', 'with your class', 'Seasonal completion', 'Waits for boss battles of each class (a later sprint)', 3,
    (_, n) => `Be here when your class beats ${n === 1 ? 'the world boss' : `all ${n} world bosses`} of this quarter. Only bosses since you joined count.`, 'Your class beat every world boss of the quarter.', 'Every boss defeated. Management is hiring. Management is also hiding.', { name: 'Boss Cleanup Crew', description: 'Earned with Clean Sweep.' }),
]
export const ACTIVE_QUARTER_BADGES = QUARTER_BADGES.filter(b => b.active)
export const badgeByKey = new Map<string, Badge | QuarterBadge>([...PERMANENT_BADGES, ...QUARTER_BADGES].map(b => [b.key, b]))
/** The goal of a permanent badge in a normal quarter, for places that show it without a student's own numbers. */
export const usualGoal = (key: string, g: Grade): number => (key === 'ach-bell-on-time-streak' ? (six(g) ? GOALS.typingOnTime : GOALS.onTime)
  : ({ 'ach-helpful-crawler': GOALS.recognized, 'ach-focused-like-a-laser': GOALS.recognized, 'ach-keyboard-gladiator': GOALS.typingWeeks, 'ach-home-row-hero': GOALS.typingQuarter } as Record<string, number>)[key] ?? 1)
/** The keys that have a switch: 13 permanent badges and 10 quarterly ones. */
export const SWITCHES: readonly string[] = [...PERMANENT, ...QUARTERLY]

/** The quarter's short name goes into its titles, so a title from one quarter never turns into a duplicate in the next. */
export const quarterLabel = (name: string, startsOn: string | null) => {
  const year = Number(startsOn?.slice(0, 4)), month = Number(startsOn?.slice(5, 7)), first = month >= 7 ? year : year - 1
  return `${name.split(':')[0].trim().slice(0, 24)}${year ? ` ${first}–${String(first + 1).slice(2)}` : ''}`
}
/** What a stored quarterly badge says without a student: the goals of a full quarter. */
export const generalCondition = (b: QuarterBadge) => {
  if (b.key !== 'steady-quarter' && b.key !== 'steady-stride' && b.key !== 'steady-week') return b.requirement('8th', b.usual?.('8th') ?? 0)
  const n = b.usual!('8th'), less = b.usual!('6th')
  return `Finish ${s(n, 'steady week')} this quarter${n === less ? '' : ` (grade 6: ${less})`}. A week is steady when you miss no more than one piece of class work.`
}
export function quarterRows(season: { id: string; name: string; startsOn: string | null }) {
  return ACTIVE_QUARTER_BADGES.map(b => {
    const id = quarterlyId(season.id, b.key)
    return { badge: b, id, condition: generalCondition(b), title: b.title ? { id: id.replace('ach-ch-', 'title-ch-'), name: `${b.title.name} · ${quarterLabel(season.name, season.startsOn)}`, description: b.title.description } : null }
  })
}
