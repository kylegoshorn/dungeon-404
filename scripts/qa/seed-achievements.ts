/** Local browser fixtures for the automatic achievements: fictional classes in week seven of the January quarter. Everything starts
 *  switched off. With QA_ACHIEVEMENTS=quarter all switches are on and the quarterly badges are running, but no class was checked yet. */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { openDb, migrate } from '../../src/lib/db.ts'
import { ensureSeeded } from '../../src/lib/seed.ts'
import { setObjectiveStatus } from '../../src/lib/game/engine.ts'
import { SWITCHES } from '../../src/lib/achievements/texts.ts'
import { WEEKS, world, type World } from '../../tests/helpers-achievements.ts'
if (process.env.QA_FIXTURE_LOCAL !== '1' || process.env.DATABASE_URL || process.env.VERCEL || existsSync('.data')) throw Error('Fresh local database required')
const FIRST = ['Avery', 'Blake', 'Casey', 'Devon', 'Emery', 'Finley', 'Gray', 'Harper', 'Indigo', 'Jordan', 'Kendall', 'Lane', 'Morgan', 'Noel', 'Oakley', 'Parker', 'Quinn', 'Reese', 'Sage', 'Taylor'], LAST = ['Ashworth', 'Bellweather', 'Coppersmith', 'Dunmore', 'Evergreen']
const THROUGH = 7 // school weeks with records
const db = await openDb()
try {
  await migrate(db); await ensureSeeded(db)
  const eight = await world('8th', 20, { db }), six = await world('6th', 12, { db, season: eight.season })
  const dress = async (w: World, name: string, offset: number) => {
    await db.query('update classrooms set name = $2, period = $3 where id = $1', [w.room, name, String(offset + 4)])
    for (const [i, id] of w.students.entries()) {
      const real = `${FIRST[(i + offset * 7) % 20]} ${LAST[(i + offset) % 5]}`, tag = `${FIRST[(i + offset * 7) % 20]}${['Pixel', 'Byte', 'Circuit', 'Beacon', 'Quest'][i % 5]}${offset + 1}${i}`
      await db.query('update app_users set username = $2, display_name = $2, is_demo = true where id = $1', [id, tag]); await db.query('update students set real_name = $2, crawler_name = $3 where user_id = $1', [id, real, tag])
    }
  }
  await dress(eight, 'Browser Check 8th', 0); await dress(six, 'Browser Check 6th', 1)
  // Student 0 does everything, the next ones miss a little more each; student 3 was absent for two weeks, student 5 is excused from typing.
  for (const [w, days] of WEEKS.slice(0, THROUGH).entries()) for (const [d, date] of days.entries()) {
    await eight.bell(date, Object.fromEntries(eight.students.map((id, i) => [id, i === 3 && (w === 1 || w === 2) ? { answer: null, attendance: 'absent' } : { answer: i % 7 === 6 && d === 1 ? null : i % 5 === 4 && d === 0 ? 'late' as const : 'on time' as const, text: i === 9 && w === 3 ? '   ' : undefined }])))
    if (d === days.length - 1) { await eight.check(date, Object.fromEntries(eight.students.map((id, i) => [id, i === 3 && (w === 1 || w === 2) ? null : i % 4 === 0 ? 3 : i % 4 === 1 ? 2 : i === 14 ? null : 1]))); await six.check(date, Object.fromEntries(six.students.map((id, i) => [id, i % 3 === 0 ? 3 : 2]))) }
    if (d === 0) for (const [i, id] of [...eight.students, ...six.students].entries()) {
      if (i % 3 === 0) await eight.xp(id, w % 2 ? 'Helping a classmate' : 'Focused work', date, eight.teacher.id, 2)
      if (i % 5 === 0) await eight.xp(id, 'Great question', date, eight.teacher.id, 2)
    }
  }
  for (let w = 1; w < THROUGH; w++) await six.typing(w, Object.fromEntries(six.students.map((id, i) => [id, i === 5 ? 'excused' as const : i % 6 === 4 && w % 2 ? 'missed' as const : 'complete' as const])))
  // One check of the last week that only three students answered: the teacher gets a hint, nothing else happens.
  await eight.check(WEEKS[THROUGH - 1][0], Object.fromEntries(eight.students.map((id, i) => [id, i < 3 ? 2 : null])))
  // Mini-challenges as in the lesson plan: grade 8 in weeks 3, 4, 8 and 9, grade 6 has none this quarter.
  await db.query("delete from objectives where season_id = $1 and category ilike '%challenge%' and (grade <> '8th' or floor_number not in (3, 4, 8, 9))", [eight.season])
  for (const o of await db.query<{ id: string }>("select id from objectives where season_id = $1 and grade = '8th' and category ilike '%challenge%' and floor_number < $2", [eight.season, THROUGH])) await db.tx(q => setObjectiveStatus(q, o.id, eight.students.filter((_, i) => i % 4 !== 3), 'complete', eight.teacher.id))
  // Everybody has seen the welcome tour, so its messages do not cover the page.
  await db.query("update students set prefs = prefs || '{\"onboarding\":\"done\"}' where classroom_id = any($1::uuid[])", [[eight.room, six.room]])
  if (process.env.QA_ACHIEVEMENTS === 'quarter') await eight.on(SWITCHES, true)
  mkdirSync('qa-artifacts/achievements', { recursive: true })
  const names = async (w: World) => (await db.query<{ user_id: string; crawler_name: string; real_name: string }>('select user_id, crawler_name, real_name from students where classroom_id = $1', [w.room])).sort((a, b) => w.students.indexOf(a.user_id) - w.students.indexOf(b.user_id))
  writeFileSync('qa-artifacts/achievements/school.json', JSON.stringify({ teacher: eight.teacher.id, admin: eight.admin.id, eight: { room: eight.room, students: await names(eight) }, six: { room: six.room, students: await names(six) }, weeks: WEEKS, season: eight.season }))
  console.log(`Prepared ${eight.students.length} and ${six.students.length} fictional students, ${THROUGH} weeks.`)
} finally { await db.close() }
