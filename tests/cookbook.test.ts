// Phase D · The Anarchist's Cookbook. Fictional data only; the clock is pinned (no dependence on the real date).
import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { freshDb } from './helpers.ts'
import { buildFixtureWorkbook, QUARTER } from './fixtures/pacing-workbook.ts'
import { previewImport, applyImport, type ImportDecisions } from '../src/lib/curriculum/import.ts'
import { createPlan, pacingOp } from '../src/lib/curriculum/pacing.ts'
import { previewOp, movableFrom, type Entry } from '../src/lib/curriculum/pacing-model.ts'
import { gradeDisplay, publishGradeLesson } from '../src/lib/curriculum/grade-display.ts'
import { cleanNotes, masterOrderFor, moveItem, sequenceCsv, weekOf } from '../src/lib/cookbook/model.ts'
import { cookbookView, cookbookLesson, saveNotes, addReflection, saveLessonScoped, planReorder, undoReorder, cookbookBackup, sequenceExport, restoreNotes, clearQuarterVersion } from '../src/lib/cookbook/server.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const src = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const pin = (iso: string) => mock.timers.enable({ apis: ['Date'], now: new Date(iso) })

async function setup() {
  const db = await freshDb()
  const [tr] = await db.query("select id from app_users where username='demo.teacher'")
  const teacher = { id: tr.id, role: 'teacher' } as SessionUser
  const [c8] = await db.query("select id from classrooms where campaign_grade='8th'")
  const [p2] = await db.query(`insert into classrooms(name, grade, period, campaign_grade, teacher_id) values ('8th Grade · Period 2','8th','2','8th',$1) returning id`, [teacher.id])
  const dec = (importId: string): ImportDecisions => ({ importId, quarter: { name: 'Fixture Quarter', ...QUARTER }, grades: ['6th', '7th', '8th'], rows: {}, retire: [] })
  const { id } = await db.tx(q => previewImport(q, teacher, 'Fixture.xlsx', buildFixtureWorkbook()))
  const r = await db.tx(q => applyImport(q, teacher, dec(id)))
  for (const c of [c8.id, p2.id]) await db.tx(q => createPlan(q, teacher, c, r.quarterId))
  return { db, teacher, classes: [c8.id as string, p2.id as string], quarterId: r.quarterId as string }
}

const E = (id: string, position: number, o: Partial<Entry> = {}): Entry => ({ id, itemId: id, kind: 'lesson', origin: 'curriculum', label: id, position, plannedDate: null, sameDay: false, status: 'planned', completedOn: null, publishedAt: null, ...o })

test('pure: reorder keeps ids, relays dates and refuses touching taught or published history', () => {
  const dates = ['2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-11']
  const base = [E('a', 1, { plannedDate: dates[0], status: 'completed', completedOn: dates[0] }), E('b', 2, { plannedDate: dates[1], publishedAt: '2027-01-06T12:00:00Z' }), E('c', 3, { plannedDate: dates[2] }), E('d', 4, { plannedDate: dates[3] }), E('e', 5, { plannedDate: dates[4] })]
  assert.equal(movableFrom(base), 2, 'everything after the last taught or published entry is movable')
  const p = previewOp(base, dates, { op: 'reorder', order: ['e', 'c', 'd'] })
  assert.deepEqual(p.entries.map(e => e.id), ['a', 'b', 'e', 'c', 'd'], 'same ids, new order')
  assert.deepEqual(p.entries.map(e => e.position), [1, 2, 3, 4, 5], 'display sequence renumbered')
  assert.deepEqual(p.entries.map(e => e.plannedDate), dates, 'upcoming dates follow the new order')
  assert.equal(p.entries[0].status, 'completed'); assert.equal(p.entries[1].publishedAt, '2027-01-06T12:00:00Z')
  assert.throws(() => previewOp(base, dates, { op: 'reorder', order: ['b', 'c', 'd', 'e'] }), /Only upcoming lessons/)
  assert.throws(() => previewOp(base, dates, { op: 'reorder', order: ['c', 'd'] }), /every upcoming lesson/)
  assert.throws(() => previewOp(base, dates, { op: 'reorder', order: ['c', 'c', 'd'] }), /every upcoming lesson/)
  const same = previewOp(base, dates, { op: 'reorder', order: ['c', 'd', 'e'] })
  assert.equal(same.changes.length, 0, 'unchanged order moves nothing')
})

