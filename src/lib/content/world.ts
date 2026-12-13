// World-building: the corporation, companions, titles, frames, backgrounds, palettes, floors,
// bosses, classroom events, loot boxes, departments and in-world (fictional) advertisements.
import type { Rarity } from '../art/kit.ts'

export const CORPORATION = {
  name: 'Glimmerdyne Interstellar Edutainment Holdings',
  short: 'GLIMMERDYNE',
  legal: 'a wholly owned subsidiary of a subsidiary of Glimmerdyne',
  slogans: [
    'Education is mandatory. Escape not found.',
    'Learning: now with 40% more spectacle.',
    'You can\'t spell "dungeon" without "done." (You can. We checked.)',
    'Proudly turning homework into content since last Tuesday.',
    'Your progress is our product. Your snacks are your own.',
  ],
  disclaimers: [
    'Rewards have no cash value, no resale value, and no value to the corporation whatsoever.',
    'All loot is cosmetic. Any perceived increase in power is purely emotional.',
    'The dungeon is not a real dungeon. The fire exits are real. Please use them.',
    'Glimmerdyne is not responsible for any confidence gained while using this product.',
    'No crawlers were harmed in the making of this curriculum. One rubber duck was mildly startled.',
  ],
  system: {
    name: 'H.A.L.L. Monitor',
    expansion: 'Hyper-Advanced Learning Liaison',
    bio: 'The dungeon\'s dramatic, overcaffeinated announcer. Originally installed to supervise a single hallway, H.A.L.L. Monitor was accidentally promoted to run the entire educational dungeon after a clerical error in the Department of Redundancy. It treats every classroom accomplishment as a season finale and is frequently confused by the simplest acts of competence.',
  },
}

export type CompanionDef = { id: string; name: string; rarity: Rarity; art: string; description: string; quips: string[] }
const comp = (id: string, name: string, rarity: Rarity, description: string, quips: string[]): CompanionDef => ({ id: `comp-${id}`, name, rarity, art: id, description, quips })

