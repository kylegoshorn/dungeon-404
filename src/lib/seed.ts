// Seeds the content library and a fully fictional demonstration environment.
// No real student data is ever used: names are generated from fictional word lists.
import { scryptSync, randomBytes } from 'node:crypto'
import type { Db, Queryable } from './db.ts'
import { j, LOCKS } from './db.ts'
import { seedCurriculum } from './cfu/curriculum.ts'
import { libraryRows } from './content/library.ts'
import { ensureBellAchievements } from './bell-work/recognition.ts'
import { DEFAULT_CONFIG, levelFromXp } from './game/config.ts'
import { FLOORS } from './content/world.ts'
import { DEFAULT_OWNED } from './game/engine.ts'
import { assertDemoDatabase } from './production.ts'

export function hashSecret(secret: string) {
  const salt = randomBytes(16)
  const hash = scryptSync(secret, salt, 32, { N: 16384, r: 8, p: 1 })
  return `scrypt$16384$${salt.toString('base64')}$${hash.toString('base64')}`
}

// Deterministic PRNG so demo data is stable across resets.
function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 }
}

const FIRST = ['Avery', 'Blake', 'Cameron', 'Dakota', 'Emerson', 'Finley', 'Gray', 'Harper', 'Indigo', 'Jordan', 'Kai', 'Lennox', 'Morgan', 'Noel', 'Oakley', 'Parker', 'Quinn', 'Reese', 'Sage', 'Tatum', 'Umber', 'Vale', 'Wren', 'Xen', 'Yael', 'Zephyr', 'Arden', 'Briar', 'Cove', 'Darby', 'Ellis', 'Fable', 'Gale', 'Hollis', 'Ira', 'Juno', 'Kit', 'Lark', 'Marlow', 'Nova', 'Orion', 'Pax', 'Rowan', 'Sky', 'Tennyson', 'Wynn', 'Ash', 'Bellamy', 'Corin', 'Dune']
const LAST = ['Quasar', 'Bramblewick', 'Cogsworth', 'Dimmersby', 'Fizzlebottom', 'Gearhart', 'Hollowell', 'Ironquill', 'Jumbleton', 'Kettlecrank', 'Lumen', 'Moonwhistle', 'Nimbleford', 'Oddsworth', 'Pixelridge', 'Quibble', 'Rustbucket', 'Sprocketson', 'Tinkerfield', 'Updraft', 'Voltaire', 'Widget', 'Yarrowby', 'Zipline', 'Crumbleton', 'Fluxworth', 'Glimmer', 'Spindlewood', 'Thistledown', 'Wobblesworth']
const TAG_A = ['Turbo', 'Pixel', 'Byte', 'Quantum', 'Captain', 'Sneaky', 'Cosmic', 'Glitch', 'Neon', 'Rocket', 'Mega', 'Tiny', 'Mighty', 'Sir', 'Lady', 'Dr', 'Agent', 'Hyper', 'Lunar', 'Waffle', 'Nacho', 'Static', 'Echo', 'Laser', 'Shadow', 'Frosty', 'Atomic', 'Jelly', 'Comet', 'Bonus']
const TAG_B = ['Goose', 'Toast', 'Duck', 'Wizard', 'Potato', 'Ninja', 'Llama', 'Panda', 'Taco', 'Comet', 'Gecko', 'Badger', 'Otter', 'Moose', 'Noodle', 'Falcon', 'Pickle', 'Yeti', 'Muffin', 'Sloth', 'Raptor', 'Squid', 'Bean', 'Gizmo', 'Beetle', 'Koala', 'Walrus', 'Biscuit', 'Hamster', 'Pretzel']

