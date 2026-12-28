// What the two pages show: nothing while everything is off, only a student's own records, only a teacher's own classes, and the
// same numbers the awards use.
import test from 'node:test'
import assert from 'node:assert/strict'
import { SWITCHES } from '../src/lib/achievements/texts.ts'
import { studentView, teacherView, typingToConfirm } from '../src/lib/achievements/view.ts'
import { checkNow } from '../src/lib/achievements/catch-up.ts'
import { setSwitches, takeBack } from '../src/lib/achievements/control.ts'
import { confirmTyping } from '../src/lib/achievements/typing.ts'
import { readSeasons } from '../src/lib/achievements/evidence.ts'
import { awardAchievement, undoXp } from '../src/lib/game/engine.ts'
import { WEEKS, world, type World } from './helpers-achievements.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const EVENING = '23:00:00Z', after = (day: string) => new Date(`${day}T${EVENING}`)
const week = async (w: World, n: number, sends = (id: string) => !!id) => { for (const d of WEEKS[n - 1]) await w.bell(d, Object.fromEntries(w.students.map(id => [id, { answer: sends(id) ? 'on time' as const : null }]))) }

test('while everything is off the student page has nothing to show and no award is waiting anywhere', async () => {
  const w = await world('8th', 2)
  try {
    await week(w, 1)
    assert.equal(await studentView(w.db, w.students[0], after(WEEKS[1][0])), null)
    assert.deepEqual(await typingToConfirm(w.db, w.teacher, after(WEEKS[1][0])), [])
    await assert.rejects(checkNow(w.db, w.room, w.teacher.id, after(WEEKS[1][0])))
    const t = await teacherView(w.db, w.teacher, after(WEEKS[1][0]))
    assert.equal(t.settings.on, false)
    assert.ok(t.switches.every(s => !s.on), 'every switch starts off')
    assert.ok(t.pending.some(p => p.key === 'ach-bell-full-week' && /all 4 Bell Work answers/.test(p.why)), 'the preview works before anything is switched on')
    assert.equal((await w.db.query("select 1 from audit_log where action like 'achievement%'")).length, 0, 'looking changes nothing')
  } finally { await w.close() }
})

test('the student page shows this student only, with the goal the award uses', async () => {
  const w = await world('8th', 2)
  try {
    const [a, b] = w.students
    await week(w, 1, id => id === a)
    await w.check(WEEKS[0][1], { [a]: 3, [b]: 1 })
    await w.on(SWITCHES, true)
    const before = (await studentView(w.db, a, after(WEEKS[1][0])))!
    const full = before.open.find(c => c.id === 'ach-bell-full-week')!
    assert.equal(full.state, 'checking', 'done, but the check after class has not run yet')
    const later = before.thisQuarter.find(c => c.id.endsWith('full-diagnostics'))!
    assert.equal(later.state, 'end'); assert.deepEqual([later.have, later.of], [1, 1]); assert.match(later.title!, /^Certified Diagnostician/)
    const answers = before.thisQuarter.find(c => c.id.endsWith('good-answer'))!
    assert.deepEqual([answers.state, answers.have, answers.target], ['open', 3, 20]); assert.match(answers.text, /20 correct answers/)
    assert.ok(!before.thisQuarter.some(c => /boss|clean-sweep/.test(c.id)), 'the two boss badges are not shown to students')
    const seen = JSON.stringify(before)
    assert.ok(!seen.includes(b), 'no other student in the data')

    await w.run(WEEKS[0].at(-1)!); await w.db.query("update audit_log set created_at = $1 where action = 'achievement.auto'", [after(WEEKS[0].at(-1)!)]) // the run happened on that day
    const mine = (await studentView(w.db, a, after(WEEKS[1][0])))!, other = (await studentView(w.db, b, after(WEEKS[1][0])))!
    assert.equal(mine.earned.find(c => c.id === 'ach-bell-full-week')?.state, 'earned')
    assert.match(mine.earned.find(c => c.id === 'ach-bell-full-week')!.why!, /Week of Jan 5: all 4 Bell Work answers/)
    assert.ok(mine.firstRun! > 1, 'one summary for the first run'); assert.equal(mine.recent.length, 3)
    assert.ok(!other.earned.some(c => c.id.startsWith('ach-bell')), 'the other student has none of the Bell Work badges')
    assert.equal(mine.sums.quarter!.of, mine.thisQuarter.length)
    assert.equal(mine.sums.quarter!.have, mine.thisQuarter.filter(c => c.state === 'earned').length)
    const late = (await studentView(w.db, a, after(WEEKS[2].at(-1)!)))!
    assert.equal(late.firstRun, null, 'the summary disappears after a week')
  } finally { await w.close() }
})

