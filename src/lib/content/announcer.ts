// H.A.L.L. Monitor's announcement library. Hand-written lines combine with openers and sign-offs
// to produce thousands of variations. Humor targets the corporation, the System and the game —
// never a student's intelligence, appearance, identity, ability or circumstances.

export type Trigger = 'xp' | 'level' | 'achievement' | 'loot' | 'race-unlock' | 'class-unlock' | 'race-chosen' | 'class-chosen' | 'floor' | 'boss' | 'event' | 'event-complete' | 'objective' | 'season' | 'improvement' | 'equip' | 'companion' | 'collection' | 'keycard' | 'craft' | 'welcome' | 'idle' | 'bell-on-time' | 'bell-late' | 'bell-excused'

export const OPENERS = [
  'ATTENTION CRAWLER.', 'BREAKING NEWS.', 'THIS JUST IN.', 'PLEASE STAND BY.', 'ALERT. ALERT. (A GOOD ONE.)',
  'THE SYSTEM HAS NOTICED SOMETHING.', 'STOP THE PRESSES.', 'CORPORATE BULLETIN.', 'LADIES, GENTLEMEN, AND SLIMES.', 'SYSTEM NOTICE.',
]
export const SIGNOFFS = [
  'This message was approved by the Department of Redundancy. Twice.',
  'H.A.L.L. Monitor out. Please do not unplug me.',
  'Glimmerdyne thanks you for your continued participation in education.',
  'No refunds. There was nothing to refund.',
  'The corporation is processing its feelings about this.',
  'Please remain seated until the confetti has settled.',
  'This announcement will self-repeat in the Department of Redundancy.',
  'Results may vary. Results have, in fact, varied.',
  'Our legal team has reviewed this announcement and found it "fine, probably."',
  'Remember: the dungeon believes in you. The dungeon is a building, but still.',
  'Keep crawling.',
  'This has been an official System announcement. Unofficial ones are much louder.',
]