const OBJECTIVES: Record<string, [string, string, string][][]> = {
  '6th': [
    [['Chromebook Boot Camp', 'Mini-challenge', 'Equipment Orientation'], ['Course Expectations Check', 'Quiz', 'Corporate Evaluation 1'], ['Bell work: Week 1', 'Bell work', 'Daily Briefing']],
    [['Intro to HTML: First Page', 'Mini-challenge', 'Side Quest: First Tags'], ['Account & Password Safety', 'Mini-challenge', 'Side Quest: Lock It Down'], ['Typing practice: 15 minutes this week', 'Typing practice', 'Keyboard Training']],
    [['Mini HTML Webpage', 'Project', 'Boss Prep: The Committee'], ['Using Images', 'Mini-challenge', 'Side Quest: Picture This'], ['HTML Basics Quiz', 'Quiz', 'Corporate Evaluation 2']],
    [['Styling Elements with CSS', 'Mini-challenge', 'Side Quest: Paint the Walls'], ['CSS Classes', 'Mini-challenge', 'Side Quest: Class Act'], ['Find the Missing Semicolon (CSS debug)', 'Mini-challenge', 'Side Quest: Punctuation Patrol']],
    [['One-Page Personal Webpage', 'Project', 'Boss Encounter: The Loop'], ['Linking Pages', 'Mini-challenge', 'Side Quest: Portal Links'], ['Web Dev Checkpoint Quiz', 'Quiz', 'Corporate Evaluation 3']],
    [['Website for a Purpose: Plan', 'Mini-challenge', 'Side Quest: Blueprint'], ['Website for a Purpose', 'Project', 'Boss Encounter: The Beast'], ['Typing practice: 15 minutes this week', 'Typing practice', 'Keyboard Training']],
    [['Design Mode in App Lab', 'Mini-challenge', 'Side Quest: Screen Design'], ['Events in App Lab', 'Mini-challenge', 'Side Quest: Button Logic'], ['App Design Quiz', 'Quiz', 'Corporate Evaluation 4']],
    [['App Prototype', 'Project', 'Boss Prep: The Hydra'], ['User Testing Feedback', 'Mini-challenge', 'Side Quest: Beta Testers']],
    [['App Design: Finish + Submit', 'Project', 'Final Boss: The Compiler'], ['Gallery Walk Reflection', 'Mini-challenge', 'Side Quest: Victory Lap']],
  ],
  '7th': [
    [['Canvas/Notability Setup + About Me', 'Mini-challenge', 'Equipment Orientation'], ['Course Expectations Check', 'Quiz', 'Corporate Evaluation 1']],
    [['Hardware vs. Software Labeling', 'Mini-challenge', 'Side Quest: Spare Parts'], ['Hardware/Software/OS Quiz', 'Quiz', 'Corporate Evaluation 2'], ['Typing practice: 15 minutes this week', 'Typing practice', 'Keyboard Training']],
    [['Tech Tip Tutorial', 'Project', 'Boss Prep: The Committee'], ['Tech Tip Challenge', 'Mini-challenge', 'Side Quest: Help Desk']],
    [['Internet & Networks Notes', 'Mini-challenge', 'Side Quest: Packet Trail'], ['Internet & Networks Project', 'Project', 'Boss Encounter: The Semicolon'], ['Bell work: Week 7', 'Bell work', 'Daily Briefing']],
    [['Terms of Service Investigation', 'Mini-challenge', 'Side Quest: Fine Print'], ['Midterm Review', 'Quiz', 'Corporate Evaluation 3']],
    [['Cybersecurity Podcast', 'Project', 'Boss Encounter: The Beast'], ['Phishing Spotter Challenge', 'Mini-challenge', 'Side Quest: Spot the Bait']],
    [['AI & Society: Tradeoffs', 'Mini-challenge', 'Side Quest: Robot Ethics'], ['Prompt Engineering Challenge', 'Mini-challenge', 'Side Quest: Prompt Craft']],
    [['AI Impact Presentation', 'Project', 'Boss Prep: The Hydra'], ['Unit Quiz: AI', 'Quiz', 'Corporate Evaluation 4']],
    [['Final Exam', 'Quiz', 'Final Boss: The Compiler'], ['Portfolio Reflection', 'Mini-challenge', 'Side Quest: Victory Lap']],
  ],
  '8th': [
    [['Computational Thinking + Designing Algorithms', 'Mini-challenge', 'Equipment Orientation'], ['Course Expectations Check', 'Quiz', 'Corporate Evaluation 1']],
    [['Working with Objects', 'Mini-challenge', 'Side Quest: Object Lesson'], ['Typing practice: 15 minutes this week', 'Typing practice', 'Keyboard Training']],
    [['Functions', 'Mini-challenge', 'Side Quest: Function Junction'], ['Two-Way Selection (if/else)', 'Mini-challenge', 'Side Quest: Decision Desk'], ['Conditionals Quiz', 'Quiz', 'Corporate Evaluation 2']],
    [['Debug the Broken Program', 'Mini-challenge', 'Side Quest: Punctuation Patrol'], ['Pixels of Me', 'Project', 'Boss Encounter: The Semicolon']],
    [['Introduction to Loops', 'Mini-challenge', 'Side Quest: Round and Round'], ['Loop Art Project', 'Project', 'Boss Encounter: The Loop'], ['Loops Quiz', 'Quiz', 'Corporate Evaluation 3']],
    [['Welcome to Spreadsheets', 'Mini-challenge', 'Side Quest: Cell Block'], ['Foundations of Data + Charts', 'Mini-challenge', 'Side Quest: Chart Course']],
    [['Index Fund Project', 'Project', 'Boss Encounter: The Bug King'], ['Data Intercept Survey', 'Mini-challenge', 'Side Quest: Data Heist']],
    [['Responsible Data Plan', 'Mini-challenge', 'Side Quest: Data Ethics'], ['Data Unit Quiz', 'Quiz', 'Corporate Evaluation 4']],
    [['Shared 8th-Grade Data Project', 'Project', 'Final Boss: The Compiler'], ['Project Reflection', 'Mini-challenge', 'Side Quest: Victory Lap']],
  ],
}

