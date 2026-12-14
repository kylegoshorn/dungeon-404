import { schedulerAuthorized } from '../src/lib/season/scheduler-auth.ts'
import { buildSegment } from '../src/lib/hall/script.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  generateWeeks,
  calendarState,
  dueEvents,
  validateCalendar,
  schoolDate,
  type Calendar,
} from '../src/lib/season/calendar.ts'
import { freshDb, newStudent } from './helpers.ts'
import { openDb, type Db } from '../src/lib/db.ts'
import { reconcile, calendarReady } from '../src/lib/season/server.ts'
import { awardXp, checkAchievements } from '../src/lib/game/engine.ts'
const calendar = (): Calendar => ({
  weeks: generateWeeks('2026-02-23', ['2026-03-02']),
  holidays: ['2026-03-02'],
  paused: false,
  override: null,
  floorOverrides: {},
  bossOverrides: {},
})
test('nine instructional weeks, holidays, breaks and three worlds', () => {
  const c = calendar()
  assert.equal(c.weeks.length, 9)
  assert.equal(c.weeks[1].start, '2026-03-03')
  for (let i = 0; i < 9; i++) {
    const s = calendarState(c, new Date(c.weeks[i].start + 'T17:00:00Z'))
    assert.equal(s.week, i + 1)
    assert.equal(s.world, Math.floor(i / 3) + 1)
  }
  assert.equal(calendarState(c, new Date('2026-01-01T12:00Z')).week, 0)
  assert.equal(calendarState(c, new Date('2027-01-01T12:00Z')).finished, true)
  assert.throws(() => validateCalendar({ ...c, weeks: c.weeks.slice(1) }))
  assert.throws(() => validateCalendar({ ...c, override: 10 }))
})
test('Eastern local dates across DST, pause, overrides and catch-up keys', () => {
  assert.equal(schoolDate(new Date('2026-03-08T04:59Z')), '2026-03-07')
  assert.equal(schoolDate(new Date('2026-03-09T03:59Z')), '2026-03-08')
  assert.equal(schoolDate(new Date('2026-11-02T04:59Z')), '2026-11-01')
  const c = calendar(),
    now = new Date('2027-01-01T12:00Z')
  assert.equal(dueEvents({ ...c, paused: true }, now).length, 0)
  assert.equal(calendarState({ ...c, override: 4 }, now).week, 4)
  const frozen = {
    ...c,
    paused: true,
    pausedAt: c.weeks[1].start + 'T17:00:00Z',
  }
  assert.equal(calendarState(frozen, now).week, 2)
  assert.equal(calendarState({ ...frozen, paused: false }, now).week, 9)
  assert.equal(
    dueEvents({ ...c, override: 3 }, now).some(
      (e) => e.key === 'week-3-closing',
    ),
    false,
  )
  const events = dueEvents(c, now)
  assert.equal(events.filter((e) => e.type === 'opening').length, 9)
  assert.equal(events.filter((e) => e.type === 'closing').length, 9)
  assert.equal(new Set(events.map((e) => e.key)).size, 19)
})
test('missed events, summary, idempotency and separate-connection processing', async () => {
  const db = await freshDb()
  let second: Db | undefined
  try {
    assert.equal(await calendarReady(db), true)
    const [season] = await db.query(
      "select id from seasons where status='active'",
    )
    const [cls] = await db.query(
      'select campaign_grade,teacher_id from classrooms order by id limit 1',
    )
    const c = calendar()
    await db.query(
      'insert into season_calendars(season_id,grade,config,updated_by) values($1,$2,$3::jsonb,$4)',
      [season.id, cls.campaign_grade, JSON.stringify(c), cls.teacher_id],
    )
    const now = new Date('2027-01-01T12:00Z')
    const dry = await db.tx((q) =>
      reconcile(q, season.id, cls.campaign_grade, now, true),
    )
    assert.equal(dry.events.length, 19)
    assert.equal((await db.query('select * from season_deliveries')).length, 0)
    const url = (db as Db & { url?: string }).url
    if (url) second = await openDb({ url })
    if (second)
      await Promise.all([
        db.tx((q) => reconcile(q, season.id, cls.campaign_grade, now)),
        second.tx((q) => reconcile(q, season.id, cls.campaign_grade, now)),
      ])
    else await db.tx((q) => reconcile(q, season.id, cls.campaign_grade, now))
    assert.equal((await db.query('select * from season_deliveries')).length, 19)
    assert.equal(
      (await db.tx((q) => reconcile(q, season.id, cls.campaign_grade, now)))
        .events.length,
      0,
    )
    const [summary] = await db.query(
      "select detail from season_deliveries where event_key='completion-summary'",
    )
    assert.ok(summary.detail.keys)
    await db.query(
      'update floor_states set boss_defeated_at=null where season_id=$1 and grade=$2 and floor_number=3',
      [season.id, cls.campaign_grade],
    )
    c.bossOverrides['3'] = false
    c.floorOverrides['7'] = false
    await db.query(
      'update season_calendars set config=$3::jsonb where season_id=$1 and grade=$2',
      [season.id, cls.campaign_grade, JSON.stringify(c)],
    )
    await db.query(
      'update floor_states set released=false where season_id=$1 and grade=$2 and floor_number=7',
      [season.id, cls.campaign_grade],
    )
    await db.query(
      "insert into objective_progress(objective_id,student_id,status,verified_by) select o.id,s.user_id,'complete',$3 from objectives o join classrooms c on c.campaign_grade=o.grade join students s on s.classroom_id=c.id join app_users u on u.id=s.user_id where o.season_id=$1 and o.grade=$2 and o.floor_number=3 and not o.optional and u.active on conflict(objective_id,student_id) do update set status='complete',verified_by=excluded.verified_by",
      [season.id, cls.campaign_grade, cls.teacher_id],
    )
    await db.tx((q) => reconcile(q, season.id, cls.campaign_grade, now))
    assert.equal(
      (
        await db.query(
          'select boss_defeated_at from floor_states where season_id=$1 and grade=$2 and floor_number=3',
          [season.id, cls.campaign_grade],
        )
      )[0].boss_defeated_at,
      null,
    )
    assert.equal(
      (
        await db.query(
          'select released from floor_states where season_id=$1 and grade=$2 and floor_number=7',
          [season.id, cls.campaign_grade],
        )
      )[0].released,
      false,
    )
    delete c.bossOverrides['3']
    await db.query(
      'update season_calendars set config=$3::jsonb where season_id=$1 and grade=$2',
      [season.id, cls.campaign_grade, JSON.stringify(c)],
    )
    await db.tx((q) => reconcile(q, season.id, cls.campaign_grade, now))
    assert.ok(
      (
        await db.query(
          'select boss_defeated_at from floor_states where season_id=$1 and grade=$2 and floor_number=3',
          [season.id, cls.campaign_grade],
        )
      )[0].boss_defeated_at,
    )
    c.paused = true
    await db.query(
      'update season_calendars set config=$3::jsonb where season_id=$1 and grade=$2',
      [season.id, cls.campaign_grade, JSON.stringify(c)],
    )
    assert.equal(
      (await db.tx((q) => reconcile(q, season.id, cls.campaign_grade, now)))
        .events.length,
      0,
    )
    const pupil = await newStudent(db)
    if (second) {
      const req = crypto.randomUUID()
      await Promise.all([
        db.tx((q) =>
          awardXp(q, {
            studentId: pupil.user_id,
            delta: 7,
            actorId: cls.teacher_id,
            requestId: req,
          }),
        ),
        second.tx((q) =>
          awardXp(q, {
            studentId: pupil.user_id,
            delta: 7,
            actorId: cls.teacher_id,
            requestId: req,
          }),
        ),
      ])
      assert.equal(
        (
          await db.query('select xp from students where user_id=$1', [
            pupil.user_id,
          ])
        )[0].xp,
        7,
      )
      await Promise.all([
        db.tx((q) => checkAchievements(q, pupil.user_id, ['xp'])),
        second.tx((q) => checkAchievements(q, pupil.user_id, ['xp'])),
      ])
      assert.equal(
        (
          await db.query(
            "select * from achievements_earned where student_id=$1 and achievement_id='ach-first-xp'",
            [pupil.user_id],
          )
        ).length,
        1,
      )
    }
  } finally {
    await second?.close()
    await db.close()
  }
})