export const COMPANIONS: CompanionDef[] = [
  comp('sir-sleeps-a-lot', 'Sir Sleeps-a-Lot', 'epic', 'A miniature dragon who guards your treasure with tremendous dedication, mostly by napping on it.', ['zzz… five more minutes…', 'I was resting my eyes. Heroically.', 'Wake me when there is treasure.']),
  comp('his-royal-starchness', 'His Royal Starchness', 'legendary', 'A potato in a crown. Rules a kingdom of one pantry shelf with absolute fairness.', ['Bow before my starch.', 'Royal decree: you are doing great.', 'One does not simply mash a king.']),
  comp('emotionally-stable-capybara', 'Gerald, the Emotionally Stable Capybara', 'rare', 'Nothing has ever bothered Gerald. Gerald has an orange on his head. Gerald is at peace.', ['…', 'It\'s fine. Everything is fine.', 'Breathe in. Breathe out. Eat a melon.']),
  comp('wizard-duck', 'Quackmire the Wise', 'epic', 'A rubber duck wearing wizard robes. Listens to your code problems with infinite patience.', ['Tell me about the bug.', 'Have you read line 12 out loud?', 'Quack. (That means "check your brackets.")']),
  comp('mini-monster-truck', 'Lil\' Crusher', 'uncommon', 'A miniature monster truck that drives over pencils with tremendous enthusiasm.', ['VROOOM (quietly)!', 'Obstacle detected. Crushing it.', 'Beep beep, coming through!']),
  comp('suspicious-toaster', 'The Suspiciously Intelligent Toaster', 'rare', 'Toasts bread. Calculates trajectories. Knows more than it lets on.', ['I know things.', 'Your toast is ready. So is your future.', 'Pop!']),
  comp('briefcase-goose', 'Margaret, Goose of Business', 'rare', 'A goose with a briefcase. Nobody knows what is inside the briefcase. Margaret will not say.', ['HONK. (Per my last email.)', 'Let\'s circle back to that.', 'I have a meeting with a pond.']),
  comp('outdated-robot', 'Unit 0.9 (Needs Updating)', 'common', 'A tiny robot running software from a much simpler time.', ['Loading… loading… hello!', 'ERROR: too much fun detected.', 'Please do not install my updates. I am happy.']),
  comp('cool-slime', 'Slimothy', 'common', 'A slime wearing sunglasses indoors. Very relaxed about everything, including physics.', ['Stay cool, crawler.', 'Sunglasses: on. Vibes: immaculate.', 'Blorp.']),
  comp('raccoon-accountant', 'Bandit, CPA', 'uncommon', 'A raccoon accountant who balances your inventory and occasionally your snacks.', ['Your books are balanced.', 'I found three crumbs. Logging them.', 'Numbers never lie. Raccoons sometimes do.']),
  comp('floating-keyboard', 'Keys', 'uncommon', 'A floating keyboard that types encouraging messages in the air.', ['tYPE wITH cONFIDENCE', 'qwerty!', 'Caps lock is cruise control for cool.']),
  comp('nugget-buddy', 'Nugget Jr.', 'rare', 'A sentient chicken nugget. Not the Sacred one. Very supportive.', ['You\'re golden.', 'Crispy on the outside, determined on the inside!', 'No sauce needed. Just vibes.']),
  comp('dramatic-goldfish', 'Bartholomew the Dramatic', 'uncommon', 'An extremely dramatic goldfish who reacts to everything as if it were a season finale.', ['NO WAY!', 'This changes EVERYTHING.', 'I… have forgotten what we were talking about.']),
  comp('portal-to-nowhere', 'The Portal to Nowhere', 'epic', 'A miniature portal that goes nowhere. Extremely good at going there.', ['Destination: nowhere. ETA: now.', 'Woosh. (Nothing happened.)', 'I contain multitudes of nothing.']),
  comp('ambitious-box', 'Box With a Plan', 'common', 'A cardboard box with suspicious ambitions. It will not tell you its plan.', ['Phase one is complete.', 'Do not look inside. It\'s a surprise.', 'Today a box. Tomorrow… a bigger box.']),
  comp('houseplant-of-wisdom', 'Fernando', 'common', 'An office houseplant who has seen everything and judges nothing.', ['Photosynthesizing your success.', 'Remember to drink water. I do.', 'Grow at your own pace.']),
  comp('hardhat-pigeon', 'Foreman Pidge', 'uncommon', 'A pigeon in a hard hat supervising dungeon construction. Mostly supervising crumbs.', ['Coo-nstruction zone!', 'Safety first. Snacks second.', 'This wall is load-bearing. Probably.']),
  comp('buffering-caterpillar', 'The Buffering Caterpillar', 'rare', 'A caterpillar that slowly loads like a progress bar. One day it will become a butterfly. Today it is 47%.', ['47%…', '48%! Progress!', 'Please wait. I am becoming.']),
  comp('tiny-ufo', 'Zorp', 'epic', 'A tiny UFO piloted by an even tinier alien who is just here to observe and cheer.', ['Earthling performance: excellent.', 'Beaming up your good vibes.', 'We come in peace. And for snacks.']),
  comp('pet-rock', 'Dwayne the Pet Rock', 'common', 'The lowest-maintenance companion in the dungeon. Needs no food, water, or attention. Appreciates googly eyes.', ['…', '(rock noises)', 'Solid work today.']),
]

