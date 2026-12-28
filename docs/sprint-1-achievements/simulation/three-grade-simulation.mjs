// Nine simulated weeks per grade, with the application's real rules for XP, boxes, crafting, lesson checks, objectives,
// bosses and achievements, plus the prepared Sprint 1 rules once per simulated day. FICTIONAL students, assumed behaviour.
//   node --experimental-strip-types --no-warnings docs/sprint-1-achievements/simulation/three-grade-simulation.mjs 6-planned out.json [seed]
// Runs in memory, or on a throwaway server with TEST_DATABASE_URL. Never point it at a hosted database.
import { writeFileSync } from 'node:fs'
const { freshDb } = await import('../../../tests/helpers.ts')
const E = await import('../../../src/lib/game/engine.ts')
const { launchFromBank, control, controlSet, submit } = await import('../../../src/lib/cfu/server.ts')
const { startSeason } = await import('../../../src/lib/season/rollover.ts')
const { ALL_ON, openChapter, preview, settleClass } = await import('../../../tests/prepared/achievements/settle.ts')
const { WEEKS, HOLIDAYS, START, END, at } = await import('../../../tests/prepared/achievements/world.ts')
const { generateWeeks } = await import('../../../src/lib/season/calendar.ts')

const [, , key = '8-planned', out = '/dev/stdout', seedArg = '404'] = process.argv
// checks = Live Checkpoint sets per week (each: 3 questions), reflections = written reflections per week.
const SCENARIOS = {
  '6-planned': { grade: '6th', bell: false, checks: 3, reflections: 1, typing: 0 },
  '7-planned': { grade: '7th', bell: true, checks: 3, reflections: 1, typing: 0 },
  '8-planned': { grade: '8th', bell: true, checks: 3, reflections: 1, typing: 0 },
  '6-weekly': { grade: '6th', bell: false, checks: 1, reflections: 0, typing: 0 },
  '8-weekly': { grade: '8th', bell: true, checks: 1, reflections: 0, typing: 0 },
  // Existing quick XP reason "Typing practice": 5 XP for every day practiced, entered once a week.
  '6-typing': { grade: '6th', bell: false, checks: 3, reflections: 1, typing: 5 },
  // NOT an existing rule and not approved: 5 XP for taking part in the day's lesson check, like on-time Bell Work.
  '6-check': { grade: '6th', bell: false, checks: 3, reflections: 1, typing: 0, checkXp: 5 },
}
const S = SCENARIOS[key]
if (!S) throw Error('Unknown scenario')
// Assumed behaviour (NOT measured data). present/onTime/correct/objective are probabilities; xp is teacher XP per week.
const PROFILES = {
  engaged: { n: 6, present: .98, onTime: .97, answer: 1, correct: .85, fast: .9, objective: .97, xp: [5, 5], cards: { copper: 3, jade: 6, crystal: 9 }, opens: 1, crafts: true },
  average: { n: 6, present: .95, onTime: .8, answer: .97, correct: .6, fast: .6, objective: .78, xp: [5], cards: { copper: 4, jade: 8 }, opens: 5, crafts: true },
  less: { n: 6, present: .87, onTime: .45, answer: .85, correct: .4, fast: .25, objective: .4, xp: [2], cards: { copper: 7 }, opens: 10, crafts: false },
  // The same student as "average", but excused for all of weeks 4 and 5. The work is excused, not made up.
  excused: { n: 6, present: .95, onTime: .8, answer: .97, correct: .6, fast: .6, objective: .78, xp: [5], cards: { copper: 6 }, opens: 5, crafts: true, away: [4, 5] },
  // The same student as "average", but enrolled at the start of week 4 of the first quarter.
  late: { n: 6, present: .95, onTime: .8, answer: .97, correct: .6, fast: .6, objective: .78, xp: [5], cards: { copper: 7 }, opens: 5, crafts: true, from: 4 },
}
let state = Number(seedArg)
const rand = () => ((state = (state * 1664525 + 1013904223) % 4294967296) / 4294967296)
const chance = p => rand() < p
const pick = a => a[Math.floor(rand() * a.length)]
// The class days of the fictional quarter from the test world: nine weeks, two holidays.
const DAYS = WEEKS.map(w => w.length)
const WHICH = { 1: [2], 3: [0, 2, 3], 5: [0, 1, 2, 3, 4] }[S.checks]