test('pure: helpers for moving, master order, notes, weeks and the shareable CSV', () => {
  assert.deepEqual(moveItem(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b'])
  assert.deepEqual(moveItem(['a', 'b', 'c'], 0, 5), ['a', 'b', 'c'], 'out of range is a no-op')
  assert.deepEqual(masterOrderFor(['x', 'a', 'y', 'b', 'c'], ['a', 'b', 'c'], ['c', 'a', 'b']), ['x', 'c', 'y', 'a', 'b'], 'unmoved lessons keep their places')
  assert.deepEqual(cleanNotes({ reminders: ' Bring cables ', mistakes: '' }), { reminders: ' Bring cables ' })
  assert.throws(() => cleanNotes({ secret: 'x' }), /Unknown note section/)
  assert.throws(() => cleanNotes({ reminders: 'x'.repeat(6001) }), /6,000/)
  const dates = Array.from({ length: 12 }, (_, i) => `d${i}`)
  assert.deepEqual([weekOf(dates, 'd0'), weekOf(dates, 'd4'), weekOf(dates, 'd5'), weekOf(dates, 'zz')], [1, 1, 2, null])
  const csv = sequenceCsv([{ position: 1, key: 'k', kind: 'lesson', title: '=HYPERLINK("x")', plannedDate: '2027-01-05', week: 1, status: 'planned' }])
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/, 'formula-like titles are neutralised')
})

test('Cookbook view: grade sequence with dates, weeks, status and which lessons are movable', async () => {
  pin('2027-01-07T14:00:00Z')
  const { db, teacher } = await setup()
  try {
    const v = (await cookbookView(db, teacher, '8th'))!
    assert.ok(v.consistent, 'both 8th grade plans share one sequence')
    assert.equal(v.classes.length, 2)
    assert.equal(v.sequence[0].plannedDate, QUARTER.start, 'first lesson on the first instructional day')
    assert.equal(v.sequence[0].week, 1)
    assert.ok(v.sequence.every(s => s.movable), 'nothing taught yet: the whole sequence can be reordered')
    assert.ok(v.master.length > 0)
    await assert.rejects(cookbookView(db, { id: teacher.id, role: 'student' } as SessionUser, '8th'), /Staff only/)
  } finally { await db.close(); mock.timers.reset() }
})

test('reordering (current quarter): every class of the grade, stable ids, attachments kept, preview token, undo', async () => {
  pin('2027-01-07T14:00:00Z')
  const { db, teacher, classes } = await setup()
  try {
    const v = (await cookbookView(db, teacher, '8th'))!
    const ids = v.sequence.map(s => s.entryId)
    const items = v.sequence.map(s => s.itemId)
    const order = moveItem(ids, 3, 0)
    const p = await db.tx(q => planReorder(q, teacher, { grade: '8th', scope: 'quarter', order }))
    assert.ok(p.changed && p.classes.length === 2 && p.sequence.length === 0, 'quarter scope leaves the master curriculum alone')
    assert.ok(p.classes[0].changes.length >= 4, 'upcoming dates move with the new order')
    const seqBefore = await db.query("select id, sequence from curriculum_items where grade='8th' order by id")
    await assert.rejects(db.tx(q => planReorder(q, teacher, { grade: '8th', scope: 'quarter', order }, true, 'stale')), /changed since your preview/)
    const r = await db.tx(q => planReorder(q, teacher, { grade: '8th', scope: 'quarter', order }, true, p.token))
    for (const c of classes) {
      const rows = await db.query('select id, item_id, position from pacing_entries where classroom_id=$1 order by position', [c])
      assert.equal(rows[0].item_id, items[3], 'moved lesson is first in every class')
      assert.equal(new Set(rows.map(x => x.item_id)).size, new Set(items).size, 'no lesson lost or duplicated')
    }
    const [ref] = await db.query('select id from pacing_entries where classroom_id=$1 order by position limit 1', [classes[0]])
    assert.equal(ref.id, ids[3], 'entry ids are kept (not renumbered)')
    assert.deepEqual(await db.query("select id, sequence from curriculum_items where grade='8th' order by id"), seqBefore, 'master sequence untouched')
    // Undo restores the original order.
    const u = await db.tx(q => undoReorder(q, teacher, r.changeId))
    await db.tx(q => undoReorder(q, teacher, r.changeId, true, u.token))
    const back = await db.query('select id from pacing_entries where classroom_id=$1 order by position', [classes[0]])
    assert.deepEqual(back.map(x => x.id), ids, 'undo restores the original order')
    await assert.rejects(db.tx(q => undoReorder(q, teacher, r.changeId)), /already undone/)
  } finally { await db.close(); mock.timers.reset() }
})

test('reordering refuses taught history, differing class plans and other teachers', async () => {
  pin('2027-01-07T14:00:00Z')
  const { db, teacher, classes } = await setup()
  try {
    const v = (await cookbookView(db, teacher, '8th'))!
    for (const c of classes) {
      const [first] = await db.query('select id from pacing_entries where classroom_id=$1 order by position limit 1', [c])
      const pv = await db.tx(q => pacingOp(q, teacher, c, { op: 'complete', id: first.id, on: QUARTER.start }, { apply: false }))
      await db.tx(q => pacingOp(q, teacher, c, { op: 'complete', id: first.id, on: QUARTER.start }, { apply: true, version: pv.version }))
    }
    const after = (await cookbookView(db, teacher, '8th'))!
    assert.equal(after.sequence[0].movable, false, 'a taught lesson is history')
    await assert.rejects(db.tx(q => planReorder(q, teacher, { grade: '8th', scope: 'quarter', order: moveItem(v.sequence.map(s => s.entryId), 1, 0) })), /Only upcoming lessons/)
    // A class plan that differs (one class got an inserted flex day) blocks a grade-wide reorder.
    const pv = await db.tx(q => pacingOp(q, teacher, classes[1], { op: 'insert', afterId: null, kind: 'flex', label: '' }, { apply: false }))
    await db.tx(q => pacingOp(q, teacher, classes[1], { op: 'insert', afterId: null, kind: 'flex', label: '' }, { apply: true, version: pv.version }))
    const tail = after.sequence.filter(s => s.movable).map(s => s.entryId)
    await assert.rejects(db.tx(q => planReorder(q, teacher, { grade: '8th', scope: 'quarter', order: tail })), /differ/)
    const [o] = await db.query("insert into app_users(role, username, display_name) values ('teacher','cookbook-other','Other') returning id")
    await assert.rejects(db.tx(q => planReorder(q, { id: o.id, role: 'teacher' } as SessionUser, { grade: '8th', scope: 'quarter', order: tail })), /do not teach/)
  } finally { await db.close(); mock.timers.reset() }
})

test('permanent reorder changes the master sequence (optionally the current quarter too) and can be undone', async () => {
  pin('2027-01-07T14:00:00Z')
  const { db, teacher, classes } = await setup()
  try {
    const v = (await cookbookView(db, teacher, '8th'))!
    const order = moveItem(v.sequence.map(s => s.entryId), 2, 0)
    const entriesBefore = await db.query('select id, position from pacing_entries where classroom_id=$1 order by position', [classes[0]])
    const p = await db.tx(q => planReorder(q, teacher, { grade: '8th', scope: 'permanent', order }))
    assert.equal(p.classes.length, 0, 'permanent-only leaves this quarter as planned')
    assert.ok(p.sequence.length >= 2)
    const r = await db.tx(q => planReorder(q, teacher, { grade: '8th', scope: 'permanent', order }, true, p.token))
    const moved = v.sequence[2].itemId
    const [m] = await db.query('select sequence from curriculum_items where id=$1', [moved])
    const [firstSeq] = await db.query("select min(sequence)::int as s from curriculum_items where grade='8th' and retired_at is null and owner_id=$1", [teacher.id])
    assert.equal(m.sequence, firstSeq.s, 'moved lesson leads the master curriculum')
    assert.deepEqual(await db.query('select id, position from pacing_entries where classroom_id=$1 order by position', [classes[0]]), entriesBefore, 'the current quarter is unchanged')
    const u = await db.tx(q => undoReorder(q, teacher, r.changeId))
    await db.tx(q => undoReorder(q, teacher, r.changeId, true, u.token))
    const [back] = await db.query('select sequence from curriculum_items where id=$1', [moved])
    assert.equal(back.sequence, v.master.find(x => x.id === moved)!.sequence)
    // Both: quarter and master together.
    const pb = await db.tx(q => planReorder(q, teacher, { grade: '8th', scope: 'both', order }))
    assert.equal(pb.classes.length, 2)
    await db.tx(q => planReorder(q, teacher, { grade: '8th', scope: 'both', order }, true, pb.token))
    const [lead] = await db.query('select item_id from pacing_entries where classroom_id=$1 order by position limit 1', [classes[1]])
    assert.equal(lead.item_id, moved)
  } finally { await db.close(); mock.timers.reset() }
})

test('a lesson that is taught twice in the plan keeps one place in the curriculum, and no other lesson loses its own', async () => {
  pin('2027-01-07T14:00:00Z')
  const { db, teacher, classes } = await setup()
  try {
    const twice = (await cookbookView(db, teacher, '8th'))!.sequence[3]
    for (const c of classes) { // an upcoming lesson gets a second day in both classes
      const [e] = await db.query<{ id: string }>('select id::text from pacing_entries where classroom_id=$1 and item_id=$2', [c, twice.itemId]), p = await db.tx(q => pacingOp(q, teacher, c, { op: 'repeat', id: e.id }, { apply: false }))
      await db.tx(q => pacingOp(q, teacher, c, { op: 'repeat', id: e.id }, { apply: true, version: p.version }))
    }
    const v = (await cookbookView(db, teacher, '8th'))!, places = async () => (await db.query<{ id: string; sequence: number }>("select id::text, sequence from curriculum_items where grade='8th' and owner_id=$1 and retired_at is null order by sequence, id", [teacher.id]))
    assert.equal(v.sequence.filter(x => x.itemId === twice.itemId).length, 2)
    const before = (await places()).map(x => x.id)
    for (const [from, to] of [[4, 0], [3, 7], [0, 5]]) {
      const now = (await cookbookView(db, teacher, '8th'))!, order = moveItem(now.sequence.map(x => x.entryId), from, to), p = await db.tx(q => planReorder(q, teacher, { grade: '8th', scope: 'both', order }))
      await db.tx(q => planReorder(q, teacher, { grade: '8th', scope: 'both', order }, true, p.token))
      const after = await places()
      assert.deepEqual(after.map(x => x.sequence), after.map((_, i) => i + 1), 'every lesson has its own place'); assert.deepEqual(after.map(x => x.id).sort(), [...before].sort())
      // The curriculum follows the lessons' own days, not the second day.
      const plan = (await cookbookView(db, teacher, '8th'))!.sequence.filter(x => x.origin !== 'repeat' && x.itemId).map(x => x.itemId!); assert.deepEqual(after.map(x => x.id).filter(x => plan.includes(x)), plan)
    }
  } finally { await db.close(); mock.timers.reset() }
})

test('private notes: versioned, conflict-safe, teacher-only, and never in student or projector output', async () => {
  pin('2027-01-07T14:00:00Z')
  const { db, teacher, classes } = await setup()
  try {
    const v = (await cookbookView(db, teacher, '8th'))!
    const key = v.sequence[0].key!, itemId = v.sequence[0].itemId!
    const s1 = await db.tx(q => saveNotes(q, teacher, { key, notes: { reminders: 'FICTIONAL-NOTE-MARKER bring cables' }, version: 0 }))
    assert.equal(s1.version, 1)
    await assert.rejects(db.tx(q => saveNotes(q, teacher, { key, notes: { reminders: 'x' }, version: 0 })), /another device/)
    await db.tx(q => saveNotes(q, teacher, { key, notes: { reminders: 'FICTIONAL-NOTE-MARKER v2', worked: 'Pairs' }, version: 1 }))
    const [hist] = await db.query('select count(*)::int as n from cookbook_note_versions where curriculum_key=$1', [key])
    assert.equal(hist.n, 1, 'the previous version is kept')
    await db.tx(q => addReflection(q, teacher, { key, body: 'Went well with pairs', taughtOn: '2027-01-05', classroomId: classes[0] }))
    await assert.rejects(db.tx(q => addReflection(q, teacher, { key, body: 'future', taughtOn: '2027-02-01' })), /already taught/)
    const l = await cookbookLesson(db, teacher, itemId)
    assert.equal(l.notes.worked, 'Pairs'); assert.equal(l.reflections.length, 1)
    // Publish the lesson to the projector and check nothing private leaks.
    const g = await gradeDisplay(db, teacher, '8th', { today: '2027-01-05' })
    await db.tx(q => publishGradeLesson(q, teacher, g.item!.id, classes, '2027-01-05'))
    const shown = await db.query('select published from classroom_lessons where classroom_id = any($1::uuid[])', [classes])
    assert.ok(!JSON.stringify(shown).includes('FICTIONAL-NOTE-MARKER'), 'projector copy never holds Cookbook notes')
    const csv = await sequenceExport(db, teacher, '8th')
    assert.ok(!csv.includes('FICTIONAL-NOTE-MARKER') && !csv.includes('Pairs'), 'shareable CSV has no notes')
    await assert.rejects(saveNotes(db, { id: teacher.id, role: 'student' } as SessionUser, { key, notes: {}, version: 2 }), /Staff only/)
    const [o] = await db.query("insert into app_users(role, username, display_name) values ('teacher','cookbook-other','Other') returning id")
    await assert.rejects(cookbookLesson(db, { id: o.id, role: 'teacher' } as SessionUser, itemId), /not found/, 'another teacher cannot read them')
    // Student-facing code never reads the Cookbook tables.
    for (const f of ['src/app/play/page.tsx', 'src/app/display/page.tsx', 'src/lib/classroom/lesson-model.ts', 'src/lib/curriculum/grade-display.ts'])
      { try { assert.ok(!/cookbook_/.test(src(f)), `${f} must not read Cookbook tables`) } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e } }
  } finally { await db.close(); mock.timers.reset() }
})