export type TitleDef = { id: string; name: string; rarity: Rarity; description: string }
const titleRows: [string, Rarity, string][] = [
  ['The Unproven', 'common', 'Every legend starts somewhere. You are starting here.'],
  ['Freshly Spawned', 'common', 'Still smells like a new account.'],
  ['Tutorial Survivor', 'common', 'Made it through the tutorial without pressing Skip.'],
  ['Hall Pass Holder', 'common', 'Licensed to travel.'],
  ['Professional Crawler', 'uncommon', 'Crawling is now on your résumé.'],
  ['Debugger in Training', 'uncommon', 'Bugs fear you a little.'],
  ['Friend of the Duck', 'uncommon', 'The ducks trust you.'],
  ['Snack Diplomat', 'uncommon', 'Negotiated peace between two cracker brands.'],
  ['Keeper of the Semicolon', 'rare', 'Guardian of proper punctuation;'],
  ['Wi-Fi Whisperer', 'rare', 'The router listens when you speak.'],
  ['Certified Problem Solver', 'rare', 'Certified by the Office of Questionable Qualifications.'],
  ['Loot Goblin (Affectionate)', 'rare', 'Loves boxes. Respects boxes.'],
  ['Floor Champion', 'rare', 'Conquered a whole floor.'],
  ['The Unbothered', 'rare', 'Capybara-level calm.'],
  ['Lord of the Loading Bar', 'epic', 'Commands progress itself.'],
  ['Dungeon Celebrity', 'epic', 'Has been mentioned in an announcement.'],
  ['Corporate Mystery', 'epic', 'Nobody knows what your job is. Not even you.'],
  ['Unexpected Protagonist', 'epic', 'Main character energy, verified.'],
  ['Slayer of the Infinite Loop', 'epic', 'Broke the cycle.'],
  ['Executive of Vibes', 'legendary', 'Runs the Vibe Department.'],
  ['Legend of Floor Nine', 'legendary', 'Spoken of in hushed tones.'],
  ['Mythbuster of Bugs', 'legendary', 'Bugs tell stories about you to scare their kids.'],
  ['The Chosen Crawler', 'mythic', 'The prophecy was vague but definitely about you.'],
  ['Sovereign of the Sacred Nugget', 'mythic', 'Holds the crispiest honor in the dungeon.'],
  ['Employee of the Minute', 'uncommon', 'Fame: 60 seconds. Glory: eternal.'],
  ['Probably Qualified', 'common', 'Qualifications: pending review.'],
  ['Very Busy Crawler', 'common', 'Always carrying a clipboard.'],
  ['Season Survivor', 'rare', 'Survived a full season of educational incidents.'],
  ['Keyboard Warrior (Polite)', 'uncommon', 'Types fast. Comments kindly.'],
  ['Collector of Curiosities', 'epic', 'Your Codex is the envy of the dungeon.'],
]
export const TITLES: TitleDef[] = titleRows.map(([name, rarity, description]) => ({ id: `title-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`, name, rarity, description }))

export type CosmeticDef = { id: string; name: string; rarity: Rarity; art: string; description: string }
export const FRAME_DEFS: CosmeticDef[] = ([
  ['standard-issue', 'Standard Issue', 'common', 'Regulation frame. Very rectangular.'],
  ['hazard-tape', 'Hazard Tape', 'common', 'Caution: extremely cool crawler inside.'],
  ['chrome-bolts', 'Chrome Bolts', 'uncommon', 'Bolted together by a Duct Tape Engineer (with bolts, for once).'],
  ['circuit-trace', 'Circuit Trace', 'uncommon', 'Electrically conductive confidence.'],
  ['slime-drip', 'Slime Drip', 'uncommon', 'Slightly sticky. Mostly harmless.'],
  ['pixel-border', 'Pixel Border', 'common', 'Retro. Crunchy. 8-bit.'],
  ['neon-portal', 'Neon Portal', 'rare', 'Glows like the portal on Floor 5.'],
  ['cardboard-certified', 'Cardboard Certified', 'rare', 'Fragile. Handle with care.'],
  ['bureaucratic-stamps', 'Bureaucratic Stamps', 'rare', 'Approved by at least one department.'],
  ['loading-bar', 'Loading Bar', 'rare', 'Your frame is 58% loaded.'],
  ['starfield', 'Starfield', 'epic', 'A frame made of tiny, distant suns.'],
  ['game-show-lights', 'Game Show Lights', 'epic', 'Come on down! You\'re the next crawler!'],
  ['gold-filigree', 'Gold Filigree', 'legendary', 'Reserved for crawlers who reached the top.'],
  ['executive-mahogany', 'Executive Mahogany', 'legendary', 'Smells faintly of expensive meetings.'],
  ['mythic-prism', 'Mythic Prism', 'mythic', 'Refracts light into every rarity color at once.'],
] as [string, string, Rarity, string][]).map(([art, name, rarity, description]) => ({ id: `frame-${art}`, art, name, rarity, description }))