const db = await freshDb()
await db.query("update app_users set active=false where role='student'") // the seeded demonstration students stay out of it
const [admin] = await db.query("select id, role, username, display_name from app_users where role='admin' limit 1")
const [room0] = await db.query('select id, teacher_id from classrooms where campaign_grade=$1 limit 1', [S.grade])
const teacher = room0.teacher_id
const [room] = await db.query("insert into classrooms(name,grade,period,campaign_grade,teacher_id) values ('Simulated class',$1,'9',$1,$2) returning id", [S.grade, teacher])
// Everything is written "now" by the real code, then moved to the simulated school day.
const wall = new Date(Date.now() - 6e4).toISOString()
await db.query("update seasons set created_at = '2026-08-01'")
const DATED = [['xp_events', 'created_at'], ['live_questions', 'created_at'], ['live_responses', 'submitted_at'], ['objective_progress', 'verified_at'], ['inventory', 'first_acquired_at'], ['achievements_earned', 'earned_at'], ['students', 'created_at'], ['floor_states', 'boss_defeated_at'], ['seasons', 'created_at']]
const moveTo = async (date, time) => { for (const [table, col] of DATED) await db.query(`update ${table} set ${col} = $1 where ${col} >= $2 and ${col} < '2027-01-01'`, [at(date, time), wall]) }
const start = async name => (await db.tx(q => startSeason(q, admin, { name, theme: 'Simulation', startsOn: START, endsOn: END, copyObjectives: true, carryXp: false }))).id

const people = []
for (const [profile, p] of Object.entries(PROFILES)) if (p.n) for (let i = 0; i < p.n; i++) {
  const tag = `Sim${profile}${i}`
  const [u] = await db.query("insert into app_users(role,username,display_name,is_demo) values ('student',$1,$1,true) returning id", [tag])
  people.push({ id: u.id, tag, profile, p, joined: false, sinceOpen: 0, xpBy: {}, weeks: [], quarterStart: null })
}
const enroll = async s => {
  await db.query('insert into students(user_id,classroom_id,real_name,crawler_name) values ($1,$2,$3,$3)', [s.id, room.id, s.tag])
  for (const d of E.DEFAULT_OWNED) await db.query('insert into inventory(student_id,content_id,source) values ($1,$2,$3) on conflict do nothing', [s.id, d, 'starter'])
  const races = await db.query("select id from content where kind='race' and status='published'")
  await db.tx(q => E.chooseIdentity(q, s.id, { raceId: pick(races).id }))
  s.joined = true
}
const classes = await db.query("select id, coalesce((data->>'unlockLevel')::int,0) as lvl from content where kind='class' and status='published'")
const lessons = await db.query(`select l.id, (select q.id from cfu_questions q where q.lesson_id=l.id and q.kind='short' and not q.archived limit 1) as reflection
  from cfu_lessons l where l.grade=$1 and not l.archived and (select count(*) from cfu_questions q where q.lesson_id=l.id and q.variant='primary' and q.kind<>'short' and not q.archived and q.question_order between 1 and 3)=3 order by l.lesson_number`, [Number(S.grade[0])])
let nextLesson = 0

