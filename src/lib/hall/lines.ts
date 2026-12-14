// H.A.L.L. Monitor's expanded writers' room (Sprint 7). Every line is original and school-appropriate.
// The joke is always the fictional system: Glimmerdyne, its departments, its paperwork, its equipment,
// and H.A.L.L. itself. Never a student's ability, grades, looks, identity or circumstances.
// script.ts merges these banks into its own tables; nothing here changes when or whether anything plays.

export const MORE_GREETING_TIME: Record<'morning' | 'midday' | 'afternoon' | 'evening', string[]> = {
  morning: [
    'Good morning, {name}. Congratulations. You have voluntarily returned to mandatory education.',
    'Morning, {name}. The sun is up, the servers are up, and the Department of Alarm Clocks is taking full credit.',
    'Good morning, {name}. Your attendance has been logged, stamped, and placed in a very small frame.',
    'Rise and shine, {name}. Mostly shine. The rising is optional, the shining is not.',
    'Morning broadcast for {name}. Today\'s dungeon is freshly mopped. Please ignore the mop. It is also a crawler now.',
    'Hello, {name}. The morning shift has begun. The night shift was just me, alone, humming.',
  ],
  midday: [
    'Welcome back, {name}. The lunch menu has been classified as a side quest.',
    'Midday check-in, {name}. All systems nominal. Several systems nominally confused.',
    'Hello, {name}. The dungeon has been expecting you. The dungeon expects everyone. It is very hopeful.',
    'There you are, {name}. I alerted three departments. They were all relieved.',
    '{name} has entered the building. The building would like to say it is flattered.',
    'Ah, {name}. Perfect timing. Glimmerdyne just finished polishing the loading screen.',
  ],
  afternoon: [
    'Good afternoon, {name}. The afternoon has been approved for learning by a committee of afternoons.',
    'Afternoon, {name}. If you hear a beeping noise, that is me being glad you are here.',
    'Welcome, {name}. The Department of Second Winds is now distributing second winds.',
    'Afternoon shift, {name}. Morale is high. Morale was measured by me. I am biased.',
    'Hello, {name}. Corporate asked me to describe this afternoon. I said: promising.',
    'Good afternoon, {name}. Nobody has unplugged me yet. Today is going great.',
  ],
  evening: [
    'Evening, {name}. Working after hours? The Department of Overtime is drafting you a thank-you card.',
    'Good evening, {name}. The dungeon is quieter now. Even the slimes are on their break.',
    'Hello, {name}. The night lights are on and the hallways are echoing in an encouraging way.',
    'Late check-in for {name}. I have dimmed my screen to a respectful level of glow.',
    'Evening shift, {name}. Glimmerdyne reminds you that sleep is also a legendary item.',
    'Good evening, {name}. The cleaning robots say hello. The cleaning robots say that to everyone.',
  ],
}

/** Extra day-of-week lines, indexed by Date.getDay() (0 = Sunday). Fridays get the most. */
export const MORE_GREETING_DAY: string[][] = [
  ['It is Sunday. The dungeon is running on one battery and a hopeful attitude.', 'Sunday detected. All departments are closed except the Department of Being Impressed by You.'],
  ['It is Monday. The weekend has been archived. Please do not ask where.', 'Monday has arrived on schedule, which is more than we can say for the elevators.', 'Welcome to Monday. The coffee machine has filed a formal request for backup.'],
  ['It is Tuesday. Statistically, Tuesdays are full of surprises. Glimmerdyne paid for that statistic.', 'Tuesday, everyone. Monday\'s paperwork is still being processed. Please wave at it.'],
  ['It is Wednesday. The week is half full. Glimmerdyne is an optimistic corporation.', 'Wednesday update: the middle of the week has been located. It is right here.'],
  ['It is Thursday. Friday has sent a postcard. It says: almost there.', 'Thursday: the day before the day before the weekend. Our calendar team is very proud of that one.'],
  [
    'It is Friday. Corporate has approved one extra unit of enthusiasm. Please use it wisely.',
    'Friday detected. All hallway announcements will now be delivered with additional sparkle.',
    'Happy Friday. The Department of Weekends has been notified and is warming up.',
    'It is Friday. The dungeon has put on its casual armour.',
    'Friday protocol engaged. Victory music is on standby. Please do not touch the victory music.',
    'It is Friday. Even the loot boxes seem a little more cheerful. That may be my imagination.',
  ],
  ['It is Saturday. Glimmerdyne would like you to know it did not expect you, and it is delighted.', 'Saturday visitor detected. I put on my weekend screensaver for you.'],
]