export async function seedContent(q: Queryable) {
  for (const r of libraryRows()) {
    await q.query(`insert into content(id, kind, name, rarity, slot, description, data, status, origin, sort_order, published_at)
      values ($1,$2,$3,$4,$5,$6,$7::jsonb,'published','library',$8, now()) on conflict (id) do nothing`,
    [r.id, r.kind, r.name, r.rarity, r.slot, r.description, j(r.data), r.sort_order])
  }
  await ensureBellAchievements(q)
}

/**
 * Seed the library + fictional demo environment exactly once. Safe to call repeatedly and from
 * concurrent instances: the advisory lock makes latecomers wait, then they see it is already done.
 */
export async function ensureSeeded(db: Db) {
  return db.tx(async q => {
    await q.query('select pg_advisory_xact_lock($1)', [LOCKS.seed])
    const [row] = await q.query<{ n: number }>('select count(*)::int as n from settings')
    if (row && row.n > 0) return false
    await seedAll(q)
    return true
  })
}

/** Add library entries that are missing (never overwrites). Safe to repeat. */
export async function syncContent(db: Db) {
  return db.tx(async q => {
    await q.query('select pg_advisory_xact_lock($1)', [LOCKS.seed])
    await seedContent(q)
    await seedCurriculum(q)
  })
}

/** Tables added by later migrations; a hosted database may not have them yet. Truncated only if present. */
const OPTIONAL_TABLES = ['broadcast_ratings', 'broadcast_songs', 'broadcast_suggestions', 'weekly_xp_import_awards', 'weekly_xp_import_batches']

/** Fictional-only: refused on a production-marked database or one holding real accounts (production.ts). */
export async function wipeAll(q: Queryable) {
  await assertDemoDatabase(q, 'Wiping the database')
  const present = (await q.query<{ t: string | null }>('select to_regclass(x)::text as t from unnest($1::text[]) x', [OPTIONAL_TABLES])).map(r => r.t).filter(Boolean)
  if (present.length) await q.query(`truncate table ${present.join(', ')} restart identity cascade`)
  await q.query(`truncate table live_board_cards, live_responses, live_roster, live_xp_awards, live_correct_awards, live_questions,
    cfu_question_revisions, cfu_questions, cfu_lessons, announcements, xp_events, loot_boxes, inventory, achievements_earned, objective_progress, project_help, help_overrides,
    event_participants, classroom_events, floor_states, objectives, seating_charts, students, classrooms, seasons, sessions, login_attempts, audit_log, ai_usage, content, app_users, settings restart identity cascade`)
}

