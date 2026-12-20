import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb, newStudent, uuid } from './helpers.ts'
import { rankRows, studentBoard, personalProgress, teacherBoard, classProjectorBoard } from '../src/lib/recognition/leaderboards.ts'
import { setRecognitionSettings, setRecognitionPrefs } from '../src/lib/recognition/hall.ts'
import { awardXp, undoXp } from '../src/lib/game/engine.ts'
import type { SessionUser } from '../src/lib/auth.ts'

test('rankRows: OASIS tie order, shared ranks, zero XP never ranked', () => {
  const r = rankRows([{ id: 'b', tag: 'zed', xp: 10 }, { id: 'a', tag: 'Amy', xp: 10 }, { id: 'c', tag: 'Bo', xp: 30 }, { id: 'd', tag: 'Nil', xp: 0 }])
  assert.deepEqual(r.map(x => [x.tag, x.rank]), [['Bo', 1], ['Amy', 2], ['zed', 2]])
})

test('class projector excludes opted-out students and respects the class ranking switch', async () => {
  const db = await freshDb()
  try {
    const [classroom] = await db.query('select * from classrooms limit 1')
    const [hidden, visible] = await db.query('select user_id,crawler_name from students where classroom_id=$1 limit 2', [classroom.id])
    await db.query('update students set xp=1000 where user_id=$1', [hidden.user_id])
    await db.query('update students set xp=999 where user_id=$1', [visible.user_id])
    await db.tx(q => setRecognitionPrefs(q, {id:hidden.user_id,role:'student'} as SessionUser, hidden.user_id, {hide_from_boards:true}))
    const rows = await classProjectorBoard(db, {id:classroom.id,rankings_enabled:true})
    assert.ok(rows.some(row => row.tag === visible.crawler_name))
    assert.ok(rows.every(row => row.tag !== hidden.crawler_name))
    assert.ok(rows.every(row => Object.keys(row).sort().join(',') === 'level,tag'))
    assert.deepEqual(await classProjectorBoard(db, {id:classroom.id,rankings_enabled:false}), [])
  } finally { await db.close() }
})

test('leaderboards: class rule preserved, weekly and season standings, top-N only, opt-out, gamer tags only', async () => {
  const db = await freshDb()
  try {
    const s = await newStudent(db)
    const [c] = await db.query('select * from classrooms where id=$1', [s.classroom_id])
    const teacher = { id: c.teacher_id, role: 'teacher' } as SessionUser
    await db.query('update classrooms set rankings_enabled=false where id=$1', [c.id])
    assert.equal((await studentBoard(db, s.user_id, 'class', 'season')).available, false, 'existing rankings switch is respected')
    await db.query('update classrooms set rankings_enabled=true where id=$1', [c.id])
    const season = await studentBoard(db, s.user_id, 'class', 'season')
    assert.equal(season.available, true)
    assert.ok(season.rows.length <= 5)
    assert.equal(season.youListed, false, 'a zero-XP crawler is not listed')
    const json = JSON.stringify(season)
    assert.doesNotMatch(json, /real_name|Test Student|user_id/)
    // Weekly: a big week puts the new crawler on top; an undone award nets out.
    await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 400, reason: 'test', actorId: teacher.id, requestId: uuid() }))
    let week = await studentBoard(db, s.user_id, 'class', 'week')
    assert.equal(week.rows[0].you, true)
    const [ev] = await db.query("select id::text as id from xp_events where student_id=$1 and delta=400", [s.user_id])
    await db.tx(q => undoXp(q, ev.id, teacher.id))
    week = await studentBoard(db, s.user_id, 'class', 'week')
    assert.equal(week.youListed, false)
    assert.equal((await personalProgress(db, s.user_id)).week, 0)
    await db.tx(q => awardXp(q, { studentId: s.user_id, delta: 450, reason: 'test', actorId: teacher.id, requestId: uuid() }))
    assert.equal((await studentBoard(db, s.user_id, 'class', 'week')).youListed, true)
    // Opt-out removes the crawler from every board but personal progress still works.
    await db.tx(q => setRecognitionPrefs(q, { id: s.user_id, role: 'student' } as SessionUser, s.user_id, { hide_from_boards: true }))
    const hidden = await studentBoard(db, s.user_id, 'class', 'week')
    assert.equal(hidden.youListed, false)
    assert.equal(hidden.hidden, true)
    const [classmate] = await db.query('select user_id from students where classroom_id=$1 and user_id<>$2 limit 1', [c.id, s.user_id])
    const [optedOut] = await db.query('select crawler_name from students where user_id=$1', [s.user_id])
    const classmateBoard = await studentBoard(db, classmate.user_id, 'class', 'season')
    assert.ok(classmateBoard.rows.every(row => row.tag !== optedOut.crawler_name), 'an opt-out is excluded from classmates’ boards')
    assert.ok(classmateBoard.rows.every(row => Object.keys(row).sort().join() === 'level,rank,tag,xp,you'))
    assert.equal((await personalProgress(db, s.user_id)).week, 450)
    // Board size setting caps public rows.
    await db.tx(q => setRecognitionSettings(q, teacher, c.id, { board_size: 3 }))
    assert.ok((await studentBoard(db, s.user_id, 'class', 'lifetime')).rows.length <= 3)
    // Teacher view has real names; unauthorized staff are refused.
    assert.ok((await teacherBoard(db, teacher, c.id, 'week')).some(r => r.real_name === 'Test Student'))
    const [o] = await db.query("insert into app_users(role,username,display_name) values('teacher','lb-other','O') returning id")
    await assert.rejects(() => teacherBoard(db, { id: o.id, role: 'teacher' } as SessionUser, c.id, 'week'))
  } finally { await db.close() }
})

test('leaderboards: grade and school boards need opt-in from each class and never mix grades', async () => {
  const db = await freshDb()
  try {
    const classes = await db.query('select * from classrooms order by campaign_grade, name')
    const a = classes[0]
    const sameGrade = classes.find(c => c.id !== a.id && c.campaign_grade === a.campaign_grade)
    const otherGrade = classes.find(c => c.campaign_grade !== a.campaign_grade)
    const [stu] = await db.query('select user_id from students where classroom_id=$1 limit 1', [a.id])
    const admin = { id: a.teacher_id, role: 'admin' } as SessionUser
    assert.equal((await studentBoard(db, stu.user_id, 'grade', 'season')).available, false)
    await db.tx(q => setRecognitionSettings(q, admin, a.id, { grade_board: true, school_board: true }))
    const tagsIn = async (id: string) => new Set((await db.query('select crawler_name from students where classroom_id=$1', [id])).map(r => r.crawler_name))
    const g = await studentBoard(db, stu.user_id, 'grade', 'lifetime')
    assert.equal(g.available, true)
    const mine = await tagsIn(a.id)
    assert.ok(g.rows.every(r => mine.has(r.tag)), 'only opted-in classes appear')
    if (otherGrade) {
      await db.tx(q => setRecognitionSettings(q, admin, otherGrade.id, { grade_board: true, school_board: true }))
      const other = await tagsIn(otherGrade.id)
      assert.ok((await studentBoard(db, stu.user_id, 'grade', 'lifetime')).rows.every(r => !other.has(r.tag)), 'grade board never mixes grades')
    }
    void sameGrade
  } finally { await db.close() }
})