const award = (s, delta, category, reason) => db.tx(q => E.awardXp(q, { studentId: s.id, delta, reason, category, actorId: teacher, requestId: crypto.randomUUID() }))
// Two students a week hear one of the three approved reasons, in turn, whoever they are.
let turn = 0
const REASONS = ['Great question', 'Helping a classmate', 'Focused work']
const recognitions = here => (here.length ? [0, 1].map(() => [here[turn % here.length], REASONS[turn++ % 3]]) : [])
async function openBoxes(s) {
  for (const b of await db.query('select id from loot_boxes where student_id=$1 and opened_at is null order by granted_at', [s.id])) await db.tx(q => E.openBox(q, s.id, b.id))
  const [me] = await db.query('select equipped, salvage from students where user_id=$1', [s.id])
  const own = await db.query("select c.id,c.kind,c.slot from inventory i join content c on c.id=i.content_id where i.student_id=$1 and c.kind in ('item','companion','title') and i.source<>'starter'", [s.id])
  for (const o of own) { const slot = o.kind === 'item' ? o.slot : o.kind; if (!me.equipped?.[slot]) { me.equipped = { ...me.equipped, [slot]: o.id }; await db.tx(q => E.equip(q, s.id, slot, o.id)) } }
  if (s.p.crafts) {
    const cost = E.getConfig ? (await E.getConfig(db)).craftCost : {}
    for (const r of ['rare', 'uncommon', 'common']) if (me.salvage >= cost[r] && (r === 'rare' || s.profile !== 'engaged')) {
      const miss = await db.query("select c.id from content c where c.kind in ('item','companion','title','frame','background') and c.status='published' and c.rarity=$2 and c.season_id is null and coalesce((c.data->>'lootable')::boolean,true) and not exists (select 1 from inventory i where i.student_id=$1 and i.content_id=c.id)", [s.id, r])
      for (const m of miss.sort(() => rand() - .5)) { try { await db.tx(q => E.craft(q, s.id, m.id)); break } catch { /* item of a hidden collection: try the next one */ } }
      break
    }
  }
}
async function snapshot(s, quarter, week) {
  const [r] = await db.query(`select s.xp, s.level, s.lifetime_xp, s.salvage, coalesce(a.highest_level,s.level) as highest,
    (select count(*)::int from achievements_earned e where e.student_id=s.user_id) as ach,
    (select count(*)::int from inventory i where i.student_id=s.user_id and i.source<>'starter') as items,
    (select count(*)::int from loot_boxes b where b.student_id=s.user_id) as boxes,
    (select count(*)::int from loot_boxes b where b.student_id=s.user_id and b.was_duplicate) as dup,
    (select count(*)::int from inventory i where i.student_id=s.user_id and i.source='crafted') as crafted
    from students s left join ascension_progress a on a.student_id=s.user_id where s.user_id=$1`, [s.id])
  s.weeks.push({ quarter, week, ...r, points: 3 * (r.highest - 1) })
}

