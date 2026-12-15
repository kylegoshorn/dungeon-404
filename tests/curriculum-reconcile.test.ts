// Sprint 19 · Curriculum re-import reconciliation. Fictional data only (synthetic fixture workbook).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import { buildFixtureWorkbook, QUARTER } from './fixtures/pacing-workbook.ts'
import type { Grade } from '../src/lib/curriculum/workbook.ts'
import { previewImport, applyImport, loadImport, type ImportDecisions } from '../src/lib/curriculum/import.ts'
import { createPlan, loadPlan, pacingOp } from '../src/lib/curriculum/pacing.ts'
import { reconcileOverview, reconcilePreview, reconcileApply } from '../src/lib/curriculum/reconcile.ts'
import { reconcile, projectBase, summarizeGrade, type PlanItem } from '../src/lib/curriculum/reconcile-model.ts'
import type { Entry } from '../src/lib/curriculum/pacing-model.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const decisions = (importId: string, extra: Partial<ImportDecisions> = {}): ImportDecisions => ({
  importId, quarter: { name: 'Fixture Quarter', start: QUARTER.start, end: QUARTER.end, daysOff: QUARTER.daysOff }, grades: ['6th', '7th', '8th'], rows: {}, retire: [], ...extra,
})
// The revised guide: one more sixth-grade makeup day, App Creation shortened to three days, a lesson renamed,
// and a seventh-grade question and location changed.
const revised = () => buildFixtureWorkbook(s => {
  const i = s.sixth.findIndex(r => r.day === 20)
  s.sixth.splice(i + 1, 0, { date: s.sixth[i + 1].date, day: null, title: 'Makeup Day (after L12)', opening: 'Typing.com — 3 minutes' })
  s.sixth.splice(s.sixth.findIndex(r => /App Creation Day 4/.test(r.title)), 1)
  s.sixth[s.sixth.findIndex(r => r.day === 30)].title = 'Fixture 6th lesson 30 — Variables'
  const q = s.seventh.find(r => r.day === 10)!; q.bell = 'Fixture 7th revised question 10'
  const l = s.seventh.find(r => r.day === 27)!; l.notes = 'Location: Library Commons (reserved)'
})

test('reconcile model: history never changes; early additions go next; reorder; overflow names flex days', () => {
  const dates = ['2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-11']
  const e = (id: string, item: string | null, pos: number, date: string | null, extra: Partial<Entry> = {}): Entry =>
    ({ id, itemId: item, kind: 'lesson', origin: item ? 'curriculum' : 'inserted', label: `L${pos}`, position: pos, plannedDate: date, sameDay: false, status: 'planned', completedOn: null, publishedAt: null, ...extra })
  const it = (id: string, sequence: number, extra: Partial<PlanItem> = {}): PlanItem => ({ id, sequence, kind: 'lesson', dayNumber: sequence, title: `T${sequence}`, retired: false, ...extra })
  const entries = [
    e('a', 'i1', 1, '2027-01-05', { status: 'completed', completedOn: '2027-01-05', label: 'Day 1 · T1' }),
    e('b', 'i2', 2, '2027-01-06', { publishedAt: '2027-01-06T13:00:00Z', label: 'Day 2 · T2' }),
    e('c', 'i4', 3, '2027-01-07', { label: 'Day 4 · T4' }),
    e('d', 'i3', 4, '2027-01-08', { label: 'Day 3 · T3' }),
    e('f', null, 5, '2027-01-11', { kind: 'flex', label: 'Flex day' }),
  ]
  // i0 is new but earlier than the class has reached; i5 is new at the end; i2 was renamed after publication.
  const items = [it('i0', 0, { title: 'Warm-up' }), it('i1', 1), it('i2', 2, { title: 'T2 renamed' }), it('i3', 3), it('i4', 4), it('i5', 5)]
  const r = reconcile(entries, items, dates, '2027-01-07')
  const types = r.proposals.map(p => p.id).sort()
  assert.deepEqual(types, ['add:i0', 'add:i5', 'reorder'], 'no update for the published entry; reorder for T4/T3')
  const early = r.proposals.find(p => p.id === 'add:i0')!
  assert.match(early.note!, /placed next instead of in the past/)
  for (const id of ['a', 'b']) assert.deepEqual(r.entries.find(x => x.id === id), entries.find(x => x.id === id), `history entry ${id} unchanged`)
  assert.deepEqual(r.entries.slice(2).map(x => x.label), ['Day 0 · Warm-up', 'Day 3 · T3', 'Flex day', 'Day 4 · T4', 'Day 5 · T5'], 'the flex day travels with the lesson it followed')
  assert.equal(r.overflow.length, 2, 'five planned entries, three free dates')
  assert.match(r.warnings.join(' '), /could fit by converting planned flex day/)
  // Only some proposals selected: the rest of the plan stays.
  const some = reconcile(entries, items, dates, '2027-01-07', new Set(['add:i5']))
  assert.deepEqual(some.entries.map(x => x.label), ['Day 1 · T1', 'Day 2 · T2', 'Day 4 · T4', 'Day 3 · T3', 'Flex day', 'Day 5 · T5'])
  assert.equal(projectBase('App Creation Day 4 (if needed)'), 'App Creation')
  assert.equal(projectBase('Podcast Project Day 2 — Record and Edit'), 'Podcast Project')
  assert.equal(projectBase('Makeup Day 2 (after L20)'), null)
})