test('save scopes: today only, current quarter, permanent with an explicit choice for the active quarter', async () => {
  pin('2027-01-07T14:00:00Z')
  const { db, teacher, classes } = await setup()
  try {
    const v = (await cookbookView(db, teacher, '8th'))!
    const itemId = v.sequence[1].itemId!
    const l = await cookbookLesson(db, teacher, itemId)
    const [m0] = await db.query('select content, version from curriculum_items where id=$1', [itemId])
    // Today only: a class display draft changes; the master and quarter stay.
    await db.tx(q => saveLessonScoped(q, teacher, { itemId, scope: 'today', fields: { ...l.fields, title: 'Today title' }, version: 0, targets: [{ classroomId: classes[0], version: 0 }] }))
    const [m1] = await db.query('select content, version from curriculum_items where id=$1', [itemId])
    assert.deepEqual(m1, m0, 'today-only never changes the master curriculum')
    // Current quarter: stored per quarter; master unchanged.
    const q1 = await db.tx(q => saveLessonScoped(q, teacher, { itemId, scope: 'quarter', fields: { ...l.fields, objective: 'Quarter objective' }, version: 0 }))
    assert.equal(q1.version, 1)
    const [m2] = await db.query('select content, version from curriculum_items where id=$1', [itemId])
    assert.equal(m2.version, m0.version)
    assert.equal((await cookbookLesson(db, teacher, itemId)).quarter!.fields.objective, 'Quarter objective')
    const shown = await gradeDisplay(db, teacher, '8th', { today: '2027-01-07', day: v.sequence[1].key!, periodId: classes[1] })
    assert.equal(shown.lesson?.objectives, 'Quarter objective', 'the classroom display uses this quarter’s version')
    assert.ok(!JSON.stringify(shown.lesson).includes('teacherNotes'), 'display copy carries no private notes')
    await assert.rejects(db.tx(q => saveLessonScoped(q, teacher, { itemId, scope: 'quarter', fields: l.fields, version: 0 })), /another device/)
    // Permanent, keeping the quarter version.
    await db.tx(q => saveLessonScoped(q, teacher, { itemId, scope: 'permanent', fields: { ...l.fields, objective: 'Master objective' }, version: m0.version, quarterChoice: 'keep' }))
    const after = await cookbookLesson(db, teacher, itemId)
    assert.equal(after.fields.objective, 'Master objective'); assert.equal(after.quarter!.fields.objective, 'Quarter objective', 'kept by choice')
    // Permanent, also applying to the active quarter (drops the quarter version).
    await db.tx(q => saveLessonScoped(q, teacher, { itemId, scope: 'permanent', fields: { ...after.fields, objective: 'Master v2' }, version: after.version, quarterChoice: 'apply' }))
    assert.equal((await cookbookLesson(db, teacher, itemId)).quarter, null)
    await db.tx(q => saveLessonScoped(q, teacher, { itemId, scope: 'quarter', fields: { ...l.fields, objective: 'Again' }, version: 0 }))
    await db.tx(q => clearQuarterVersion(q, teacher, itemId))
    assert.equal((await cookbookLesson(db, teacher, itemId)).quarter, null)
    await assert.rejects(db.tx(q => saveLessonScoped(q, teacher, { itemId, scope: 'forever', fields: l.fields, version: 0 })), /Choose Today only/)
  } finally { await db.close(); mock.timers.reset() }
})