const t0 = Date.now(), settleMs = []
let awarded = 0, last = null
for (const quarter of [1]) {
  const season = await start('Quarter 3: Simulation')
  await moveTo(START, '06:00')
  await db.query('insert into season_calendars(season_id, grade, config, updated_by) values ($1,$2,$3::jsonb,$4)', [season, S.grade, JSON.stringify({ holidays: HOLIDAYS, weeks: generateWeeks(START, HOLIDAYS) }), teacher])
  await db.query("update content set status = 'published', published_at = now() where id like 'ach-bell-%'")
  await db.query(`update settings set config = config || jsonb_build_object('autoAwards', jsonb_build_object('checksPerWeek', jsonb_build_object($1::text, $2::int))) where id = 1`, [S.grade, S.checks])
  await openChapter(db, season)
  const switches = { ...ALL_ON, chapter: { approvedAt: '2026-12-20T12:00:00.000Z', seasonId: season } }
  const objectives = await db.query('select id,floor_number from objectives where season_id=$1 and grade=$2', [season, S.grade])
  const template = (await db.query("select id from content where kind='event' and status='published' order by sort_order limit 1"))[0]
  for (const s of people) if (!s.joined && !s.p.from) await enroll(s)
  for (const s of people) { s.classDays = 0; s.levelDays = []; s.newDays = [] ; s.xpBy[quarter] = {} }
  let day = 0
  for (let week = 1; week <= 9; week++) {
    if (quarter === 1) for (const s of people) if (!s.joined && s.p.from === week) await enroll(s)
    if (week > 1) await db.tx(q => E.setFloorReleased(q, season, S.grade, week, true, teacher))
    let ev = null
    if (week === 5) [ev] = await db.query("insert into classroom_events(template_id,name,classroom_ids,objective,mode,goal,created_by) values ($1,'Simulated event',array[$2::uuid],'Class goal','collective',20,$3) returning id", [template.id, room.id, teacher])
    for (let d = 0; d < DAYS[week - 1]; d++) {
      day++
      const away = s => quarter === 1 && s.p.away?.includes(week)
      const here = people.filter(s => s.joined && !away(s) && chance(s.p.present))
      const before = new Map(); for (const r of await db.query('select user_id, level, (select count(*)::int from achievements_earned e where e.student_id=user_id) as a from students where classroom_id=$1', [room.id])) before.set(r.user_id, r)
      const add = (s, k, n) => { s.xpBy[quarter][k] = (s.xpBy[quarter][k] ?? 0) + n }
      const date = WEEKS[week - 1][d]
      if (S.bell) {
        const [bs] = await db.query(`insert into bell_sessions(classroom_id, season_id, instructional_date, snapshot, opens_at, deadline, closes_at, created_by) values ($1,$2,$3,'{}',$4,$5,$6,$7) returning id`, [room.id, season, date, at(date, '13:00'), at(date, '13:10'), at(date, '14:00'), teacher])
        for (const s of people.filter(s => s.joined)) {
          await db.query('insert into bell_roster(session_id, student_id, classroom_id, deadline, closes_at, disposition) values ($1,$2,$3,$4,$5,$6)', [bs.id, s.id, room.id, at(date, '13:10'), at(date, '14:00'), away(s) ? 'excused' : 'required'])
          if (!here.includes(s)) { if (!away(s)) await db.query("insert into bell_attendance(session_id, student_id, status, updated_by) values ($1,$2,'absent',$3)", [bs.id, s.id, teacher]); continue }
          const status = chance(s.p.onTime) ? 'on time' : chance(s.p.answer) ? 'late' : null // on time brings the existing 5 XP
          if (status) await db.query(`insert into bell_responses(session_id, student_id, original_response, response, submitted_at, deadline, status) values ($1,$2,'Fictional','Fictional',$3,$4,$5)`, [bs.id, s.id, at(date, '13:05'), at(date, '13:10'), status])
          if (status === 'on time') { await award(s, 5, 'bell-work', 'On-Time Bell Work'); add(s, 'bell', 5) }
        }
      } else for (const s of people.filter(s => s.joined && !here.includes(s))) await db.query("insert into classroom_non_bell_attendance(classroom_id, instructional_date, student_id, status, updated_by) values ($1,$2,$3,'absent',$4)", [room.id, date, s.id, teacher])
      if (S.typing) for (const s of here) if (chance(s.p.onTime)) s.typed = (s.typed ?? 0) + 1
      const isCheck = WHICH.includes(d)
      if (isCheck && nextLesson < lessons.length) {
        const lesson = lessons[nextLesson++]
        const first = await db.tx(q => launchFromBank(q, teacher, room.id, lesson.id, null))
        const set = await db.query('select id, choices, canonical_answer from live_questions where objective_set_id=(select objective_set_id from live_questions where id=$1)', [first])
        for (const s of here) if (chance(s.p.answer)) for (const x of set) {
          const right = chance(s.p.correct), answer = right ? x.canonical_answer : x.choices.find(c => c !== x.canonical_answer)
          const r = await db.tx(q => submit(q, s.id, x.id, { round: 1, attempt: 1, answer })); add(s, 'checkpoint', r.earned)
        }
        await db.tx(q => controlSet(q, teacher, first, 'close'))
        if (S.checkXp) for (const { id } of await db.query('select distinct student_id as id from live_responses where question_id = any($1)', [set.map(x => x.id)])) { const s = people.find(s => s.id === id); await award(s, S.checkXp, 'classroom', 'Simulated new rule'); add(s, 'checkBonus', S.checkXp) }
        if (lesson.reflection && (S.reflections === 5 || (S.reflections === 1 && d === WHICH.at(-1)))) {
          const id = await db.tx(q => launchFromBank(q, teacher, room.id, lesson.id, lesson.reflection))
          for (const s of here) if (chance(s.p.fast)) { const r = await db.tx(q => submit(q, s.id, id, { round: 1, attempt: 1, text: 'Fictional reflection' })); add(s, 'reflection', r.earned) }
          await db.tx(q => control(q, teacher, id, 'close'))
        }
      }
      if (ev && d === 3) for (const s of here) await db.tx(q => E.contributeToEvent(q, ev.id, [s.id], 1, teacher))
      if (d === DAYS[week - 1] - 1) {
        for (const s of here) for (const x of s.p.xp) { await award(s, x, 'classroom', 'Participation'); add(s, 'teacher', x) }
        for (const s of people) if (s.typed) { await award(s, s.typed * S.typing, 'classroom', 'Typing practice'); add(s, 'typing', s.typed * S.typing); s.typed = 0 }
        for (const [s, reason] of recognitions(here)) { await award(s, 5, 'classroom', reason); add(s, 'teacher', 5) }
        for (const o of objectives.filter(o => o.floor_number === week)) {
          const done = people.filter(s => s.joined && !away(s) && chance(s.p.objective)).map(s => s.id)
          const excused = people.filter(s => s.joined && away(s)).map(s => s.id)
          if (done.length) await db.tx(q => E.setObjectiveStatus(q, o.id, done, 'complete', teacher))
          if (excused.length) await db.tx(q => E.setObjectiveStatus(q, o.id, excused, 'excused', teacher))
        }
        for (const s of people.filter(s => s.joined)) for (const [card, w] of Object.entries(s.p.cards)) if (w === week) { await db.tx(q => E.setKeycard(q, s.id, card, true, teacher)); add(s, 'keycard', 100) }
        if (ev) await db.tx(q => E.completeEvent(q, ev.id, teacher))
        if ([3, 6, 9].includes(week)) await db.tx(q => E.setBossDefeated(q, season, S.grade, week, true, teacher))
      }
      await moveTo(date, '15:00')
      const settled = Date.now(); awarded += (await settleClass(db, room.id, season, date, switches)).awarded; settleMs.push(Date.now() - settled)
      await moveTo(date, '20:00')
      for (const s of people.filter(s => s.joined)) {
        const [me] = await db.query('select level, class_id from students where user_id=$1', [s.id])
        if (!me.class_id && me.level >= 3) await db.tx(q => E.chooseIdentity(q, s.id, { classId: pick(classes.filter(c => c.lvl <= me.level)).id }))
        if (here.includes(s) && ++s.sinceOpen >= s.p.opens) { s.sinceOpen = 0; await openBoxes(s) }
        const [now] = await db.query('select level, (select count(*)::int from achievements_earned e where e.student_id=user_id) as a from students where user_id=$1', [s.id])
        const b = before.get(s.id)
        if (b && now.level > b.level) s.levelDays.push(day)
        if (b && (now.level > b.level || now.a > b.a)) s.newDays.push(day)
      }
    }
    await moveTo(WEEKS[week - 1].at(-1), '21:00')
    for (const s of people.filter(s => s.joined)) await snapshot(s, quarter, week)
    last = (await preview(db, room.id, season, WEEKS[week - 1].at(-1), switches)).progress
    for (const s of people.filter(s => s.joined)) { const e = await db.query('select achievement_id as id from achievements_earned where student_id = $1', [s.id]); s.weeks.at(-1).badges = e.map(x => x.id.replace(/^ach-ch-.{8}-/, 'ch-')) }
    console.error(`${key} quarter ${quarter} week ${week} · ${Math.round((Date.now() - t0) / 1000)} s`)
  }
  for (const s of people) s.days = { level: s.levelDays, reward: s.newDays }
}
settleMs.sort((a, b) => a - b)
writeFileSync(out, JSON.stringify({ scenario: key, settings: S, seed: Number(seedArg), days: DAYS, automaticAwards: awarded, dailyRunMs: { median: settleMs[settleMs.length >> 1], longest: settleMs.at(-1) }, seconds: Math.round((Date.now() - t0) / 1000),
  profiles: Object.fromEntries(Object.entries(PROFILES)), people: people.map(({ id, tag, profile, weeks, xpBy, days }) => ({ tag, profile, weeks, xpBy: xpBy[1], days, progress: last.get(id)?.map(p => ({ ...p, id: p.id.replace(/^ach-ch-.{8}-/, 'ch-') })) })) }))
await db.close()