test('scheduler requires a configured exact secret and boss availability uses the existing cinematic queue', () => {
  assert.equal(schedulerAuthorized(undefined, 'Bearer secret'), false)
  assert.equal(schedulerAuthorized('secret', null), false)
  assert.equal(schedulerAuthorized('secret', 'Bearer secrex'), false)
  assert.equal(schedulerAuthorized('secret', 'Bearer secret'), true)
  const item = {
    id: 'intro-3',
    kind: 'boss-introduction',
    headline: 'Encounter available',
    body: 'The chamber is ready.',
  }
  assert.equal(buildSegment(item).tier, 'stage')
  assert.equal(buildSegment(item).key, buildSegment(item).key)
})

test('unapplied migration is detected without writes', async () => {
  const { emptyDb } = await import('./helpers.ts')
  const db = await emptyDb()
  try {
    assert.equal(await calendarReady(db), false)
    assert.deepEqual(await reconcile(db, crypto.randomUUID(), '6th'), {
      unavailable: true,
      events: [],
    })
  } finally {
    await db.close()
  }
})

test('comparable recheck requires closed canonical evidence and revised records stop new eligibility', async () => {
  const { launchFromBank, addQuestion, submit, control } =
    await import('../src/lib/cfu/server.ts')
  const { academicEligibility } = await import('../src/lib/game/academic.ts')
  const db = await freshDb()
  try {
    const pupil = await newStudent(db)
    const [cls] = await db.query(
      'select grade,teacher_id from classrooms where id=$1',
      [pupil.classroom_id],
    )
    const [bank] = await db.query(
      "select q.id,q.lesson_id from cfu_questions q join cfu_lessons l on l.id=q.lesson_id where l.grade=$1 and q.kind='multiple' and q.variant='primary' and not q.archived order by l.display_order limit 1",
      [parseInt(cls.grade)],
    )
    const primary = await db.tx((q) =>
      launchFromBank(
        q,
        cls.teacher_id,
        pupil.classroom_id,
        bank.lesson_id,
        bank.id,
      ),
    )
    const [a] = await db.query(
      'select choices,correct_choice from live_questions where id=$1',
      [primary],
    )
    await db.tx((q) =>
      submit(q, pupil.user_id, primary, {
        round: 1,
        attempt: 1,
        answer: a.choices[(a.correct_choice + 1) % a.choices.length],
      }),
    )
    await db.tx((q) => control(q, cls.teacher_id, primary, 'close'))
    const alternate = await db.tx((q) =>
      addQuestion(q, cls.teacher_id, bank.id, 'recheck'),
    )
    const recheck = await db.tx((q) =>
      launchFromBank(
        q,
        cls.teacher_id,
        pupil.classroom_id,
        bank.lesson_id,
        alternate,
      ),
    )
    const [b] = await db.query(
      'select choices,correct_choice from live_questions where id=$1',
      [recheck],
    )
    await db.tx((q) =>
      submit(q, pupil.user_id, recheck, {
        round: 1,
        attempt: 1,
        answer: b.choices[b.correct_choice],
      }),
    )
    assert.equal((await academicEligibility(db, pupil.user_id)).improved, false)
    await db.tx((q) => control(q, cls.teacher_id, recheck, 'close'))
    assert.equal((await academicEligibility(db, pupil.user_id)).improved, true)
    assert.equal(
      (
        await db.query(
          "select * from announcements where is_public and headline like '%Unexpected Character%'",
        )
      ).length,
      0,
    )
    await db.query(
      'update live_responses set correct=true where question_id=$1',
      [primary],
    )
    assert.equal((await academicEligibility(db, pupil.user_id)).improved, false)
    await db.query("update seasons set status='archived' where status='active'")
    assert.equal((await academicEligibility(db, pupil.user_id)).project, false)
  } finally {
    await db.close()
  }
})