test('a badge taken back reads "ask your teacher", and the reason stays with the teacher', async () => {
  const w = await world('8th', 1)
  try {
    const [a] = w.students
    await week(w, 1); await w.on(); await w.run(WEEKS[0].at(-1)!)
    await w.db.tx(q => takeBack(q, w.teacher, a, 'ach-bell-first-signal', 'Fictional private reason'))
    const v = (await studentView(w.db, a, after(WEEKS[1][0])))!
    assert.equal(v.open.find(c => c.id === 'ach-bell-first-signal')?.state, 'ask')
    assert.ok(!JSON.stringify(v).includes('Fictional private reason'))
    await w.db.tx(q => awardAchievement(q, a, 'ach-great-question', w.teacher.id, 'Fictional teacher remark'))
    assert.ok(!JSON.stringify(await studentView(w.db, a, after(WEEKS[1][0]))).includes('Fictional teacher remark'), 'a teacher’s own remark is not shown either')
    const t = await teacherView(w.db, w.teacher, after(WEEKS[1][0]))
    assert.ok(t.history.some(h => h.back && h.note === 'Fictional private reason' && h.student === a), 'the teacher sees it in the history')
    assert.ok(!t.pending.some(p => p.student === a && p.id === 'ach-bell-first-signal'), 'it is not offered again')
  } finally { await w.close() }
})

test('a badge that is switched off is not shown as open, and earlier badges stay', async () => {
  const w = await world('8th', 1)
  try {
    await week(w, 1); await w.on(); await w.run(WEEKS[0].at(-1)!)
    await w.db.tx(q => setSwitches(q, w.admin, { badges: { 'ach-bell-first-signal': false, 'ach-bell-on-time-streak': false } }))
    const v = (await studentView(w.db, w.students[0], after(WEEKS[1][0])))!
    assert.ok(v.earned.some(c => c.id === 'ach-bell-first-signal'))
    assert.ok(!v.open.some(c => c.id === 'ach-bell-on-time-streak'))
  } finally { await w.close() }
})

test('grade 6 reads about typing, never about Bell Work, and nothing it cannot do', async () => {
  const w = await world('6th', 1)
  try {
    await w.db.query("delete from objectives where season_id = $1 and grade = '6th' and category ilike '%challenge%'", [w.season]) // as in the real January plan of grade 6
    await w.on(SWITCHES, true); await w.typing(1, w.students)
    const v = (await studentView(w.db, w.students[0], after(WEEKS[1][0])))!
    for (const c of [...v.thisQuarter, ...v.open]) assert.doesNotMatch(c.text, /Bell Work/, c.name)
    assert.match(v.thisQuarter.find(c => c.id.endsWith('steady-quarter'))!.text, /7 steady weeks/)
    assert.ok(v.elsewhere.includes('Mini-Challenge Master'), 'a grade without mini-challenges is told that nothing is missing')
  } finally { await w.close() }
})

