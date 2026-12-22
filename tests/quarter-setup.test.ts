// Sprint 13 · Quarterly Setup Wizard and rollover preview. Fictional data only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb, uuid } from './helpers.ts'
import { saveQuarterDraft, previewQuarter, activateQuarter, cancelQuarterDraft, normalizeConfig } from '../src/lib/intake/quarter.ts'
import { rolloverPreview } from '../src/lib/season/rollover.ts'
import type { SessionUser } from '../src/lib/auth.ts'
import type { Db } from '../src/lib/db.ts'

const people = async (db: Db) => {
  const [a] = await db.query<{ id: string }>(`select id from app_users where role='admin' limit 1`)
  const [t] = await db.query<{ id: string }>(`select id from app_users where role='teacher' limit 1`)
  return { admin: { id: a.id, role: 'admin' } as SessionUser, teacher: { id: t.id, role: 'teacher' } as SessionUser, teacherId: t.id }
}
const cfg = (teacherId: string, extra: Record<string, unknown> = {}) => ({
  name: 'Quarter Three Test', reportingPeriod: 'Q3', theme: 'Fictional', startsOn: '2027-01-11', endsOn: '2027-03-26',
  holidays: ['2027-01-18', '2027-02-15'], grades: ['6th', '7th'], keepClassrooms: [],
  newClassrooms: [{ name: 'New Seventh P9', grade: '7th', period: '9', teacherId }], carryXp: false, copyObjectives: true, automationPaused: true, ...extra,
})
const totals = (db: Db) => db.query<Record<string, number>>(`select (select count(*)::int from xp_events) xp_events, (select count(*)::int from achievements_earned) ach,
  (select count(*)::int from inventory) inv, (select coalesce(sum(lifetime_xp),0)::int from students) lifetime, (select count(*)::int from students) students,
  (select count(*)::int from objective_progress) progress, (select count(*)::int from seasons) seasons`).then(r => r[0])

// Classroom experience Phase B: the season is school-wide, so a teacher may run the quarterly transition only when no
// other teacher has active classes (src/lib/season/authority.ts). With a second teacher's active class present, a
// teacher is refused exactly as before; the sole-teacher path is covered by the next test.
test('quarter: with another teacher\'s active classes, only administrators can draft, preview or activate', async () => {
  const db = await freshDb()
  try {
    const { teacher, teacherId } = await people(db)
    const [o] = await db.query<{ id: string }>(`insert into app_users(role,username,display_name) values ('teacher','qs-other','Other') returning id`)
    await db.query(`insert into classrooms(name,grade,period,campaign_grade,teacher_id) values ('Other 8','8th','7','8th',$1)`, [o.id])
    await assert.rejects(() => db.tx(q => saveQuarterDraft(q, teacher, { config: cfg(teacherId) })), /administrator/)
    await assert.rejects(() => db.tx(q => previewQuarter(q, teacher, cfg(teacherId))), /administrator/)
    await assert.rejects(() => db.tx(q => activateQuarter(q, teacher, { planId: uuid(), requestId: uuid(), previewHash: '', confirm: '' })), /administrator/)
  } finally { await db.close() }
})

test('quarter: the only teacher with active classes can plan and activate; new classes are always their own', async () => {
  const db = await freshDb()
  try {
    const { teacher, teacherId } = await people(db)
    const [admin] = await db.query<{ id: string }>(`select id from app_users where role='admin' limit 1`)
    const before = await totals(db)
    // A draft naming another staff account as the teacher of a new class is rewritten to the planning teacher.
    const draft = await db.tx(q => saveQuarterDraft(q, teacher, { config: cfg(admin.id) }))
    const p = await db.tx(q => previewQuarter(q, teacher, cfg(admin.id)))
    assert.deepEqual(p.problems, [])
    assert.equal(p.config.newClassrooms[0].teacherId, teacherId)
    assert.deepEqual(await totals(db), before, 'drafts and previews change nothing')
    await assert.rejects(() => db.tx(q => activateQuarter(q, teacher, { planId: draft.id, requestId: uuid(), previewHash: p.hash, confirm: 'START' })), /Type START/)
    const r = await db.tx(q => activateQuarter(q, teacher, { planId: draft.id, requestId: uuid(), previewHash: p.hash, confirm: p.confirmPhrase }))
    assert.equal(r.classesCreated, 1)
    const [c] = await db.query<{ teacher_id: string }>(`select teacher_id from classrooms where name = 'New Seventh P9'`)
    assert.equal(c.teacher_id, teacherId)
    const audits = await db.query<{ actor_id: string }>(`select actor_id from audit_log where action = 'quarter.activate'`)
    assert.deepEqual(audits.map(a => a.actor_id), [teacherId])
  } finally { await db.close() }
})

