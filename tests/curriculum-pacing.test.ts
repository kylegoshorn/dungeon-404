// Sprint 18 · Quarterly Curriculum Engine — pacing and display sync. Fictional data only: the workbook is a synthetic fixture that mirrors
// the structure described in the sprint brief (see tests/fixtures/pacing-workbook.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import { buildFixtureWorkbook, quarterDates, QUARTER } from './fixtures/pacing-workbook.ts'
import type { Grade } from '../src/lib/curriculum/workbook.ts'
import { previewImport, applyImport, type ImportDecisions } from '../src/lib/curriculum/import.ts'
import { createPlan, loadPlan, pacingOp, loadEntryToDisplay, publishEntry } from '../src/lib/curriculum/pacing.ts'
import { submitBell } from '../src/lib/bell-work/server.ts'
import type { SessionUser } from '../src/lib/auth.ts'

async function setup() {
  const db = await freshDb()
  const [teacherRow] = await db.query("select id from app_users where username='demo.teacher'")
  const teacher = { id: teacherRow.id, role: 'teacher' } as SessionUser
  const cls = Object.fromEntries((await db.query('select id, campaign_grade from classrooms')).map(r => [r.campaign_grade, r.id as string])) as Record<Grade, string>
  return { db, teacher, cls }
}
const decisions = (importId: string, extra: Partial<ImportDecisions> = {}): ImportDecisions => ({
  importId, quarter: { name: 'Fixture Quarter', start: QUARTER.start, end: QUARTER.end, daysOff: QUARTER.daysOff }, grades: ['6th', '7th', '8th'], rows: {}, retire: [], ...extra,
})

async function imported() {
  const s = await setup()
  const { id } = await s.db.tx(q => previewImport(q, s.teacher, 'Fixture.xlsx', buildFixtureWorkbook()))
  const r = await s.db.tx(q => applyImport(q, s.teacher, decisions(id)))
  return { ...s, quarterId: r.quarterId }
}