test('a teacher sees only their own classes, and cannot change shared switches while another teacher has classes', async () => {
  const w = await world('8th', 1)
  try {
    const [u] = await w.db.query("insert into app_users(role, username, display_name) values ('teacher','fictional.other','Fictional Other') returning id")
    const other = { id: u.id, role: 'teacher' } as SessionUser
    const [room] = await w.db.query("insert into classrooms(name, grade, period, campaign_grade, teacher_id) values ('Other room','7th','1','7th',$1) returning id", [other.id])
    const t = await teacherView(w.db, other, after(WEEKS[1][0]))
    assert.deepEqual(t.classes.map(c => c.id), [room.id]); assert.deepEqual(t.students, []); assert.equal(t.canChange, false)
    const mine = await teacherView(w.db, w.teacher, after(WEEKS[1][0]))
    assert.ok(!mine.classes.some(c => c.id === room.id)); assert.ok(mine.students.some(s => s.id === w.students[0]))
    assert.equal((await teacherView(w.db, w.admin, after(WEEKS[1][0]))).canChange, true)
  } finally { await w.close() }
})

test('records corrected after the award ask the teacher to look, and nothing is taken away', async () => {
  const w = await world('8th', 1)
  try {
    const [a] = w.students, id = await w.xp(a, 'Great question', WEEKS[0][0])
    await w.on(); await w.run(WEEKS[0].at(-1)!)
    assert.deepEqual((await teacherView(w.db, w.teacher, after(WEEKS[1][0]))).look, [])
    await w.db.tx(q => undoXp(q, id, w.teacher.id))
    const t = await teacherView(w.db, w.teacher, after(WEEKS[1][0]))
    assert.deepEqual(t.look.map(x => [x.student, x.id]), [[a, 'ach-great-question']]); assert.match(t.look[0].now, /0 of 1/)
    assert.ok((await w.earned(a)).includes('ach-great-question'))
  } finally { await w.close() }
})

test('"Check now" runs once for a class, refuses during Bell Work, and a second click finds nothing', async () => {
  const w = await world('8th', 2)
  try {
    await week(w, 1); await w.on()
    const now = after(WEEKS[0].at(-1)!), first = (await checkNow(w.db, w.room, w.teacher.id, now))!
    assert.ok(first.awarded >= 4)
    assert.equal((await checkNow(w.db, w.room, w.teacher.id, now))!.awarded, 0)
    const t = await teacherView(w.db, w.teacher, now), c = t.classes.find(x => x.id === w.room)!
    assert.equal(c.lastRun?.through, WEEKS[0].at(-1)); assert.ok(!t.pending.some(p => w.students.includes(p.student)))
    await w.bell(WEEKS[1][0], { [w.students[0]]: { answer: null } })
    await assert.rejects(checkNow(w.db, w.room, w.teacher.id, new Date(`${WEEKS[1][0]}T13:05:00Z`)), /Bell Work/)
  } finally { await w.close() }
})

test('the typing reminder counts whole weeks that are over, and disappears once they are confirmed', async () => {
  const w = await world('6th', 2)
  try {
    await w.on()
    const now = after(WEEKS[2][0]), left = async () => (await typingToConfirm(w.db, w.teacher, now)).filter(x => x.classId === w.room)
    assert.equal((await left())[0].weeks, 2)
    const season = (await readSeasons(w.db)).find(s => s.active)!, all = Object.fromEntries(w.students.map(id => [id, 'complete' as const]))
    for (const n of [0, 1]) await w.db.tx(q => confirmTyping(q, w.teacher, { classroomId: w.room, monday: ['2027-01-04', '2027-01-11'][n], students: all }, season, { through: WEEKS[1].at(-1)!, today: WEEKS[2][0] }))
    assert.deepEqual(await left(), [])
    assert.equal((await w.db.query('select coalesce(sum(delta),0)::int as n from xp_events where student_id = any($1::uuid[])', [w.students]))[0].n, 0, 'confirming typing never gives XP')
  } finally { await w.close() }
})