test('quarter: drafts and previews change nothing; validation lists every blocking step', async () => {
  const db = await freshDb()
  try {
    const { admin, teacherId } = await people(db)
    const before = await totals(db)
    const { problems } = normalizeConfig({ name: 'x', startsOn: 'nope', grades: [], newClassrooms: [{ name: '' }] })
    assert.ok(problems.some(p => p.startsWith('Step 1')) && problems.some(p => p.startsWith('Step 2')) && problems.some(p => p.startsWith('Step 3')) && problems.some(p => p.startsWith('Step 4')))
    const draft = await db.tx(q => saveQuarterDraft(q, admin, { config: cfg(teacherId) }))
    const p = await db.tx(q => previewQuarter(q, admin, cfg(teacherId)))
    assert.deepEqual(p.problems, [])
    assert.equal(p.weeks.length, 9); assert.equal(p.weeks[0].start, '2027-01-11')
    assert.ok(p.weeks.every(w => w.start !== '2027-01-18' && w.start !== '2027-02-15'))
    assert.ok(p.rollover.reset.some(r => r.key === 'xp')); assert.ok(p.rollover.historical.some(r => r.key === 'xp_events'))
    assert.ok(p.rollover.confirm.some(r => r.key === 'archive'))
    const keep = await db.tx(q => rolloverPreview(q, { carryXp: true, copyObjectives: true }))
    assert.equal(keep.reset.length, 0); assert.ok(keep.carried.some(r => r.key === 'xp'))
    assert.deepEqual(await totals(db), before)
    const [{ status }] = await db.query<{ status: string }>('select status from quarter_plans where id=$1', [draft.id])
    assert.equal(status, 'draft')
    // Too-short quarter: nine instructional weeks do not fit.
    const short = await db.tx(q => previewQuarter(q, admin, cfg(teacherId, { endsOn: '2027-02-01' })))
    assert.ok(short.problems.some(x => /nine instructional weeks/.test(x)))
  } finally { await db.close() }
})

test('quarter: activation needs the typed phrase and an unchanged preview, is idempotent, and preserves history', async () => {
  const db = await freshDb()
  try {
    const { admin, teacherId } = await people(db)
    const [old] = await db.query<{ id: string }>(`select id from seasons where status='active'`)
    const before = await totals(db)
    const draft = await db.tx(q => saveQuarterDraft(q, admin, { config: cfg(teacherId) }))
    const p = await db.tx(q => previewQuarter(q, admin, cfg(teacherId)))
    const requestId = uuid()
    await assert.rejects(() => db.tx(q => activateQuarter(q, admin, { planId: draft.id, requestId, previewHash: p.hash, confirm: 'yes' })), /Type START/)
    await assert.rejects(() => db.tx(q => activateQuarter(q, admin, { planId: draft.id, requestId, previewHash: 'stale', confirm: p.confirmPhrase })), /changed since/)
    assert.equal((await db.query(`select id from seasons where status='active'`))[0].id, old.id)
    const r = await db.tx(q => activateQuarter(q, admin, { planId: draft.id, requestId, previewHash: p.hash, confirm: p.confirmPhrase.toLowerCase() }))
    assert.equal(r.replayed, false); assert.equal(r.classesCreated, 1); assert.equal(r.calendars, 2)
    const again = await db.tx(q => activateQuarter(q, admin, { planId: draft.id, requestId, previewHash: p.hash, confirm: p.confirmPhrase }))
    assert.equal(again.replayed, true); assert.equal(again.seasonId, r.seasonId)
    await assert.rejects(() => db.tx(q => activateQuarter(q, admin, { planId: draft.id, requestId: uuid(), previewHash: p.hash, confirm: p.confirmPhrase })), /already activated/)
    const after = await totals(db)
    for (const k of ['xp_events', 'ach', 'inv', 'lifetime', 'students', 'progress']) assert.equal(after[k], before[k], k)
    assert.equal(after.seasons, before.seasons + 1)
    assert.equal((await db.query<{ status: string }>('select status from seasons where id=$1', [old.id]))[0].status, 'archived')
    assert.equal((await db.query<{ n: number }>('select count(*)::int n from students where xp > 0'))[0].n, 0) // existing reset rule
    const cal = await db.query<{ grade: string; config: { paused: boolean; weeks: unknown[] } }>('select grade, config from season_calendars where season_id=$1 order by grade', [r.seasonId])
    assert.deepEqual(cal.map(c => c.grade), ['6th', '7th']); assert.ok(cal.every(c => c.config.paused && c.config.weeks.length === 9))
    assert.equal((await db.query(`select 1 from classrooms where name='New Seventh P9'`)).length, 1)
    // Cancelled drafts cannot be activated.
    const d2 = await db.tx(q => saveQuarterDraft(q, admin, { config: cfg(teacherId, { name: 'Another Quarter', newClassrooms: [] }) }))
    await db.tx(q => cancelQuarterDraft(q, admin, d2.id))
    const p2 = await db.tx(q => previewQuarter(q, admin, cfg(teacherId, { name: 'Another Quarter', newClassrooms: [] })))
    await assert.rejects(() => db.tx(q => activateQuarter(q, admin, { planId: d2.id, requestId: uuid(), previewHash: p2.hash, confirm: p2.confirmPhrase })), /already activated or cancelled/)
  } finally { await db.close() }
})

test('quarter: carrying XP keeps seasonal progress under the existing rule', async () => {
  const db = await freshDb()
  try {
    const { admin, teacherId } = await people(db)
    const xp = await db.query<{ s: number }>('select coalesce(sum(xp),0)::int s from students')
    const c = cfg(teacherId, { carryXp: true, newClassrooms: [] })
    const d = await db.tx(q => saveQuarterDraft(q, admin, { config: c }))
    const p = await db.tx(q => previewQuarter(q, admin, c))
    await db.tx(q => activateQuarter(q, admin, { planId: d.id, requestId: uuid(), previewHash: p.hash, confirm: p.confirmPhrase }))
    assert.equal((await db.query<{ s: number }>('select coalesce(sum(xp),0)::int s from students'))[0].s, xp[0].s)
  } finally { await db.close() }
})