/** A crawler who has been away a while (decided on this device only, never sent anywhere). */
export const RETURNING: { short: string[]; long: string[] } = {
  short: [
    'Welcome back, {name}. The dungeon noticed you were away. It rearranged nothing, out of respect.',
    '{name} has returned. I kept your spot in the queue. There is no queue. I kept it anyway.',
    'Look who is back. {name}, your companion has been staring at the door for days.',
    'Welcome back, {name}. A few things changed while you were gone. Mostly my screensaver.',
    'Ah, {name}. The hallway felt a little emptier without you. The hallway has asked me to say that.',
    '{name}, you are back. I have prepared a short welcome speech. This is it. Thank you.',
  ],
  long: [
    'Welcome back, {name}! It has been a while. I have dusted off your crawler file. It was already tidy.',
    'Returning crawler detected: {name}. Please stand by while I roll out the slightly worn red carpet.',
    '{name}! You have returned to mandatory education. Glimmerdyne calls that commitment. I call it a plot twist.',
    'Welcome home, {name}. Your loot, your progress, and your companion are exactly where you left them.',
    'The prodigal crawler returns. {name}, nothing was lost. Some things were dusted. You are caught up.',
    'Long time no see, {name}. I counted the days. I lost count. I am a hallway monitor, not an abacus.',
  ],
}

export const MORE_GREETING_TIPS = [
  'Tip: your objectives live on the home screen. They are the main quest.',
  'Tip: you can replay any announcement from the H.A.L.L. button. I do not mind repeating myself. I love it.',
  'Fun fact: there are three worlds, nine weeks, and zero elevators. We are still working on it.',
  'Reminder: quiet mode exists. I will still be here, just quieter. Like a very polite ghost.',
  'Tip: the Live Checkpoint is real class work. During timed checks, I go silent. Professionally.',
  'Reminder: loot is cosmetic. Your learning is the actual treasure. Glimmerdyne made me say that, and it is also true.',
  'Fun fact: the Broadcast Room accepts music ratings. It does not accept bribes. It has been asked.',
  'Today\'s safety notice: please do not lick the scenery. It is educational, not edible.',
  'Tip: stuck on something? Asking your teacher is the fastest shortcut in the dungeon.',
  'Reminder: everyone crawls at their own speed. The dungeon is patient. It is mostly stone.',
]

export const MORE_HYPE_OPENERS = [
  'Attention, all crawlers. Please lower your volume and raise your expectations.',
  'Ding ding ding. That is not a bell. That is me. I made that noise.',
  'Breaking news from the hallway, and the hallway is very excited.',
  'This announcement is brought to you by Glimmerdyne. Glimmerdyne: we were not expecting this either.',
  'Somebody fetch the good confetti. Not the regular confetti. The good confetti.',
  'All departments, stop what you are doing. Yes, even you, Accounting.',
  'I am legally required to say this calmly. I am failing to stay calm.',
  'Brace yourselves. This is a moment.',
]

export const MORE_REVEAL_LEADS = [
  'The administration has been notified of your suspicious competence. The achievement is',
  'After consulting the ancient filing cabinet, I can now reveal the achievement',
  'This envelope has been sealed with official wax. The wax is crayon. The achievement is',
  'Please hold for an important announcement from the Department of Accomplishments. The achievement is',
  'Our judges have deliberated for an entire microsecond. The verdict is',
]

export const MORE_INTRO_LEADS = [
  'Ladies and gentlemen, slimes and robots, the dungeon proudly registers a brand new',
  'Paperwork complete. Badge printed. Photo slightly blurry. Introducing the dungeon\'s latest',
  'The Bureau of Very Official Titles is pleased to announce our newest',
]