export const BACKGROUND_DEFS: CosmeticDef[] = ([
  ['holding-cell', 'The Holding Cell', 'common', 'Where every crawler begins. Cozy, in a bureaucratic way.'],
  ['server-room', 'Server Room', 'common', 'Blinking lights. Humming fans. Home.'],
  ['portal-chamber', 'Portal Chamber', 'uncommon', 'The violet glow of somewhere else.'],
  ['hazard-zone', 'Hazard Zone', 'uncommon', 'Hard hats recommended.'],
  ['cafeteria-of-doom', 'Cafeteria of Doom', 'uncommon', 'Today\'s special: Mystery.'],
  ['loading-screen', 'Loading Screen', 'rare', 'Please wait. Forever.'],
  ['deep-space', 'Deep Space', 'rare', 'The view from Glimmerdyne headquarters.'],
  ['corporate-office', 'Corporate Office', 'rare', 'Synergy is happening somewhere nearby.'],
  ['slime-pit', 'Slime Pit', 'epic', 'Smells like lime. Do not ask why.'],
  ['forbidden-library', 'Forbidden Library', 'epic', 'Every book is overdue. Every book is fascinating.'],
  ['game-show-stage', 'Game Show Stage', 'legendary', 'The spotlight is on you, crawler.'],
  ['blueprint', 'Dungeon Blueprint', 'legendary', 'The original plans. Several rooms are labeled "???".'],
] as [string, string, Rarity, string][]).map(([art, name, rarity, description]) => ({ id: `bg-${art}`, art, name, rarity, description }))

export type BoxDef = { id: string; name: string; tier: number; color: string; label: string; description: string; odds: Record<Rarity, number> }
// Odds are published openly in the Codex. Higher tiers raise the minimum rarity; no near-miss animations.
export const BOXES: BoxDef[] = [
  { id: 'box-standard', name: 'Standard Compensation Box', tier: 1, color: '#9aa3b5', label: 'STD-01', description: 'Issued for every level gained. Contains exactly one (1) collectible and a lingering sense of corporate obligation.', odds: { common: 55, uncommon: 28, rare: 12, epic: 4, legendary: 0.8, mythic: 0.2 } },
  { id: 'box-slightly-better', name: 'Slightly Better Compensation Box', tier: 2, color: '#4fd18b', label: 'STD-02+', description: 'Like the standard box, but someone wrote "better" on it in marker.', odds: { common: 0, uncommon: 60, rare: 28, epic: 9, legendary: 2.5, mythic: 0.5 } },
  { id: 'box-corporate-appreciation', name: 'Corporate Appreciation Package', tier: 3, color: '#3fa7ff', label: 'THX', description: 'The corporation appreciates you. This box is legally required proof.', odds: { common: 0, uncommon: 0, rare: 70, epic: 22, legendary: 6.5, mythic: 1.5 } },
  { id: 'box-questionably-authorized', name: 'Questionably Authorized Reward Container', tier: 4, color: '#b46bff', label: '??-AUTH', description: 'Nobody signed for this container. Nobody is going to ask questions.', odds: { common: 0, uncommon: 0, rare: 0, epic: 75, legendary: 20, mythic: 5 } },
  { id: 'box-executive', name: 'Executive Compensation Crate', tier: 5, color: '#ffb020', label: 'EXEC', description: 'Usually reserved for executives. An executive left it in the elevator.', odds: { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 88, mythic: 12 } },
  { id: 'box-absolutely-unnecessary', name: 'Absolutely Unnecessary Legendary Box', tier: 6, color: '#ff4f8b', label: 'WHY', description: 'Guaranteed Mythic. Exists because the Department of Unexpected Generosity had leftover budget.', odds: { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0, mythic: 100 } },
]