test('pacing: classes progress independently; App Creation Day 4 can become flex; closures shift safely; overfill warns; history is fixed', async () => {
  const { db, teacher, cls, quarterId } = await imported()
  try {
    const [p2] = await db.query(`insert into classrooms(name, grade, period, campaign_grade, teacher_id) values ('8th Grade · Period 2','8th','2','8th',$1) returning id`, [teacher.id])
    for (const c of [cls['6th'], cls['8th'], p2.id]) await db.tx(q => createPlan(q, teacher, c, quarterId))
    await assert.rejects(() => db.tx(q => createPlan(q, teacher, cls['8th'], quarterId)), /already has a pacing plan/)
    const plan6 = await loadPlan(db, teacher, cls['6th'], '2027-01-05')
    assert.equal(plan6.entries!.length, 44)
    assert.deepEqual(plan6.entries!.map(e => e.plannedDate), quarterDates(), 'the plan starts exactly on the guide’s dates')
    // Nothing auto-completes by date.
    const late = await loadPlan(db, teacher, cls['6th'], '2027-02-01')
    assert.equal(late.standing!.behind, 18); assert.equal(late.entries!.filter(e => e.status === 'completed').length, 0)
    // Period 1 inserts a review day; period 2 is untouched.
    const p1 = await loadPlan(db, teacher, cls['8th'])
    const after5 = p1.entries![4]
    const prev = await pacingOp(db, teacher, cls['8th'], { op: 'insert', afterId: after5.id, kind: 'review', label: '' }, { apply: false })
    assert.ok(prev.preview.changes.length > 30); assert.equal(prev.preview.overflow.length, 1)
    assert.match(prev.preview.warnings[0], /no longer fit/)
    assert.equal((await loadPlan(db, teacher, cls['8th'])).entries!.length, 44, 'preview saves nothing')
    await db.tx(q => pacingOp(q, teacher, cls['8th'], { op: 'insert', afterId: after5.id, kind: 'review', label: '' }, { apply: true, version: prev.version }))
    const [a, b] = [await loadPlan(db, teacher, cls['8th']), await loadPlan(db, teacher, p2.id)]
    assert.equal(a.entries!.length, 45); assert.equal(a.entries!.at(-1)!.plannedDate, null, 'overflow keeps the entry, without a date')
    assert.equal(b.entries!.length, 44); assert.deepEqual(b.entries!.map(e => e.plannedDate), quarterDates())
    await assert.rejects(() => db.tx(q => pacingOp(q, teacher, cls['8th'], { op: 'skip', id: a.entries![2].id }, { apply: true, version: prev.version })), /changed since this preview/)
    // Sixth grade: App Creation Day 4 not needed → flex, no dates move.
    const day4 = plan6.entries!.find(e => /App Creation Day 4/.test(e.label))!
    const flex = await pacingOp(db, teacher, cls['6th'], { op: 'to-flex', id: day4.id }, { apply: false })
    assert.equal(flex.preview.changes.length, 0)
    await db.tx(q => pacingOp(q, teacher, cls['6th'], { op: 'to-flex', id: day4.id }, { apply: true, version: flex.version }))
    // Complete day 1, then a snow day on Jan 6 shifts the rest; the completed day stays.
    const six = (await loadPlan(db, teacher, cls['6th'])).entries!
    const v1 = (await loadPlan(db, teacher, cls['6th'])).plan!.version
    await db.tx(q => pacingOp(q, teacher, cls['6th'], { op: 'complete', id: six[0].id, on: '2027-01-05' }, { apply: true, version: v1 }))
    const snow = await pacingOp(db, teacher, cls['6th'], { op: 'closure', date: '2027-01-06' }, { apply: false })
    assert.equal(snow.preview.changes[0].before, '2027-01-06'); assert.equal(snow.preview.changes[0].after, '2027-01-07')
    await db.tx(q => pacingOp(q, teacher, cls['6th'], { op: 'closure', date: '2027-01-06' }, { apply: true, version: snow.version }))
    const shifted = (await loadPlan(db, teacher, cls['6th'])).entries!
    assert.equal(shifted[0].plannedDate, '2027-01-05'); assert.equal(shifted[0].status, 'completed')
    assert.ok(!shifted.some(e => e.plannedDate === '2027-01-06'))
    assert.ok(shifted.some(e => /Day 4/.test(e.label) && e.kind === 'flex'))
    // History cannot be rewritten; skipping needs confirmation.
    const v = (await loadPlan(db, teacher, cls['6th'])).plan!.version
    await assert.rejects(() => pacingOp(db, teacher, cls['6th'], { op: 'postpone', id: shifted[0].id }, { apply: false }), /history cannot be postponed/)
    await assert.rejects(() => db.tx(q => pacingOp(q, teacher, cls['6th'], { op: 'skip', id: shifted[3].id }, { apply: true, version: v })), /Confirm the skip/)
    await db.tx(q => pacingOp(q, teacher, cls['6th'], { op: 'skip', id: shifted[3].id }, { apply: true, version: v, confirm: true }))
    assert.equal((await loadPlan(db, teacher, cls['6th'])).entries![3].status, 'skipped')
    // Another teacher cannot see or change this plan.
    const [other] = await db.query("insert into app_users(role,username,display_name) values('teacher','pace-other','Other') returning id")
    await assert.rejects(() => loadPlan(db, { id: other!.id, role: 'teacher' } as SessionUser, cls['6th']))
  } finally { await db.close() }
})