test('reconcile: revised guide → preview per class → apply to one sixth-grade class only; history and Bell Work untouched; idempotent', async () => {
  const db = await freshDb()
  try {
    const [t] = await db.query("select id from app_users where username='demo.teacher'")
    const teacher = { id: t.id, role: 'teacher' } as SessionUser
    const cls = Object.fromEntries((await db.query('select id, campaign_grade from classrooms')).map(r => [r.campaign_grade, r.id as string])) as Record<Grade, string>
    const [p7] = await db.query(`insert into classrooms(name, grade, period, campaign_grade, teacher_id) values ('6th Grade · Period 7','6th','7','6th',$1) returning id`, [teacher.id])
    const first = await db.tx(q => previewImport(q, teacher, 'Fixture.xlsx', buildFixtureWorkbook()))
    const { quarterId } = await db.tx(q => applyImport(q, teacher, decisions(first.id)))
    for (const c of [cls['6th'], p7.id, cls['7th']]) await db.tx(q => createPlan(q, teacher, c, quarterId))
    // Period 5 has taught three days: two completed, one published.
    let plan = await loadPlan(db, teacher, cls['6th'], '2027-01-07')
    for (const e of plan.entries!.slice(0, 2)) { const v = (await loadPlan(db, teacher, cls['6th'])).plan!.version; await db.tx(q => pacingOp(q, teacher, cls['6th'], { op: 'complete', id: e.id, on: e.plannedDate! }, { apply: true, version: v })) }
    await db.query("update pacing_entries set published_at=now() where id=$1", [plan.entries![2].id])
    const histIds = (await db.query(`select id from pacing_entries where classroom_id=$1 and (status<>'planned' or published_at is not null)`, [cls['6th']])).map(r => r.id)
    assert.equal(histIds.length, 3)
    const history = async () => JSON.stringify(await db.query(`select id, planned_date::text, status, label, kind, completed_on::text, published_at from pacing_entries where id = any($1::uuid[]) order by id`, [histIds]))
    const protectedRows = async () => JSON.stringify(await Promise.all(['bell_sessions', 'bell_responses', 'classroom_lessons', 'bell_evaluations', 'bell_week_grades'].map(async tb => (await db.query(`select md5(coalesce(string_agg(t::text, '|' order by t::text), '')) h from ${tb} t`))[0].h)))
    const h0 = await history(), p0 = await protectedRows()
    // Re-import the revised guide: the review shows what changed, including the shorter project.
    const second = await db.tx(q => previewImport(q, teacher, 'Fixture_v2.xlsx', revised()))
    const prev = await loadImport(db, teacher, second.id)
    const s6 = summarizeGrade(prev.parsed.plans['6th']!, prev.parsed.workbook.grades['6th']!.rows, prev.parsed.existing?.['6th'], prev.parsed.workbook.quarter.instructionalDays)
    assert.deepEqual(s6.newLessons, ['Makeup Day (after L12)'])
    assert.deepEqual(s6.retiredCandidates, ['App Creation Day 4 (if needed)'])
    assert.deepEqual(s6.durations, [{ project: 'App Creation', before: 4, after: 3 }])
    const s7 = summarizeGrade(prev.parsed.plans['7th']!, prev.parsed.workbook.grades['7th']!.rows, prev.parsed.existing?.['7th'], 44)
    assert.equal(s7.bellWork.length, 1); assert.match(s7.bellWork[0].after, /revised question 10/)
    assert.equal(s7.locations.length, 1); assert.equal(s7.locations[0].after, 'Library Commons')
    const day4 = prev.parsed.plans['6th']!.notInWorkbook[0].id
    const renamed = prev.parsed.plans['6th']!.rows.find(r => /Variables/.test(r.title))!
    await db.tx(q => applyImport(q, teacher, decisions(second.id, { retire: [day4], rows: { [renamed.key]: { action: 'update' } } })))
    assert.equal(await history(), h0, 'applying the curriculum does not touch class plans')
    // Overview: both sixth-grade classes are affected; seventh grade has nothing structural to change.
    const all = await reconcileOverview(db, teacher, { today: '2027-01-07' })
    const a = all.find(x => x.classroomId === cls['6th'])!, b = all.find(x => x.classroomId === p7.id)!
    for (const x of [a, b]) assert.deepEqual(x.proposals.map(p => p.type).sort(), ['add', 'retire', 'update'])
    assert.equal(all.find(x => x.classroomId === cls['7th'])!.proposals.length, 0)
    // Apply everything to Period 5 only.
    const ids = a.proposals.map(p => p.id)
    await assert.rejects(() => db.tx(q => reconcileApply(q, teacher, { classroomId: cls['6th'], version: a.version, accept: ids } as any, '2027-01-07')), /Invalid input/)
    await assert.rejects(() => db.tx(q => reconcileApply(q, teacher, { classroomId: cls['6th'], version: a.version + 5, accept: ids, confirm: true }, '2027-01-07')), /changed since the preview/)
    const preview = await reconcilePreview(db, teacher, cls['6th'], ids, '2027-01-07')
    assert.ok(preview.changes.length > 0)
    const res = await db.tx(q => reconcileApply(q, teacher, { classroomId: cls['6th'], version: a.version, accept: ids, confirm: true }, '2027-01-07'))
    assert.equal(res.added, 1)
    assert.equal(await history(), h0, 'completed and published entries are unchanged')
    assert.equal(await protectedRows(), p0, 'snapshots, Bell Work, responses and grades unchanged')
    plan = await loadPlan(db, teacher, cls['6th'], '2027-01-07')
    const labels = plan.entries!.map(e => e.label)
    assert.ok(labels.indexOf('Makeup Day (after L12)') === labels.findIndex(l => /^Day 20 /.test(l)) + 1, 'new makeup day right after Day 20')
    assert.ok(labels.some(l => /Day 30 · Fixture 6th lesson 30 — Variables/.test(l)))
    assert.equal(plan.entries!.find(e => /App Creation Day 4/.test(e.label))!.status, 'skipped', 'retired lesson kept, skipped')
    // Period 7 is untouched until the teacher chooses.
    const b2 = (await reconcileOverview(db, teacher, { today: '2027-01-07' })).find(x => x.classroomId === p7.id)!
    assert.equal(b2.version, b.version); assert.equal(b2.proposals.length, 3)
    // Idempotent: nothing more to propose for Period 5, and the same request again is refused as stale.
    const a2 = (await reconcileOverview(db, teacher, { today: '2027-01-07' })).find(x => x.classroomId === cls['6th'])!
    assert.equal(a2.proposals.length, 0)
    await assert.rejects(() => db.tx(q => reconcileApply(q, teacher, { classroomId: cls['6th'], version: a2.version, accept: ids, confirm: true }, '2027-01-07')), /no longer apply/)
    // Another teacher cannot reconcile this class.
    const [other] = await db.query("insert into app_users(role,username,display_name) values('teacher','rec-other','Other') returning id")
    await assert.rejects(() => reconcilePreview(db, { id: other.id, role: 'teacher' } as SessionUser, p7.id, []))
  } finally { await db.close() }
})