export type FloorDef = { id: string; number: number; name: string; wall: string; glow: string; props: string[]; intro: string; announce: string; complete: string; boss: string }
export const FLOORS: FloorDef[] = [
  { id: 'floor-1', number: 1, name: 'The Tutorial Nobody Asked For', wall: '#3a4a6a', glow: '#3fa7ff', props: ['clipboard', 'book', 'bulb'], intro: 'A brightly lit lobby full of pop-up windows, arrows pointing at other arrows, and a sign that says "PRESS NEXT TO CONTINUE."', announce: 'Welcome to Floor 1. Please enjoy this tutorial. You cannot skip it. We checked. We tried.', complete: 'Tutorial complete! You may now forget everything and learn it again properly.', boss: 'boss-unskippable-cutscene' },
  { id: 'floor-2', number: 2, name: 'The Identity Crisis', wall: '#4a2a5a', glow: '#ff5fa2', props: ['eye', 'key', 'badge'], intro: 'A hall of mirrors where every reflection asks for a password. Your login credentials matter here.', announce: 'Welcome to Floor 2. Please confirm you are you. Then confirm it again. Security is very excited.', complete: 'Identity confirmed! You are officially, verifiably you. Congratulations on existing.', boss: 'boss-password-gremlin' },
  { id: 'floor-3', number: 3, name: 'The Department of Questionable Employment', wall: '#5a4a2a', glow: '#ffb020', props: ['stamp', 'gavel', 'certificate'], intro: 'An endless office of cubicles where decisions only happen if a condition is met. The conditions are never met.', announce: 'Welcome to Floor 3. Your application is being processed IF you fill out form 27-B. ELSE, it is also being processed.', complete: 'Employment confirmed. Your new job title is "Crawler." Benefits include: none.', boss: 'boss-conditional-committee' },
  { id: 'floor-4', number: 4, name: 'The Room of Mild Inconveniences', wall: '#2a5a4a', glow: '#5ee06b', props: ['usb', 'sock', 'semicolon'], intro: 'Every door is a pull door labeled push. Every cable is upside down. Somewhere, a semicolon is missing.', announce: 'Welcome to Floor 4. The previous floor was apparently not educational enough.', complete: 'You survived mild inconvenience. Moderate inconvenience is scheduled for next year.', boss: 'boss-missing-semicolon' },
  { id: 'floor-5', number: 5, name: 'The Loot Distribution Error', wall: '#5a2a2a', glow: '#ff8a1f', props: ['package', 'loop', 'gem'], intro: 'The corporate loot conveyor belt has jammed in a loop. Boxes keep going around. And around. And around.', announce: 'Welcome to Floor 5. Our loot system is experiencing a repeating issue. Our loot system is experiencing a repeating issue.', complete: 'The loop is broken! Loot distribution has resumed. The conveyor belt needs a nap.', boss: 'boss-infinite-loop' },
  { id: 'floor-6', number: 6, name: 'The Unnecessary Complication', wall: '#2a3a5a', glow: '#22c7b8', props: ['spinner', 'chip', 'cube'], intro: 'Everything here takes eleven steps when it should take two. The loading bars have loading bars.', announce: 'Welcome to Floor 6. Please wait while we make this harder than it needs to be.', complete: 'Complication simplified. The Bureau of Unnecessary Complications is furious.', boss: 'boss-buffering-beast' },
  { id: 'floor-7', number: 7, name: 'The Corporate Evaluation', wall: '#3a3a3a', glow: '#ef3e4a', props: ['bug', 'clipboard', 'magnifier'], intro: 'Clipboards everywhere. Every crawler\'s code is being reviewed by a panel of very serious bugs.', announce: 'Welcome to Floor 7. Your performance is being evaluated. By bugs. Please do not feed the evaluators.', complete: 'Evaluation complete. Rating: Exceeds Expectations (the expectations were confused).', boss: 'boss-bug-king' },
  { id: 'floor-8', number: 8, name: 'The Suspiciously Difficult Floor', wall: '#1a4a4a', glow: '#b46bff', props: ['loop', 'portal', 'thought'], intro: 'Every solved problem creates a smaller version of itself. It is problems all the way down.', announce: 'Welcome to Floor 8. This floor is suspiciously difficult. We are suspicious of it too.', complete: 'You reached the base case! The recursion has ended. Everyone can go home now.', boss: 'boss-recursion-hydra' },
  { id: 'floor-9', number: 9, name: 'The Final Educational Incident', wall: '#4a3a1a', glow: '#ffd23f', props: ['trophy', 'rocket', 'crown'], intro: 'At the bottom of the dungeon, the Final Compiler awaits, ready to evaluate everything you have built.', announce: 'Welcome to Floor 9. This is it. The Final Educational Incident. Please keep your hands and feet inside the curriculum.', complete: 'SEASON COMPLETE. The Final Compiler reports zero errors. The corporation does not know what to do now.', boss: 'boss-final-compiler' },
]