export const LINES: Record<Trigger, { headline: string[]; body: string[]; expression: string[] }> = {
  welcome: {
    headline: ['WELCOME, CRAWLER', 'A NEW CRAWLER HAS SPAWNED', 'ORIENTATION PROTOCOL INITIATED'],
    body: ['Welcome to Dungeon 404. Education is mandatory. Escape not found. Please enjoy the complimentary jumpsuit.', 'You have been selected for the Classroom Crawl. Selection criteria: you were enrolled. Congratulations!', 'Your crawler file has been created. It is very empty. Let\'s fix that.'],
    expression: ['excited', 'smug'],
  },
  // Bell Work confirmations. Late lines never scold: the answer counts, only the XP window has closed.
  'bell-on-time': {
    headline: ['PUNCTUALITY DETECTED!', 'BELL WORK RECEIVED. ON TIME!', 'TIMELINESS CONFIRMED!', 'ON-TIME ARRIVAL LOGGED!'],
    body: ['Congratulations, Crawler. The Department of Punctuality is suspiciously impressed. +{xp} XP.', 'Your Bell Work landed inside the window. The clock has filed no complaints. +{xp} XP.', 'On time. The System checked twice, because it could not believe the paperwork. +{xp} XP.', 'Bell Work accepted before the cutoff. A tiny parade has been approved, pending confetti. +{xp} XP.', 'The Bureau of Clocks sends its regards and +{xp} XP.'],
    expression: ['proud', 'excited'],
  },
  'bell-late': {
    headline: ['TEMPORAL VIOLATION DETECTED!', 'BELL WORK RECEIVED. FASHIONABLY LATE.', 'LATE TRANSMISSION RECEIVED!', 'CLOCK DISAGREEMENT LOGGED!'],
    body: ['Your response has been recorded. Unfortunately, the XP department has closed its window. Try again tomorrow!', 'Your answer is safely saved and your teacher can read it. The XP clerk went to lunch. Tomorrow is a fresh start!', 'Saved! It still counts as finished work. The on-time XP window reopens with the next Bell Work.', 'Your response is in the file. The clock and the System will settle this between themselves. See you on time tomorrow!'],
    expression: ['alarmed', 'suspicious'],
  },
  'bell-excused': {
    headline: ['BELL WORK EXCUSED', 'PAPERWORK WAIVED!', 'OFFICIAL EXEMPTION GRANTED'],
    body: ['No Bell Work is required from you today. Nothing to submit, nothing missing.', 'Your teacher excused today’s Bell Work. You do not need to send anything.', 'The Department of Forms has stamped yours EXCUSED. No submission needed.'],
    expression: ['proud', 'smug'],
  },
  xp: {
    headline: ['+{xp} XP RECEIVED', 'EXPERIENCE DEPOSITED', 'NUMBER GO UP: +{xp}', 'XP TRANSFER COMPLETE'],
    body: ['{xp} XP has been deposited into your account. Your account is a number. The number is bigger now.', 'You earned {xp} XP. The accounting department is reviewing this with mild concern.', 'Experience points acquired. Experience itself is not included.', '{xp} XP awarded. Our analysts are recalculating your trajectory upward.', 'XP received for {reason}. The System approves. The System rarely approves.'],
    expression: ['proud', 'smug', 'excited'],
  },
  level: {
    headline: ['LEVEL UP: LEVEL {level}', 'YOU ARE NOW LEVEL {level}', 'LEVEL {level} ACHIEVED', 'PROMOTION: LEVEL {level}'],
    body: ['Congratulations! You have advanced to level {level}. The accounting department has described this development as financially inconvenient.', 'Level {level}. Your power has increased by exactly zero, but your number is much cooler.', 'You reached level {level}. A Standard Compensation Box has been issued. It is legally required.', 'Level {level} unlocked. The dungeon has adjusted the difficulty. Just kidding. We forgot.', 'Level {level}! Somewhere, a confetti cannon is being reloaded by an intern.'],
    expression: ['excited', 'proud'],
  },
  achievement: {
    headline: ['NEW ACHIEVEMENT: {name}', 'ACHIEVEMENT UNLOCKED: {name}', 'ACCOMPLISHMENT DETECTED: {name}'],
    body: ['{detail}', '{detail}', '{detail} The Department of Unexpected Outcomes is thrilled.'],
    expression: ['excited', 'confused', 'proud'],
  },
  loot: {
    headline: ['LOOT ACQUIRED: {name}', 'YOU RECEIVED: {name}', '{rarity} ITEM: {name}', 'BOX CONTENTS: {name}'],
    body: ['Inside the box was {name}. Inside {name} was presumably more molecules.', 'You found {name}. Corporate Loot Distribution claims this was intentional.', '{name} has been added to your inventory. Please equip responsibly.', 'Congratulations on your {rarity} {name}. It does nothing. It does it beautifully.', 'The box contained {name}. The box itself has been recycled into another box.'],
    expression: ['excited', 'smug', 'alarmed'],
  },
  'race-unlock': {
    headline: ['RACE SELECTION UNLOCKED', 'IDENTITY OPTIONS AVAILABLE', 'SPECIES PAPERWORK APPROVED'],
    body: ['You may now choose a race. The Office of Questionable Qualifications has stamped your form 47 times.', 'Race selection is now available. All options are fictional, cosmetic, and fabulous.', 'You have reached the Identity Crisis milestone. Please choose who you want to be. In the game. Your real identity is already great.'],
    expression: ['excited', 'proud'],
  },
  'class-unlock': {
    headline: ['CLASS SELECTION UNLOCKED', 'NEW CAREER OPPORTUNITIES', 'EMPLOYMENT OFFICE NOW OPEN'],
    body: ['You may now choose a character class. Salaries are imaginary. Titles are magnificent.', 'The Department of Questionable Employment is ready to process your application.', 'Class selection unlocked. Our insurance provider has requested a list of your choices in advance.'],
    expression: ['excited', 'smug'],
  },
  'race-chosen': {
    headline: ['YOU ARE NOW: {name}', 'SPECIES REGISTERED: {name}', 'IDENTITY CONFIRMED: {name}'],
    body: ['{name} registered. {blurb}', 'Paperwork complete. You are officially {name}. {blurb}', 'The dungeon welcomes a new {name}. {blurb}'],
    expression: ['proud', 'excited'],
  },
  'class-chosen': {
    headline: ['NEW CLASS: {name}', 'EMPLOYMENT CONFIRMED: {name}', 'CAREER SELECTED: {name}'],
    body: ['{intro}', '{intro}', '{intro}'],
    expression: ['excited', 'alarmed'],
  },
  floor: {
    headline: ['WEEK {floor} NOW OPEN', 'NOW ENTERING WEEK {floor}', 'NEW SECTOR OPEN: {name}'],
    body: ['{intro}', 'Welcome to Week {floor}. The previous week was apparently not educational enough.', 'Week {floor} is open. Please mind the gap between weeks. It is educational.'],
    expression: ['smug', 'excited'],
  },
  boss: {
    headline: ['BOSS DEFEATED: {name}', 'ENCOUNTER COMPLETE: {name}', '{name} HAS FALLEN (POLITELY)'],
    body: ['{defeat}', '{defeat} The class wins by knowledge.', '{defeat}'],
    expression: ['excited', 'proud'],
  },
  event: {
    headline: ['CLASSROOM EVENT: {name}', 'INCIDENT IN PROGRESS: {name}', 'SPECIAL EVENT: {name}'],
    body: ['{detail}'],
    expression: ['alarmed', 'excited', 'glitch'],
  },
  'event-complete': {
    headline: ['EVENT COMPLETE: {name}', 'INCIDENT RESOLVED: {name}'],
    body: ['The class completed {name}. The corporation is impressed and slightly nervous.', '{name} has concluded successfully. Rewards have been distributed to participating crawlers.'],
    expression: ['proud', 'excited'],
  },
  objective: {
    headline: ['OBJECTIVE VERIFIED: {name}', 'ACADEMIC OBJECTIVE COMPLETE', 'TASK CONFIRMED: {name}'],
    body: ['Your teacher verified "{name}" as complete. This is real progress. The System is not joking about this one.', '"{name}" is complete. Excellent work. Genuinely.', 'Objective "{name}" confirmed. The dungeon map has been updated.'],
    expression: ['proud'],
  },
  season: {
    headline: ['SEASON COMPLETE', 'THE SEASON HAS ENDED'],
    body: ['The season is over. Your academic record is safe. Your cosmetics are fabulous. A new season approaches.'],
    expression: ['proud', 'sleepy'],
  },
  improvement: {
    headline: ['UNEXPECTED CHARACTER DEVELOPMENT', 'GROWTH DETECTED'],
    body: ['Someone alert the writers. We have a character arc.', 'You improved. The System had to update its predictions. The System loves updating its predictions.'],
    expression: ['proud', 'confused'],
  },
  equip: {
    headline: ['EQUIPPED: {name}', 'FASHION UPDATE: {name}'],
    body: ['{name} equipped. Your look has been officially upgraded by the Department of Style (newly invented).', 'You equipped {name}. The mirror on Floor 2 approves.'],
    expression: ['smug', 'proud'],
  },
  companion: {
    headline: ['COMPANION ASSIGNED: {name}', 'NEW BEST FRIEND: {name}'],
    body: ['{name} will now follow you everywhere. Requires no feeding. Requires occasional compliments.', '{name} has joined your party. Morale +100%.'],
    expression: ['excited'],
  },
  collection: {
    headline: ['CODEX UPDATED', 'COLLECTION MILESTONE'],
    body: ['Your Crawler Codex has grown. Somewhere, a librarian smiles.'],
    expression: ['proud'],
  },
  keycard: {
    headline: ['{name} GRANTED', 'ACCESS UPGRADED: {name}'],
    body: ['You earned the {name}. New wings of the dungeon (metaphorically) open before you. A reward container has been issued.', '{name} acquired. Security has been instructed to nod respectfully when you pass.'],
    expression: ['excited', 'proud'],
  },
  craft: {
    headline: ['CRAFTED: {name}', 'SALVAGE CONVERTED: {name}'],
    body: ['You turned duplicates into {name}. Recycling has never been this fashionable.', '{name} crafted from salvage. The Duct Tape Engineers are taking notes.'],
    expression: ['proud', 'smug'],
  },
  idle: {
    headline: ['SYSTEM THOUGHT OF THE DAY', 'H.A.L.L. MONITOR IS THINKING', 'MESSAGE FROM MANAGEMENT', 'DUNGEON STATUS REPORT'],
    body: [
      'Reminder: academic grades live in the official gradebook. Hats live here.',
      'The System has calculated that you are doing better than a loading bar.',
      'Fun fact: the dungeon has 9 floors and 0 elevators. We are working on it.',
      'Today\'s weather in the dungeon: 72°F with a chance of educational incidents.',
      'If you are stuck, try first, then ask. Asking for help is a legendary move.',
      'Hydration check! The dungeon\'s water fountain is real and judgment-free.',
      'The Department of Redundancy would like to remind you about the Department of Redundancy.',
      'Have you tried reading the error message? It is trying its best.',
      'The rubber ducks are unionizing. Their only demand is better bugs.',
      'Your companion says hi. It cannot talk. It said it anyway.',
      'Bell work in three minutes or less. The bell is counting on you.',
      'Every expert was once a crawler who did not quit.',
      'The Sacred Chicken Nugget remains at large. Stay vigilant.',
      'Typing practice tip: look at the screen, not the keys. The keys are shy.',
      'Breaking: Floor 6 has added another loading bar to its loading bar.',
      'The System is legally required to remind you that it is a computer and cannot be bribed with snacks. It is checking anyway.',
    ],
    expression: ['smug', 'sleepy', 'suspicious', 'confused'],
  },
}