/** Fictional-only: refused on a production-marked database or one holding real accounts (production.ts). */
export async function seedAll(q: Queryable) {
  await assertDemoDatabase(q, 'Seeding the fictional demonstration environment')
  await q.query('insert into settings(id, config) values (1, $1::jsonb) on conflict (id) do update set config = excluded.config, updated_at = now()', [j(DEFAULT_CONFIG)])
  await seedContent(q)
  await seedCurriculum(q)
  await seedDemo(q)
}

async function user(q: Queryable, role: string, username: string, display: string, secret: string | null) {
  const [u] = await q.query<{ id: string }>('insert into app_users(role, username, display_name, password_hash, is_demo) values ($1,$2,$3,$4,true) returning id', [role, username, display, secret ? hashSecret(secret) : null])
  return u.id
}

export const DEMO_PASSWORDS = { admin: 'overseer-404', teacher: 'crawl-demo-404', studentCode: '4040' }

async function seedDemo(q: Queryable) {
  const rand = rng(404)
  const pickR = <T,>(a: T[]) => a[Math.floor(rand() * a.length)]
  const adminId = await user(q, 'admin', 'demo.overseer', 'The Overseer (Demo Admin)', DEMO_PASSWORDS.admin)
  const teacherId = await user(q, 'teacher', 'demo.teacher', 'Mx. Demo (Demo Teacher)', DEMO_PASSWORDS.teacher)

  await q.query(`insert into seasons(name, theme, starts_on, ends_on, status, archived_at) values ('Season 0: The Soft Launch', 'A pilot season the corporation pretends never happened.', current_date - 120, current_date - 60, 'archived', now() - interval '60 days')`)
  const [season] = await q.query<{ id: string }>(`insert into seasons(name, theme, starts_on, ends_on, status) values ('Season 1: The Educational Incident', 'Glimmerdyne has acquired the school. Nine floors. Nine bosses. One extremely dramatic hall monitor.', current_date - 30, current_date + 33, 'active') returning id`)

  const classes = [
    { name: '6th Grade · Period 5', grade: '6th', period: '5', released: 3, bosses: 2, rankings: true, celebrate: true },
    { name: '7th Grade · Period 3', grade: '7th', period: '3', released: 4, bosses: 3, rankings: false, celebrate: true },
    { name: '8th Grade · Period 1', grade: '8th', period: '1', released: 5, bosses: 4, rankings: true, celebrate: false },
  ]
  const raceRows = await q.query<{ id: string; rarity: string; data: { unlock: { type: string; level?: number } } }>(`select id, rarity, data from content where kind = 'race' order by sort_order`)
  const classRows = await q.query<{ id: string; data: { unlockLevel: number | null } }>(`select id, data from content where kind = 'class' order by sort_order`)
  const lootRows = await q.query<{ id: string; kind: string; rarity: string; slot: string | null }>(`select id, kind, rarity, slot from content where kind in ('item','companion','title','frame','background') and status = 'published'`)
  const achievements = await q.query<{ id: string; data: { trigger: { type: string } } }>(`select id, data from content where kind = 'achievement'`)
  const teacherAchievements = achievements.filter(a => a.data.trigger.type === 'teacher').map(a => a.id)
  const palettes = ['violet', 'hazard', 'lemon', 'slime', 'teal', 'sky', 'bubblegum', 'crimson', 'mint', 'chrome', 'midnight', 'gold']
  const thresholds = DEFAULT_CONFIG.levelThresholds
  const usedTags = new Set<string>()
  let nameIndex = 0

  for (const [ci, cls] of classes.entries()) {
    const [room] = await q.query<{ id: string }>('insert into classrooms(name, grade, period, campaign_grade, teacher_id, rankings_enabled, celebrations_enabled) values ($1,$2,$3,$2,$4,$5,$6) returning id', [cls.name, cls.grade, cls.period, teacherId, cls.rankings, cls.celebrate])
    // Campaign: nine floors, objectives drawn from real course topics (no student data).
    const objectiveIds: { id: string; floor: number; category: string }[] = []
    for (const f of FLOORS) {
      const released = f.number <= cls.released
      await q.query('insert into floor_states(season_id, grade, floor_number, floor_id, boss_id, released, released_at, boss_defeated_at) values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict do nothing',
        [season.id, cls.grade, f.number, f.id, f.boss, released, released ? new Date(Date.now() - (cls.released - f.number + 1) * 4 * 86400000) : null, f.number <= cls.bosses ? new Date(Date.now() - (cls.bosses - f.number + 1) * 3 * 86400000) : null])
      const list = OBJECTIVES[cls.grade][f.number - 1] ?? []
      for (const [ti, [title, category, label]] of list.entries()) {
        const [o] = await q.query<{ id: string }>(`insert into objectives(season_id, grade, floor_number, title, category, game_label, description, due_on, optional, boss_id) values ($1,$2,$3,$4,$5,$6,$7, current_date + $8::int, $9, $10) returning id`,
          [season.id, cls.grade, f.number, title, category, label, `${category} for Floor ${f.number}. Grades are recorded in Canvas.`, (f.number - cls.released) * 5 + ti, category === 'Mini-challenge' && ti === list.length - 1 && f.number % 2 === 0, category === 'Project' ? f.boss : null])
        objectiveIds.push({ id: o.id, floor: f.number, category })
      }
    }

    const studentIds: string[] = []
    for (let i = 0; i < 25; i++) {
      const real = `${FIRST[nameIndex % FIRST.length]} ${LAST[(nameIndex * 7 + ci) % LAST.length]}`
      nameIndex++
      let tag = ''
      do { tag = `${pickR(TAG_A)}${pickR(TAG_B)}${Math.floor(rand() * 90 + 10)}` } while (usedTags.has(tag.toLowerCase()) || tag.length > 20)
      usedTags.add(tag.toLowerCase())
      const uid = await user(q, 'student', tag, tag, DEMO_PASSWORDS.studentCode)
      studentIds.push(uid)
      // XP spread matching a real quarter at ~half-way (OASIS max is 1090 at quarter end).
      const profile = i === 0 ? 0 : i === 1 ? 95 : i === 2 ? 185 : Math.round(Math.pow(rand(), 0.8) * 700 + 30)
      const level = levelFromXp(profile, thresholds)
      const hasRace = level >= DEFAULT_CONFIG.raceUnlockLevel && i > 2 && rand() > 0.1
      const hasClass = level >= DEFAULT_CONFIG.classUnlockLevel && i > 2 && rand() > 0.15
      const races = raceRows.filter(r => r.data.unlock.type !== 'level' || (r.data.unlock.level ?? 99) <= level)
      const classesOk = classRows.filter(c => !c.data.unlockLevel || c.data.unlockLevel <= level)
      const keys = { copper: profile >= 250 && rand() > 0.2, jade: profile >= 450 && rand() > 0.35, crystal: profile >= 600 && rand() > 0.5 }
      await q.query(`insert into students(user_id, classroom_id, real_name, crawler_name, xp, lifetime_xp, level, copper_key, jade_key, crystal_key, race_id, class_id, palette, salvage)
        values ($1,$2,$3,$4,$5,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [uid, room.id, real, tag, profile, level, keys.copper, keys.jade, keys.crystal, hasRace ? pickR(races).id : null, hasClass ? pickR(classesOk).id : null, pickR(palettes), Math.floor(rand() * 60)])
      for (const d of DEFAULT_OWNED) await q.query('insert into inventory(student_id, content_id, source) values ($1,$2,$3) on conflict do nothing', [uid, d, 'starter'])
      // XP ledger history that sums to the profile total.
      let remaining = profile, day = 28
      const reasons = DEFAULT_CONFIG.xpReasons
      while (remaining > 0) {
        const chunk = Math.min(remaining, pickR([1, 2, 5, 10, 10, 25]))
        remaining -= chunk
        await q.query(`insert into xp_events(student_id, delta, resulting_xp, reason, category, actor_id, created_at) values ($1,$2,$3,$4,'classroom',$5, now() - make_interval(days => $6::int, mins => $7::int))`,
          [uid, chunk, profile - remaining, pickR(reasons), teacherId, Math.max(0, day), Math.floor(rand() * 400)])
        if (rand() > 0.6) day--
      }
      for (const k of ['copper', 'jade', 'crystal'] as const) if (keys[k]) await q.query(`insert into audit_log(actor_id, action, entity_type, entity_id, metadata) values ($1,'keycard.bonus','student',$2,$3::jsonb)`, [teacherId, uid, j({ key: k, season: season.id, xp: 100 })])
      // Loot: one box per level reached (opened mostly), keycard boxes, inventory.
      const owned: string[] = []
      for (let L = 2; L <= level; L++) {
        const opened = rand() > 0.25 || L < level - 1
        let result: { id: string; rarity: string } | null = null
        if (opened) {
          const r = rand(), rarity = r < 0.55 ? 'common' : r < 0.83 ? 'uncommon' : r < 0.95 ? 'rare' : r < 0.99 ? 'epic' : 'legendary'
          const pool = lootRows.filter(x => x.rarity === rarity)
          result = pickR(pool)
          if (!owned.includes(result.id)) { owned.push(result.id); await q.query('insert into inventory(student_id, content_id, source) values ($1,$2,$3) on conflict do nothing', [uid, result.id, 'box:box-standard']) }
        }
        await q.query(`insert into loot_boxes(student_id, box_id, source, source_ref, opened_at, result_content_id, result_rarity, was_duplicate) values ($1,'box-standard',$2,$3,$4,$5,$6,false)`,
          [uid, `Reached level ${L}`, `level:${season.id}:${L}`, opened ? new Date(Date.now() - (level - L) * 86400000) : null, result?.id ?? null, result?.rarity ?? null])
        if (L === 5) await q.query(`insert into loot_boxes(student_id, box_id, source, source_ref) values ($1,'box-slightly-better','Level 5 milestone',$2)`, [uid, `milestone:${season.id}:5`])
        if (L === 10) await q.query(`insert into loot_boxes(student_id, box_id, source, source_ref) values ($1,'box-corporate-appreciation','Level 10 milestone',$2)`, [uid, `milestone:${season.id}:10`])
      }
      if (keys.copper) await q.query(`insert into loot_boxes(student_id, box_id, source, source_ref) values ($1,'box-corporate-appreciation','Copper Keycard',$2)`, [uid, `keycard:${season.id}:copper`])
      // Equip a few owned things for variety.
      const equipped: Record<string, string> = { frame: 'frame-standard-issue', background: 'bg-holding-cell' }
      for (const id of owned) {
        const row = lootRows.find(x => x.id === id)!
        const slot = row.kind === 'item' ? row.slot! : row.kind
        if (!equipped[slot] || equipped[slot].startsWith('frame-standard') || equipped[slot].startsWith('bg-holding')) if (rand() > 0.3) equipped[slot] = id
      }
      await q.query('update students set equipped = $2::jsonb where user_id = $1', [uid, j(equipped)])
      // Teacher-confirmed achievements + automatic ones consistent with state.
      const autoEarned = achievements.filter(a => {
        const t = a.data.trigger as { type: string; level?: number; count?: number; key?: string }
        if (t.type === 'xp') return profile > 0
        if (t.type === 'level') return level >= (t.level ?? 99)
        if (t.type === 'race') return hasRace
        if (t.type === 'class') return hasClass
        if (t.type === 'boxes') return level - 1 >= (t.count ?? 1)
        if (t.type === 'collection') return owned.length >= (t.count ?? 1)
        if (t.type === 'keycard') return keys[t.key as 'copper']
        if (t.type === 'equip') return Object.keys(equipped).some(k => ['headwear', 'accessory', 'tool', 'artifact'].includes(k))
        if (t.type === 'companion') return !!equipped.companion
        return false
      }).map(a => a.id)
      const teacherEarned = teacherAchievements.filter(() => rand() < Math.min(0.5, profile / 1400))
      for (const a of [...autoEarned, ...teacherEarned]) await q.query('insert into achievements_earned(student_id, achievement_id, awarded_by, earned_at) values ($1,$2,$3, now() - make_interval(days => $4::int)) on conflict do nothing', [uid, a, teacherEarned.includes(a) ? teacherId : null, Math.floor(rand() * 25)])
      // Objective progress for released floors (teacher-verified sample data).
      for (const o of objectiveIds.filter(o => o.floor < cls.released || (o.floor === cls.released && rand() > 0.5))) {
        if (rand() < Math.min(0.95, 0.45 + profile / 1000)) await q.query(`insert into objective_progress(objective_id, student_id, status, verified_by) values ($1,$2,'complete',$3)`, [o.id, uid, teacherId])
      }
      // Announcement history.
      await q.query(`insert into announcements(student_id, kind, headline, body, expression, created_at) values ($1,'welcome','WELCOME, CRAWLER','Welcome to Dungeon 404. Education is mandatory. Escape not found. Please enjoy the complimentary jumpsuit.','excited', now() - interval '30 days')`, [uid])
      if (level > 1) await q.query(`insert into announcements(student_id, kind, headline, body, expression, created_at, seen_at) values ($1,'level',$2,'Congratulations! You have advanced to the next level. The accounting department has described this development as financially inconvenient.','excited', now() - interval '2 days', now() - interval '2 days')`, [uid, `LEVEL UP: LEVEL ${level}`])
    }
    // Seating chart: OASIS-style 4×8 room (26 desks) packed with this roster.
    const cells: (string | null)[] = Array(32).fill(null)
    const seats = [...Array.from({ length: 24 }, (_, k) => k), 26, 27]
    seats.forEach((seat, k) => { cells[seat] = studentIds[k] ?? null })
    await q.query('insert into seating_charts(classroom_id, row_count, col_count, cells) values ($1,4,8,$2::jsonb)', [room.id, j(cells)])
    // Project help sample data on the most recent released project.
    const project = objectiveIds.filter(o => o.category === 'Project' && o.floor <= cls.released).at(-1)
    if (project) for (const [k, sid] of studentIds.entries()) {
      const n = k % 7 === 0 ? 4 : k % 3 === 0 ? 2 : k % 5 === 0 ? 1 : 0
      for (let h = 0; h < n; h++) await q.query(`insert into project_help(student_id, objective_id, actor_id, exempt, created_at) values ($1,$2,$3,$4, now() - make_interval(hours => $5::int))`, [sid, project.id, teacherId, k === 14 && h === 3, (n - h) * 20])
    }
    // Classroom events: one active, one completed.
    const [evT] = await q.query<{ id: string; name: string; description: string; data: { objective: string; mode: string; goal: number; reward: string; glyph: string } }>(`select id, name, description, data from content where id = $1`, [['event-operation-rubber-duck', 'event-great-wifi-incident', 'event-typing-tournament'][ci]])
    const [ev] = await q.query<{ id: string }>(`insert into classroom_events(template_id, name, announcement, art, classroom_ids, objective, mode, goal, progress, reward_content_id, status, created_by, ends_at) values ($1,$2,$3,$4,array(select jsonb_array_elements_text($5::jsonb))::uuid[],$6,$7,$8,$9,$10,'active',$11, now() + interval '3 days') returning id`,
      [evT.id, evT.name, evT.description, evT.data.glyph, j([room.id]), evT.data.objective, evT.data.mode, evT.data.goal, Math.floor(evT.data.goal * 0.6), evT.data.reward, teacherId])
    for (const sid of studentIds.slice(0, 15)) await q.query('insert into event_participants(event_id, student_id, contributions) values ($1,$2,1)', [ev.id, sid])
    await q.query(`insert into announcements(classroom_id, kind, headline, body, expression, is_public) values ($1,'event',$2,$3,'alarmed',true)`, [room.id, `CLASSROOM EVENT: ${evT.name}`.toUpperCase(), evT.description])
    const [done] = await q.query<{ id: string }>(`insert into classroom_events(template_id, name, announcement, art, classroom_ids, objective, mode, goal, progress, reward_content_id, status, created_by, completed_at, starts_at) values ('event-suspiciously-productive-tuesday','The Suspiciously Productive Tuesday','The System has detected an unusual amount of completed work.','bolt',array(select jsonb_array_elements_text($1::jsonb))::uuid[],'Complete today''s work.','individual',1,20,'item-employee-of-the-minute-pin','completed',$2, now() - interval '6 days', now() - interval '7 days') returning id`, [j([room.id]), teacherId])
    for (const sid of studentIds.slice(3, 23)) {
      await q.query('insert into event_participants(event_id, student_id, contributions, rewarded_at) values ($1,$2,1, now() - interval \'6 days\')', [done.id, sid])
      await q.query(`insert into inventory(student_id, content_id, source) values ($1,'item-employee-of-the-minute-pin','event') on conflict do nothing`, [sid])
      await q.query(`insert into achievements_earned(student_id, achievement_id) values ($1,'ach-event-participant') on conflict do nothing`, [sid])
    }
  }
  await seedBroadcast(q, season.id, teacherId, rand)
  await q.query(`insert into audit_log(actor_id, action, entity_type, entity_id, metadata) values ($1,'demo.seed','system','demo','{}'::jsonb)`, [adminId])
}

/** Demo Broadcast Room history: three closed weeks with fictional ratings (no XP, as in OASIS). Skipped before migration 003. */
async function seedBroadcast(q: Queryable, seasonId: string, teacherId: string, rand: () => number) {
  const [ready] = await q.query<{ ok: boolean }>(`select to_regclass('public.broadcast_songs') is not null as ok`)
  if (!ready.ok) return
  const songs = [
    { week: 1, title: 'September', artist: 'Earth, Wind & Fire', year: 1978, bias: 4.4 },
    { week: 2, title: 'Mr. Blue Sky', artist: 'Electric Light Orchestra', year: 1977, bias: 3.9 },
    { week: 3, title: 'Take On Me', artist: 'a-ha', year: 1985, bias: 3.4 },
  ]
  const comments = ['Classic. Instant good mood.', 'The music video is wild.', 'Not my style but the beat is good.', 'Played this twice at home.', 'Too old for me lol', 'The ending is the best part.', '']
  const pupils = await q.query<{ user_id: string; classroom_id: string; grade: string }>('select s.user_id, s.classroom_id, c.grade from students s join classrooms c on c.id = s.classroom_id order by s.crawler_name')
  for (const [i, x] of songs.entries()) {
    const days = 21 - i * 7
    const [song] = await q.query<{ id: string }>(`insert into broadcast_songs(season_id, week_number, song_title, artist, release_year, status, created_by, published_at, opened_at, closed_at, created_at)
      values ($1,$2,$3,$4,$5,'closed',$6, now() - make_interval(days => $7::int), now() - make_interval(days => $7::int), now() - make_interval(days => $7::int) + interval '1 hour', now() - make_interval(days => $7::int)) returning id`,
    [seasonId, x.week, x.title, x.artist, x.year, teacherId, days])
    for (const p of pupils) {
      if (rand() < 0.3) continue
      const rating = Math.max(1, Math.min(5, Math.round(x.bias + (rand() - 0.5) * 3)))
      const comment = rand() < 0.4 ? comments[Math.floor(rand() * comments.length)] : ''
      await q.query('insert into broadcast_ratings(song_id, student_id, rating, comment, classroom_id, grade, submitted_at) values ($1,$2,$3,$4,$5,$6, now() - make_interval(days => $7::int))',
        [song.id, p.user_id, rating, comment, p.classroom_id, p.grade, days])
    }
  }
}