export type BossDef = { id: string; name: string; art: string; concept: string; description: string; intro: string; defeat: string }
export const BOSSES: BossDef[] = [
  { id: 'boss-unskippable-cutscene', name: 'The Unskippable Cutscene', art: 'unskippable-cutscene', concept: 'Following directions & orientation', description: 'A giant screen that refuses to let anyone proceed until everyone has paid attention.', intro: 'The Unskippable Cutscene flickers to life. "You will watch me. All of me. In order."', defeat: 'The cutscene ends at last. The SKIP button finally works. Nobody needs it anymore.' },
  { id: 'boss-password-gremlin', name: 'The Password Gremlin', art: 'password-gremlin', concept: 'Accounts, logins & digital citizenship', description: 'A gremlin that steals weak passwords and giggles about it.', intro: 'The Password Gremlin cackles. "password123? Don\'t mind if I do!"', defeat: 'Strong passwords everywhere! The Gremlin has filed a complaint with nobody.' },
  { id: 'boss-conditional-committee', name: 'The Conditional Committee', art: 'conditional-committee', concept: 'Conditionals (if / else)', description: 'An absurd bureaucratic organization that cannot make a decision without an if statement.', intro: 'The Committee is in session. IF you can make a decision, THEN they will consider it. ELSE they will form a subcommittee.', defeat: 'The Committee has decided. It was a unanimous "true." They are taking a long lunch.' },
  { id: 'boss-missing-semicolon', name: 'The Missing Semicolon', art: 'missing-semicolon', concept: 'Syntax & debugging', description: 'A mysterious creature responsible for unnecessary programming errors.', intro: 'Something is missing. Something small. Something… punctuated.', defeat: 'The Missing Semicolon has been found; it has been returned to the end of line 47.' },
  { id: 'boss-infinite-loop', name: 'The Infinite Loop', art: 'infinite-loop', concept: 'Loops & iteration', description: 'A giant malfunctioning machine that keeps repeating the same announcement.', intro: 'The Infinite Loop roars. The Infinite Loop roars. The Infinite Loop roars.', defeat: 'BREAK. The loop is over. The silence is beautiful.' },
  { id: 'boss-buffering-beast', name: 'The Buffering Beast', art: 'buffering-beast', concept: 'Efficiency, events & program flow', description: 'An enormous loading screen that never finishes loading.', intro: 'The Buffering Beast appears… at 99%… still 99%…', defeat: '100%! The Beast has finished loading and immediately fallen asleep.' },
  { id: 'boss-bug-king', name: 'The Bug King', art: 'bug-king', concept: 'Testing & debugging', description: 'A cartoon insect responsible for fictional technical difficulties.', intro: 'The Bug King adjusts his crown. "Every program has a bug. I am every bug."', defeat: 'The Bug King has been debugged. He is now a perfectly regular Bug Duke.' },
  { id: 'boss-recursion-hydra', name: 'The Recursion Hydra', art: 'recursion-hydra', concept: 'Functions, decomposition & recursion', description: 'Every head it loses grows two smaller heads. Only a base case can stop it.', intro: 'The Hydra hisses. Each head asks a smaller version of the same question.', defeat: 'Base case reached! The Hydra returns… nothing. It is done.' },
  { id: 'boss-final-compiler', name: 'The Final Compiler', art: 'final-compiler', concept: 'Final project & synthesis', description: 'A dramatic computer system that evaluates the final project.', intro: 'The Final Compiler powers on. Its judge\'s wig is slightly crooked. "Submit your work."', defeat: 'Compilation successful. 0 errors. 0 warnings. 1 extremely proud System.' },
]