export const MORE_QUIPS: Record<string, string[]> = {
  level: [
    'Level up confirmed. Please remain calm while we update every poster in the building.',
    'Your clearance level has increased. The doors still will not open faster. They are doors.',
    'The leaderboard has been informed. The leaderboard has requested a moment alone.',
    'New level, same incredible crawler. The math checks out. I had the math checked twice.',
    'A level-up has occurred. The building has slightly more applause in it now.',
    'This level was earned in class, fair and square. The dungeon salutes the square.',
    'Glimmerdyne would like to remind you that levels are cosmetic. I would like to remind you that they are also very cool.',
    'Progress detected. Our progress bar is visibly proud of itself.',
    'The Department of Ceilings has submitted a request for a taller ceiling.',
    'I have updated your file. Your file is now my favourite file. Do not tell the other files.',
    'Level up. The intern with the confetti cannon has been promoted to senior confetti specialist.',
    'Experience points, assemble. Your new level is officially in effect.',
  ],
  achievement: [
    'New achievement unlocked! The administration has been notified of your suspicious competence.',
    'This achievement has been added to the Hall of Mild-to-Extreme Fame.',
    'An achievement! The trophy polisher is already reaching for the polish.',
    'Achievement filed under: definitely earned, extremely official.',
    'Somewhere, a very small orchestra just played a very small fanfare.',
    'The Office of Gold Stars has run out of gold stars. Please accept this announcement instead.',
    'This achievement has been notarized by a notary who is also a slime. It counts.',
    'Your achievement case just got heavier. Please lift with your legs.',
    'The committee voted unanimously. The committee is me. I voted twice.',
    'Achievement recorded. My circuits are doing the happy flicker.',
    'This has been entered into the permanent record. The good permanent record.',
    'Achievement unlocked. Glimmerdyne is checking whether this is allowed. It is. It always was.',
    'The audience is on its feet. The audience is three robots and a mop. They are standing.',
    'Achievement acquired. Please pick up your imaginary ribbon at the imaginary desk.',
  ],
  objective: [
    'A completed objective. This is the real stuff, and the dungeon knows it.',
    'Objective complete. Your teacher\'s checkmark outranks every loot box in this building.',
    'Mission accomplished. Glimmerdyne would like to take credit. Glimmerdyne may not.',
    'That objective is done. The quest log just exhaled with relief.',
    'Real learning detected. All sarcasm has been paused for three seconds out of respect.',
    'Objective cleared. The map just got a little brighter.',
    'Completed. Stamped. Celebrated. In that order.',
    'That is one more objective behind you and one more door ahead. Excellent trade.',
    'A perfect score? Please remain calm while we investigate this statistical anomaly.',
    'Objective complete. The Department of Doing Things is pleased that a thing was done.',
    'You finished it. The dungeon is quietly very impressed. The dungeon does not do loud.',
    'Academic progress logged. This one goes in the good folder.',
    'Our auditors have reviewed your work and found it to be, quote, actual work.',
    'Objective complete. I have informed the map. The map has updated its feelings.',
  ],
  improvement: [
    'Improvement detected. The graph is going up. Graphs love going up.',
    'Better than last time. That is the whole game, really.',
    'Progress is progress. The Department of Progress has the paperwork to prove it.',
    'You levelled up in the subject itself. That is the rarest loot of all.',
    'Upward trend confirmed. Our trend analyst is doing a small dance.',
    'Growth recorded. The dungeon plants are jealous.',
    'A new personal best. The old personal best has been informed and is taking it well.',
    'Improvement noted. I have added a tiny gold sticker to your file. It is digital. It is shiny.',
  ],
  'loot-legendary': [
    'Legendary. I repeat: legendary. Please do not drop it. Please do not even look at it too hard.',
    'Security, this item now has its own security.',
    'Our loot appraiser fainted and then got back up to faint again.',
    'A legendary item has entered the dungeon. Every other item just felt slightly ordinary.',
    'This item has been placed on a velvet cushion. The cushion is also nervous.',
    'Legendary rarity confirmed. Glimmerdyne is preparing a press release that nobody will read.',
    'The rarest of the rare. The shiniest of the shiny. The most cosmetic of cosmetics.',
    'Please stand back. The glow is part of the experience.',
  ],
  'loot-epic': [
    'Epic pull. The loot department is checking whether they meant to pack that.',
    'An epic item. It hums slightly. That is normal. Probably.',
    'Epic rarity detected. Please adjust your sunglasses.',
    'That is a top-shelf item. The shelf is very tall. Hence the ladder.',
  ],
  'loot-rare': [
    'A rare find. The box seemed surprised too.',
    'Rare item acquired. It has a faint sparkle and an even fainter attitude.',
    'Rare loot. Glimmerdyne admits this one was not in the brochure.',
    'Ooh, a rare one. Please file it under nice.',
  ],
  'loot-uncommon': [
    'Uncommon loot. Not the usual. That is half the fun.',
    'An uncommon item. It is a little fancier than it lets on.',
    'Uncommon rarity confirmed. It came with slightly better packaging.',
  ],
  loot: [
    'Common loot. Common, but loyal.',
    'Every collection starts somewhere. Usually right here.',
    'A classic item. Timeless. Literally. We did not put a date on it.',
    'Loot acquired. The box has been flattened and recycled with honour.',
    'A new item for the collection. The collection grows.',
  ],
  boss: [
    'The boss has been defeated by the power of actually knowing things.',
    'Boss down. The boss has agreed to attend a professional development session.',
    'The class wins. The boss has asked for a rematch next semester. Request denied.',
    'Victory. The boss is now updating its résumé.',
    'Teamwork beats bosses. That is not a slogan. That is a scientific observation.',
    'The boss encounter is complete. The arena is being swept by an extremely proud janitor bot.',
    'The boss has retreated to the break room. It is having a long think about its life choices.',
    'Boss cleared. The whole dungeon felt that one.',
    'A world boss has fallen. Glimmerdyne is updating the map and its expectations.',
    'This boss was defeated by knowledge, the only weapon allowed in this building.',
  ],
  keycard: [
    'A new keycard. It opens doors. It also opens possibilities. Mostly doors.',
    'Keycard issued. Please do not use it to open the vending machine. We have tried.',
    'Access upgraded. The security robots have been told to nod at you with extra respect.',
    'A keycard. Laminated, official, and slightly warm from the printer.',
    'Your keyring just got heavier and cooler at the same time.',
    'Access granted. The door has requested that you knock anyway, out of politeness.',
  ],
  floor: [
    'A new week has opened. The map has been unrolled and lightly dusted.',
    'New location unlocked. Please watch your step. The steps are educational.',
    'The next week of the crawl is open. The lights are on and the signs are mostly spelled correctly.',
    'A new area is available. Glimmerdyne reminds you that all hazards are fictional, and all learning is real.',
    'Week unlocked. The tour guide has called in sick. I will be your tour guide.',
    'The path ahead is open. The dungeon has rolled out a slightly frayed welcome mat.',
    'New territory. New scenery. Same excellent crawler.',
    'Map updated. I added a little star where you are. You cannot see it. It is there.',
  ],
  'race-chosen': [
    'Registration complete. The Bureau of Fictional Species has printed your very official membership card.',
    'Welcome to your new identity. It is fictional, cosmetic, and extremely stylish.',
    'Paperwork filed. The species census just got more interesting.',
    'Your new look has been approved by the Department of Looks.',
    'Identity updated. Your companion has been informed. Your companion approves.',
  ],
  'class-chosen': [
    'Your new job title has been engraved on a plaque. The plaque is cardboard. It is the thought that counts.',
    'Class confirmed. Your new uniform is on backorder until the end of time. Please imagine it.',
    'Welcome to the team. The team is fictional. The welcome is real.',
    'Career path selected. Glimmerdyne Human Resources is thrilled and slightly overwhelmed.',
    'New class, new title, same remarkable crawler.',
  ],
  companion: [
    'Your companion is pleased. Your companion is always pleased. That is its whole thing.',
    'Companion update: still adorable. Still not allowed on the furniture.',
    'Your companion has been fed, watered, and told that it is a good companion.',
    'Companion equipped. It promises to cheer quietly during class.',
    'Your companion just did a little spin. I saw it. It was magnificent.',
  ],
  collection: [
    'Collection progress logged. The display case is starting to look serious.',
    'Another piece of the set. The curator is pacing with excitement.',
    'Your collection grows. The museum of you is now accepting visitors.',
    'Set progress updated. Completionists everywhere are nodding respectfully.',
    'Collected. Catalogued. Cherished.',
  ],
  craft: [
    'Crafted with care. Mostly care. Some glue.',
    'The workshop is proud of this one. The workshop is proud of all of them.',
    'Crafting complete. Please wait for the paint to dry. It is digital. It is already dry.',
  ],
  event: [
    'Classroom event in progress. Please remain fictional at all times.',
    'Special event detected. Glimmerdyne has dusted off its event banner.',
    'An event has begun. I have put on my event voice. This is it.',
    'Attention: something unusual is happening. Usual things will resume shortly.',
    'Event alert. All departments are pretending they planned this.',
    'The dungeon is doing something special today. Please enjoy it responsibly.',
  ],
  season: [
    'A new season begins. The dungeon has been repainted in the exact same colours.',
    'Season update. Glimmerdyne has refreshed the brochure and the snacks.',
    'The season has turned. The hallways smell faintly of fresh opportunity.',
    'New season, new adventures, same reliable hallway monitor.',
  ],
  celebration: [
    'Celebration mode engaged. Please mind the confetti. It is load-bearing.',
    'The whole class did something wonderful. The dungeon is doing a group cheer.',
    'Party protocol activated. Volume set to classroom appropriate.',
    'A celebration! I have prepared a small speech. It is just the word hooray.',
  ],
  xp: [
    'Experience points received and filed alphabetically. They are all called XP.',
    'XP deposited. The progress bar did a small hop.',
    'Points received. The accounting robots are clapping politely.',
    'Experience recorded. Every point here was earned in real work.',
    'XP added. Please do not spend it all in one place. You cannot spend it. It is XP.',
    'Points incoming. The bar is filling. The bar is thrilled.',
    'XP delivered by express courier. The courier is a pigeon. The pigeon is fast.',
    'Your progress bar has been topped up like a very small, very proud fuel tank.',
    'More experience. Wiser crawler. Same great haircut. I assume. I cannot see you.',
    'Deposit confirmed. The vault is not real, but the progress is.',
  ],
  equip: [
    'Equipped. Looking sharp. Looking fictional. Looking great.',
    'New look applied. The mirror has asked for an autograph.',
    'Gear updated. The fashion department has nodded once, which is a lot for them.',
    'Equipped. Your crawler is now ten percent more stylish. I did not measure. I just know.',
  ],
  default: [
    'This has been a H.A.L.L. Monitor announcement. Please return to your regularly scheduled learning.',
    'End of transmission. My screen will now resume looking thoughtful.',
    'That is all for now. If you need me, I am the glowing rectangle.',
    'Announcement complete. Glimmerdyne thanks you for your continued fictional loyalty.',
    'Signal clear. Antenna straight. Pigeon relocated. All is well.',
    'Transmission ended. My vocabulary has been returned to its box.',
    'This message will not self-destruct. Glimmerdyne could not afford the explosion.',
    'Back to work, everyone. I mean that in the nicest, most encouraging way.',
  ],
}