test('display sync: Typing.com and exams create no Bell Work; optional stays optional; required uses the class schedule; notes stay private', async () => {
  const { db, teacher, cls, quarterId } = await imported()
  try {
    await db.query("update seasons set starts_on='2027-01-04', ends_on='2027-03-12' where status='active'")
    for (const c of [cls['6th'], cls['7th'], cls['8th']]) await db.tx(q => createPlan(q, teacher, c, quarterId))
    const entry = async (c: string, f: (e: any) => boolean) => (await loadPlan(db, teacher, c)).rows!.find(f)
    const publish = async (c: string, e: any) => {
      const [cur] = await db.query('select version from classroom_lessons where classroom_id=$1', [c])
      const d = await db.tx(q => loadEntryToDisplay(q, teacher, c, e.id, 'automatic', cur?.version ?? 0))
      return db.tx(q => publishEntry(q, teacher, c, e.id, d.version, String(e.planned_date).slice(0, 10)))
    }
    // 6th grade, Typing.com: published display, no Bell Work session.
    const six = await entry(cls['6th'], e => e.day_number === 2)
    const r6 = await publish(cls['6th'], six)
    assert.equal(r6.sessionId, null)
    assert.equal((await db.query('select count(*)::int n from bell_sessions where classroom_id=$1', [cls['6th']]))[0].n, 0)
    const [pub6] = await db.query('select published from classroom_lessons where classroom_id=$1', [cls['6th']])
    assert.equal(pub6.published.openingMode, 'typing'); assert.match(pub6.published.typingReminder, /Typing/)
    // 7th orientation: no session; Day 27: LGI location on the projector snapshot; optional wrap-up stays optional.
    assert.equal((await publish(cls['7th'], await entry(cls['7th'], e => e.day_number === 1))).sessionId, null)
    const lgi = await entry(cls['7th'], e => e.day_number === 27)
    const r27 = await publish(cls['7th'], lgi)
    assert.ok(r27.sessionId)
    const [pub7] = await db.query('select published, published_source from classroom_lessons where classroom_id=$1', [cls['7th']])
    assert.equal(pub7.published.location, 'LGI Room')
    assert.ok(!JSON.stringify(pub7.published).includes('reserved'), 'teacher notes never reach the projector')
    const [session] = await db.query("select snapshot, deadline, opens_at, to_char(deadline at time zone 'America/Indiana/Indianapolis','HH24:MI') as due from bell_sessions where id=$1", [r27.sessionId])
    assert.equal(session.snapshot.body.bellWork, pub7.published.bellWork, 'projector and student devices show the same question')
    assert.equal(session.due, '11:30', 'Friday Feb 12: 7.3 standard bell 11:27 + 3 minutes')
    assert.equal((await db.query("select count(*)::int n from bell_roster where session_id=$1 and disposition='required'", [r27.sessionId]))[0].n > 0, true)
    // Wednesday schedule is automatic (8th period 1: 09:55 bell → 09:58).
    const wed = await entry(cls['8th'], e => String(e.planned_date).slice(0, 10) === '2027-01-06')
    const r8 = await publish(cls['8th'], wed)
    const [s8] = await db.query("select to_char(deadline at time zone 'America/Indiana/Indianapolis','HH24:MI') as due, to_char(opens_at at time zone 'America/Indiana/Indianapolis','HH24:MI') as opens from bell_sessions where id=$1", [r8.sessionId])
    assert.deepEqual([s8.opens, s8.due], ['09:40', '09:58'])
    // Optional wrap-up (same day as the final): offered, never required, submissions accepted.
    await db.query("update pacing_entries set published_at=now() where classroom_id=$1 and label like 'Day 38%'", [cls['7th']])
    const wrap = await entry(cls['7th'], e => /Wrap-Up/.test(e.label))
    const rw = await publish(cls['7th'], wrap)
    const roster = await db.query('select student_id, disposition from bell_roster where session_id=$1', [rw.sessionId])
    assert.ok(roster.length > 0 && roster.every(r => r.disposition === 'not required'))
    await db.query("update bell_sessions set opens_at=now()-interval '1 hour', deadline=now()+interval '1 hour', closes_at=now()+interval '2 hours' where id=$1", [rw.sessionId])
    await db.query("update bell_roster set deadline=now()+interval '1 hour', closes_at=now()+interval '2 hours' where session_id=$1", [rw.sessionId])
    const saved = await db.tx(q => submitBell(q, { id: roster[0].student_id, role: 'student' } as SessionUser, rw.sessionId!, 'An optional fictional reflection.', 0))
    assert.equal(saved.status, 'on time')
    // A published entry is history: it cannot be moved, and publishing a different entry needs its own draft.
    const v = (await loadPlan(db, teacher, cls['7th'])).plan!.version
    await assert.rejects(() => pacingOp(db, teacher, cls['7th'], { op: 'move', id: lgi!.id, to: '2027-03-01' }, { apply: false, version: v }), /history cannot be moved/)
    const other = await entry(cls['7th'], e => e.day_number === 30)
    const [cur] = await db.query('select version from classroom_lessons where classroom_id=$1', [cls['7th']])
    await assert.rejects(() => db.tx(q => publishEntry(q, teacher, cls['7th'], other!.id, cur.version, String(other!.planned_date).slice(0, 10))), /different lesson/)
  } finally { await db.close() }
})

test('Boss checkpoint alignment is a preview: reports week conflicts and missing Boss days without changing anything', async () => {
  const { bossAlignment, BOSS_CHECKPOINTS } = await import('../src/lib/curriculum/boss.ts')
  assert.deepEqual(BOSS_CHECKPOINTS, { '6th': [13, 24, 43], '7th': [13, 29, 38], '8th': [8, 23, 40] })
  const dates = quarterDates()
  const items = [
    { day_number: 8, title: 'Boss Battle 1', world: 'World 1 · Boot Sector' },
    { day_number: 23, title: 'Review game', world: 'World 2 · Code Caverns' },
  ]
  const rows = bossAlignment('8th', items, d => d === 40 ? dates[dates.length - 1] : dates[d - 1], dates)
  assert.equal(rows.length, 3)
  assert.equal(rows[0].week, 2); assert.match(rows[0].conflicts.join(), /week 2; the game's encounter is week 3/)
  assert.match(rows[1].conflicts.join(), /not titled as a Boss Battle/)
  assert.match(rows[2].conflicts.join(), /No Day 40/)
  assert.equal(rows[2].week, 9)
})