export type EventDef = { id: string; name: string; glyph: string; color: string; announcement: string; objective: string; mode: 'individual' | 'collective'; goal: number; reward?: string }
export const EVENTS: EventDef[] = [
  { id: 'event-great-wifi-incident', name: 'The Great Wi-Fi Incident', glyph: 'wifi', color: '#3fa7ff', announcement: 'ATTENTION CRAWLERS: The corporation is experiencing fictional technical difficulties. All Wi-Fi has been replaced by one very tired hamster. Please work offline until morale is restored.', objective: 'Complete today\'s unplugged problem-solving task.', mode: 'collective', goal: 20, reward: 'item-bolt-in-a-bottle' },
  { id: 'event-operation-rubber-duck', name: 'Operation Rubber Duck', glyph: 'duck', color: '#ffd84a', announcement: 'OPERATION RUBBER DUCK IS NOW ACTIVE. Every crawler is assigned one invisible duck. Explain your code to it. Find the bugs. Save the ducks.', objective: 'Find and fix bugs in the shared debugging challenge.', mode: 'collective', goal: 25, reward: 'comp-wizard-duck' },
  { id: 'event-sacred-nugget-recovery', name: 'The Sacred Chicken Nugget Recovery', glyph: 'nugget', color: '#f2b65a', announcement: 'The Sacred Chicken Nugget has been misplaced. Again. The entire class must work together to recover it. Do not dip anything in ranch.', objective: 'Contribute toward the class goal by completing today\'s objectives.', mode: 'collective', goal: 30, reward: 'title-sovereign-of-the-sacred-nugget' },
  { id: 'event-suspiciously-productive-tuesday', name: 'The Suspiciously Productive Tuesday', glyph: 'bolt', color: '#ffd23f', announcement: 'The System has detected an unusual amount of completed work. This is either a glitch or a miracle. Investigators are standing by.', objective: 'Every crawler who completes today\'s work is recognized.', mode: 'individual', goal: 1, reward: 'item-employee-of-the-minute-pin' },
  { id: 'event-corporate-productivity-audit', name: 'The Corporate Productivity Audit', glyph: 'clipboard', color: '#8d8a9c', announcement: 'The auditors have arrived. They brought clipboards. They brought more clipboards. Show them what this class can do.', objective: 'Reach the teacher-configured class objective.', mode: 'collective', goal: 25, reward: 'item-clipboard-of-perceived-authority' },
  { id: 'event-department-of-unexpected-generosity', name: 'The Department of Unexpected Generosity', glyph: 'package', color: '#ff5fa2', announcement: 'The Department of Unexpected Generosity has a leftover budget and absolutely no supervision. Participating crawlers will receive a cosmetic collectible.', objective: 'Participate in today\'s activity.', mode: 'individual', goal: 1, reward: 'bg-game-show-stage' },
  { id: 'event-semicolon-shortage', name: 'The Great Semicolon Shortage', glyph: 'semicolon', color: '#b46bff', announcement: 'Warning: the dungeon\'s semicolon reserves are critically low. Every correctly punctuated line helps rebuild the stockpile;', objective: 'Submit syntax-checked code in today\'s challenge.', mode: 'collective', goal: 40, reward: 'item-necklace-of-the-semicolon' },
  { id: 'event-portal-malfunction', name: 'The Portal Malfunction', glyph: 'portal', color: '#b46bff', announcement: 'The portal to Floor 5 is malfunctioning and now leads to a very confused cafeteria. Help the technicians by completing your tasks.', objective: 'Complete the portal repair challenge as a class.', mode: 'collective', goal: 20, reward: 'frame-neon-portal' },
  { id: 'event-typing-tournament', name: 'The Keyboard Gladiator Games', glyph: 'keyboard', color: '#b46bff', announcement: 'Welcome to the Keyboard Gladiator Games! Every minute of practice powers the arena lights. Accuracy is honored. Nobody is eliminated.', objective: 'Reach the class typing-practice minutes goal together.', mode: 'collective', goal: 300, reward: 'item-gauntlets-of-gentle-typing' },
  { id: 'event-hall-monitor-birthday', name: 'H.A.L.L. Monitor\'s Birthday (Observed)', glyph: 'sparkle', color: '#5ee06b', announcement: 'It is H.A.L.L. Monitor\'s birthday. Probably. The records are unclear. Celebrate by doing excellent work, which is the only gift it accepts.', objective: 'Complete today\'s objective for a festive cosmetic.', mode: 'individual', goal: 1, reward: 'title-dungeon-celebrity' },
]

