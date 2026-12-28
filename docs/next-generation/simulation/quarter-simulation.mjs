// Nine-week progression simulation. FICTIONAL ACTIVITY ONLY, on a throwaway in-memory database.
// It calls the real game rules (src/lib/...) and changes none of them. No hosted database, no network, no real students.
//   node --experimental-strip-types --no-warnings docs/next-generation/simulation/quarter-simulation.mjs <scenario> <profile[,profile]> <out.json> [quarters] [seed]
// Scenarios: 8-planned | 6-planned | 8-daily | 8-weekly   (see SCENARIOS below)
import { writeFileSync } from 'node:fs'
if (process.env.TEST_DATABASE_URL || process.env.DATABASE_URL) throw Error('Refused: this simulation only runs on its own in-memory database')
const { freshDb } = await import('../../../tests/helpers.ts')
const E = await import('../../../src/lib/game/engine.ts')
const { launchFromBank, submit, controlSet, control } = await import('../../../src/lib/cfu/server.ts')
const { startSeason } = await import('../../../src/lib/season/rollover.ts')

const [, , key = '8-planned', only = 'average', out = '/dev/stdout', quarters = '2', seedArg = '404'] = process.argv
// checks = Live Checkpoint sets per week (each: 3 questions), reflections = written reflections per week.
const SCENARIOS = {
  '8-planned': { grade: '8th', bell: true, checks: 3, reflections: 1, teacherXp: 1 },
  '6-planned': { grade: '6th', bell: false, checks: 3, reflections: 1, teacherXp: 1 },
  '8-daily': { grade: '8th', bell: true, checks: 5, reflections: 5, teacherXp: 1 },
  '8-weekly': { grade: '8th', bell: true, checks: 1, reflections: 0, teacherXp: 1 },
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
// 43 class days: weeks 3 and 7 have four (one holiday each), like a January to March quarter.
const DAYS = [5, 5, 4, 5, 5, 5, 4, 5, 5]
const WHICH = { 1: [2], 3: [0, 2, 3], 5: [0, 1, 2, 3, 4] }[S.checks]

const db = await freshDb()
await db.query("update app_users set active=false where role='student'") // the seeded demonstration students stay out of it
const [admin] = await db.query("select id, role, username, display_name from app_users where role='admin' limit 1")
const [room0] = await db.query('select id, teacher_id from classrooms where campaign_grade=$1 limit 1', [S.grade])
const teacher = room0.teacher_id
const [room] = await db.query("insert into classrooms(name,grade,period,campaign_grade,teacher_id) values ('Simulated class',$1,'9',$1,$2) returning id", [S.grade, teacher])
const start = async name => (await db.tx(q => startSeason(q, admin, { name, theme: 'Simulation', startsOn: '2027-01-05', endsOn: '2027-03-10', copyObjectives: true, carryXp: false }))).id

const people = []
for (const [profile, p] of Object.entries(PROFILES)) if (only.split(',').includes(profile)) for (let i = 0; i < p.n; i++) {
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

const t0 = Date.now()
for (const quarter of quarters === '1' ? [1] : [1, 2]) {
  const season = await start(`Simulated quarter ${quarter}`)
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
      if (S.bell) for (const s of here) if (chance(s.p.onTime)) { await award(s, 5, 'bell-work', 'On-Time Bell Work'); add(s, 'bell', 5) }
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
        if (lesson.reflection && (S.reflections === 5 || (S.reflections === 1 && d === WHICH.at(-1)))) {
          const id = await db.tx(q => launchFromBank(q, teacher, room.id, lesson.id, lesson.reflection))
          for (const s of here) if (chance(s.p.fast)) { const r = await db.tx(q => submit(q, s.id, id, { round: 1, attempt: 1, text: 'Fictional reflection' })); add(s, 'reflection', r.earned) }
          await db.tx(q => control(q, teacher, id, 'close'))
        }
      }
      if (ev && d === 3) for (const s of here) await db.tx(q => E.contributeToEvent(q, ev.id, [s.id], 1, teacher))
      if (d === DAYS[week - 1] - 1) {
        for (const s of here) for (const x of s.p.xp) { await award(s, x, 'classroom', 'Participation'); add(s, 'teacher', x) }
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
    for (const s of people.filter(s => s.joined)) await snapshot(s, quarter, week)
    console.error(`${key} quarter ${quarter} week ${week} · ${Math.round((Date.now() - t0) / 1000)} s`)
  }
  for (const s of people) { const e = await db.query("select achievement_id from achievements_earned where student_id=$1", [s.id]); (s.earned ??= {})[quarter] = e.map(x => x.achievement_id); (s.days ??= {})[quarter] = { level: s.levelDays, reward: s.newDays } }
  nextLesson = 0 // the second quarter reuses the same lessons with new launches
}
writeFileSync(out, JSON.stringify({ scenario: key, settings: S, seed: Number(seedArg), days: DAYS, lessons: lessons.length, seconds: Math.round((Date.now() - t0) / 1000),
  profiles: Object.fromEntries(Object.entries(PROFILES)), people: people.map(({ tag, profile, weeks, xpBy, earned, days }) => ({ tag, profile, weeks, xpBy, earned, days })) }))
await db.close()
