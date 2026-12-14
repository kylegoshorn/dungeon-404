import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb, newStudent } from './helpers.ts'
import {
  checkAchievements,
  setObjectiveStatus,
  revokeAchievement,
} from '../src/lib/game/engine.ts'
import { launchAdhoc, submit, control } from '../src/lib/cfu/server.ts'
import { incident } from '../src/lib/game/incidents.ts'
import {
  academicEligibility,
  checkpointMilestones,
} from '../src/lib/game/academic.ts'
test('verified objectives, retry dedupe, private academic awards, revocation override and incident cooldown', async () => {
  const db = await freshDb()
  try {
    const s = await newStudent(db)
    const [obj] = await db.query(
      `select o.id,c.teacher_id from objectives o join classrooms c on c.campaign_grade=o.grade where c.id=$1 and o.category='Project' limit 1`,
      [s.classroom_id],
    )
    assert.equal((await academicEligibility(db, s.user_id)).project, false)
    await db.tx((q) =>
      setObjectiveStatus(q, obj.id, [s.user_id], 'excused', obj.teacher_id),
    )
    assert.equal((await academicEligibility(db, s.user_id)).project, false)
    await db.tx((q) =>
      setObjectiveStatus(q, obj.id, [s.user_id], 'complete', obj.teacher_id),
    )
    await Promise.all([
      db.tx((q) => checkAchievements(q, s.user_id, ['academic'])),
      db.tx((q) => checkAchievements(q, s.user_id, ['academic'])),
    ])
    const earned = () =>
      db.query(
        "select * from achievements_earned where student_id=$1 and achievement_id='ach-project-launch-day'",
        [s.user_id],
      )
    assert.equal((await earned()).length, 1)
    assert.equal(
      (
        await db.query(
          "select * from announcements where is_public and headline like '%Project Launch%'",
        )
      ).length,
      0,
    )
    await db.tx((q) =>
      revokeAchievement(q, s.user_id, 'ach-project-launch-day', obj.teacher_id),
    )
    await db.tx((q) => checkAchievements(q, s.user_id, ['academic']))
    assert.equal((await earned()).length, 0)
    assert.equal(
      (await checkpointMilestones(db, s.user_id)).some((m) => m.eligible),
      false,
    )
    const id = await db.tx((q) =>
      launchAdhoc(q, obj.teacher_id, {
        classroomId: s.classroom_id,
        mode: 'check',
        kind: 'multiple',
        question: 'Fixture?',
        choices: ['Yes', 'No'],
        correct: 0,
      }),
    )
    const [question] = await db.query(
      'select choices,correct_choice from live_questions where id=$1',
      [id],
    )
    await db.tx((q) =>
      submit(q, s.user_id, {
        id,
        round: 1,
        attempt: 1,
        answer: question.choices[question.correct_choice],
      }),
    )
    assert.equal((await checkpointMilestones(db, s.user_id))[0].eligible, false)
    await db.tx((q) => control(q, obj.teacher_id, id, 'close'))
    assert.equal((await checkpointMilestones(db, s.user_id))[0].eligible, true)
    assert.equal(
      (
        await db.query(
          "select * from achievements_earned where student_id=$1 and achievement_id='ach-first-checkpoint'",
          [s.user_id],
        )
      ).length,
      1,
    )
    await db.tx((q) => control(q, obj.teacher_id, id, 'reset'))
    assert.equal((await checkpointMilestones(db, s.user_id))[0].eligible, false)
    assert.equal(await db.tx((q) => incident(q, s.user_id, 'duplicate')), true)
    assert.equal(await db.tx((q) => incident(q, s.user_id, 'duplicate')), false)
    assert.equal(
      (
        await db.query(
          "select * from announcements where student_id=$1 and kind='incident' and not is_public",
          [s.user_id],
        )
      ).length,
      1,
    )
  } finally {
    await db.close()
  }
})