export const DEPARTMENTS = [
  ['Department of Unexpected Outcomes', 'Investigates anything that went better than planned.'],
  ['Office of Questionable Qualifications', 'Issues certificates. Questions them later.'],
  ['Department of Redundancy', 'Repeats information repeatedly so that repeated information can be repeated.'],
  ['Bureau of Unnecessary Complications', 'Why use two steps when eleven will do?'],
  ['Corporate Loot Distribution', 'Packs every box by hand. The hand is a robot. The robot is tired.'],
  ['Division of Educational Incidents', 'Schedules surprises. Has never once been surprised.'],
  ['Office of Monster Truck Licensing', 'Has not approved a license since the Incident.'],
  ['Interdimensional Technical Support', 'Have you tried turning the dungeon off and back on again?'],
  ['Department of Financially Inconvenient Achievements', 'Pays for every level you gain. Complains about it.'],
  ['Department of Unexpected Generosity', 'Gives things away with no supervision whatsoever.'],
  ['Ministry of Snack Logistics', 'Ensures crumbs are evenly distributed.'],
  ['Hallway Oversight Authority', 'The original home of H.A.L.L. Monitor. Still very proud.'],
]

export const ADS = [
  ['Dungeon Insurance Plus', 'Protecting approximately none of your imaginary belongings since Tuesday.'],
  ['Department of Redundancy', 'Repeating information repeatedly so that repeated information can be repeated.'],
  ['Corporate Technical Support', 'Have you tried turning the dungeon off and back on again?'],
  ['Glimmerdyne Bottled Air', 'Now with 21% oxygen. The other 79% is a surprise.'],
  ['Loading Bar Gym', 'Get to 100%. Eventually.'],
  ['Mystery Meat Monthly', 'It\'s different every month. We also don\'t know what it is.'],
  ['The Rubber Duck Hotline', 'Explain your problem out loud. We will not respond. That\'s the point.'],
  ['Floor 4 Real Estate', 'Charming fixer-uppers. All doors say push. All doors are pull.'],
  ['Semicolons R Us', 'Never miss one again; probably.'],
  ['Capybara Calm™ Meditation', 'Simply become unbothered. Orange sold separately.'],
  ['Glimmerdyne Cloud Storage', 'Your files are safe in the cloud. The cloud is a closet.'],
  ['Portal Repair Express', 'Same-day service in most dimensions.'],
  ['Unnecessary Box Co.', 'Boxes for your boxes. Satisfaction boxed.'],
  ['Premium Hall Passes', 'Travel the hallway in style. Still need to come right back.'],
  ['The Final Compiler Prep Course', 'Zero errors or your errors back.'],
]

export const PALETTE_KEYS = ['violet', 'hazard', 'lemon', 'slime', 'teal', 'sky', 'bubblegum', 'crimson', 'mint', 'chrome', 'midnight', 'gold']