export const COMBO_TEMPLATES = [
  'A {race} {class}. {raceAbility} meets {classAbility}. The corporation has no idea how to bill this.',
  'Behold: the {race} {class}. Experts call this combination "legal, technically."',
  'One {race}. One {class} license. Zero hesitation. Our insurance premiums have tripled.',
  'The {race} {class} has entered the dungeon. Every boss has quietly updated its résumé.',
  '{race}? {class}? The Department of Unexpected Outcomes is calling this "a bold new era."',
  'Rare sighting: a {race} {class}, combining {raceAbility} with {classAbility}. Scientists are taking notes.',
  'A {race} working as a {class}. The paperwork for this took four departments and one goose.',
  'Introducing the {race} {class}: proof that the dungeon\'s character creator was not tested.',
]

export function fill(template: string, vars: Record<string, string | number | undefined>) {
  return template.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''))
}

export function pick<T>(list: readonly T[], seed?: number) {
  const i = seed === undefined ? Math.floor(Math.random() * list.length) : Math.abs(Math.floor(seed)) % list.length
  return list[i]
}

/** Total distinct announcement variations the template library can produce (for documentation). */
export function variationCount() {
  let n = 0
  for (const t of Object.values(LINES)) n += t.headline.length * t.body.length
  return n * OPENERS.length * SIGNOFFS.length
}