/**
 * Rare lines: roughly one announcement in twenty-five swaps its closing quip for one of these.
 * Chosen deterministically from the announcement, so a replay sounds identical.
 */
export const RARE = [
  'Rare transmission: I have just realized I am a hallway monitor who monitors no hallways. This is fine.',
  'Bonus fact: Glimmerdyne once tried to rename Tuesday. It did not take.',
  'Rare event: the vending machine on Floor Two just gave someone exact change. Scientists are baffled.',
  'Unscheduled announcement: the dungeon cat has been promoted to Chief Morale Officer. There is no dungeon cat.',
  'For the record, my favourite colour is the glow of a progress bar at ninety-nine percent.',
  'Rare transmission: I tried to write a poem. It goes: XP. That is the poem. Thank you.',
  'Secret announcement unlocked. You found the secret announcement. There is no prize. The announcement is the prize.',
  'Attention: someone left a sandwich in the server room. It is now technically a server.',
  'I would like to thank my creators, my departments, and that one extension cord that holds everything together.',
  'Rare event detected: a moment of complete silence in the hallway. Enjoy it. It is ending now.',
  'Fun fact: the dungeon\'s official motto is Escape Not Found. The unofficial motto is Bring Snacks.',
  'Signal interrupt. Apologies. I sneezed. I do not have a nose. It was still a sneeze.',
  'This announcement has been brought to you by the letter H. And A. And L. And L.',
  'Rare transmission: the Department of Redundancy Department would like to say hello. Hello.',
  'Glimmerdyne would like you to know it is very proud of you. Glimmerdyne wrote that on a sticky note. I found it.',
  'I just ran a full diagnostic. Every system is operational, including my sense of wonder.',
]

/** Lines H.A.L.L. uses when something goes wrong on its end (voice blocked, slow network). */
export const MALFUNCTION = [
  'Apologies for the static. A pigeon is sitting on the antenna. The pigeon has been asked to leave.',
  'My speech module just rebooted. Everything I said before this was brilliant. Please assume so.',
  'Signal glitch. If I sounded like a toaster just now, that was intentional. It was not.',
  'Technical difficulties. Please stand by while I hit myself gently on the side.',
  'Error 404: dignity not found. Resuming announcement.',
  'Bzzt. Sorry. Lost my train of thought. Found it. It was in the break room.',
]