test('backup and restore: documented private format, idempotent restore, no student data', async () => {
  pin('2027-01-07T14:00:00Z')
  const { db, teacher } = await setup()
  try {
    const v = (await cookbookView(db, teacher, '8th'))!
    const key = v.sequence[0].key!
    await db.tx(q => saveNotes(q, teacher, { key, notes: { materials: 'Fictional robots' }, version: 0 }))
    const b = await db.tx(q => cookbookBackup(q, teacher))
    assert.equal(b.format, 'dungeon404-cookbook'); assert.equal(b.formatVersion, 1); assert.equal(b.private, true)
    const text = JSON.stringify(b)
    assert.ok(!/student_code|pin_hash|password_hash/.test(text), 'no student or credential fields')
    await db.query('delete from cookbook_notes')
    const p = await db.tx(q => restoreNotes(q, teacher, b))
    assert.deepEqual(p.rows.filter(r => r.key === key).map(r => r.status), ['new'])
    await db.tx(q => restoreNotes(q, teacher, b, true))
    const again = await db.tx(q => restoreNotes(q, teacher, b))
    assert.ok(again.rows.every(r => r.status === 'same'), 'a second restore changes nothing')
    await assert.rejects(db.tx(q => restoreNotes(q, teacher, { format: 'other' })), /Cookbook backup/)
    assert.match(src('docs/classroom-experience/COOKBOOK_FORMAT.md'), /dungeon404-cookbook/)
  } finally { await db.close(); mock.timers.reset() }
})
