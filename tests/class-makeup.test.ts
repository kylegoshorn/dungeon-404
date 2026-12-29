// A makeup for one class: its own lesson, display and Bell Work on its day. The other classes of the grade get no extra work, the grade's
// curriculum does not change, and the lesson that gave up its day keeps waiting for that class. Fictional data and clock.
import test from 'node:test'
import assert from 'node:assert/strict'
import { pacingWorld, type World } from './fixtures/pacing-world.ts'
import { gradeDisplay, lockGradeDay, publishGradeLesson, relockGradeDay, unlockGradeDay } from '../src/lib/curriculum/grade-display.ts'
import { loadEntryToDisplay, loadPlan, pacingOp, publishEntry } from '../src/lib/curriculum/pacing.ts'
import { completeGradeDay } from '../src/lib/curriculum/grade-complete.ts'
import { submitBell } from '../src/lib/bell-work/server.ts'
import { weeklyLedger } from '../src/lib/grading/ledger.ts'
import { cookbookView, planReorder, undoReorder } from '../src/lib/cookbook/server.ts'
import { editQuarterCalendar } from '../src/lib/curriculum/quarter-calendar.ts'
import { planAcademicCalendar } from '../src/lib/calendar/academic.ts'
import { rehearse } from '../src/lib/rehearsal/server.ts'
import { sharedProjectorSource } from '../src/lib/classroom/shared-projector.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const D = (n: number) => `2027-01-${String(n).padStart(2, '0')}`, MORNING = (n: number) => `${D(n)}T11:30:00Z`
/** Period 2 was off on January 7; period 1 had lesson 3 that day. It is January 8 now. */
async function world() {
  const w = await pacingWorld(MORNING(7), { clock: true }), [a, b] = [...w.eight].sort((x, y) => x.period.localeCompare(y.period))
  for (const [c, n] of [[a, 2], [b, 3]] as const) for (let i = 0; i < n; i++) { const [u] = await w.db.query<{ id: string }>("insert into app_users(role, username, display_name) values ('student', $1, $1) returning id::text", [`Makeup${c.period}${i}`]); await w.db.query("insert into students(user_id, classroom_id, real_name, crawler_name) values ($1,$2,'Fictional Student',$3)", [u.id, c.id, `Makeup${c.period}${i}`]) }
  const missed = (await w.on(D(7)))!; await w.cal(D(7), 'non-instructional', { classroomId: b.id }); await w.lock(D(7))
  await w.change({ op: 'complete', id: missed.id, classes: [a.id], on: D(7) }); await w.now(MORNING(8))
  const work = (day: string) => w.db.query<{ c: string; id: string; title: string; key: string; students: number; opens: string }>(`select s.classroom_id::text as c, s.id::text, s.snapshot->>'title' as title, s.snapshot->'body'->>'curriculumKey' as key, s.opens_at::text as opens,
    (select count(*)::int from bell_roster r where r.session_id = s.id) as students from bell_sessions s where s.instructional_date = $1 order by s.classroom_id`, [day])
  const of = async (day: string, c: { id: string }) => (await work(day)).find(x => x.c === c.id)
  const needs = async (c: { id: string }) => { const v = await w.view(); return v.classes.find(x => x.id === c.id)!.needs.map(n => ({ ...n, lesson: v.rows.find(r => r.id === n.row)!.number })) }
  const mine = async (c: { id: string }, n: number) => { const v = await w.view(), i = v.rows.find(r => r.number === n)!.id, [e] = await w.db.query<{ id: string; status: string; d: string | null; pub: string | null; s: string | null; on: string | null }>(`select e.id::text, e.status, e.planned_date::text as d, e.published_at::text as pub, e.bell_session_id::text as s, e.completed_on::text as on from pacing_entries e
    where e.classroom_id = $1 and e.origin = 'curriculum' and e.item_id = (select item_id from pacing_entries where id = $2)`, [c.id, i]); return e }
  const versions = () => w.db.query<{ id: string; version: number }>('select classroom_id::text as id, version from pacing_plans where classroom_id = any($1::uuid[]) order by 1', [w.eight.map(c => c.id)])
  const complete = async (day: string) => { const v = await versions(); return w.db.tx(q => completeGradeDay(q, w.teacher, { grade: '8th', date: day, versions: v })) }
  const plan = (c: { id: string }, row: string, to: string | null) => ({ op: 'class-makeup' as const, id: row, classroomId: c.id, to })
  return { ...w, a, b, missed, work, of, needs, mine, complete, plan }
}
const run = (name: string, fn: (w: World & Awaited<ReturnType<typeof world>>) => Promise<void>) => test(name, async () => { const w = await world(); try { await fn(w as never) } finally { await w.close() } })

run('the class gets its own lesson, display and Bell Work; the other class gets the grade’s lesson and nothing more', async w => {
  const { a, b, missed } = w, grade = (await w.on(D(12)))!, curriculum = await w.db.query('select id, version, sequence, planned_date, title from curriculum_items order by id'), planA = await w.raw(a), planB = await w.raw(b)
  const p = await w.preview(w.plan(b, missed.id, D(12))); assert.match(p.summary, /^Period 2 only: makeup of Lesson 3/); assert.deepEqual(p.classes, ['Period 2']); assert.deepEqual(p.changes, []); assert.match(p.note.join(' '), /instead of Lesson 6.*other classes get no extra work/)
  const saved = await w.apply(w.plan(b, missed.id, D(12)), p.token); assert.ok(saved.changeId)
  assert.deepEqual([await w.raw(a), await w.raw(b)], [planA, planB], 'no lesson of the plan moves for anyone')
  await w.now(MORNING(12)); const board = await w.view(), [day] = [await w.planned('8th', D(12))]
  assert.deepEqual(board.makeups.map(m => [m.classroomId, m.row, m.day]), [[b.id, missed.id, D(12)]]); assert.ok(board.aligned)
  const g = await gradeDisplay(w.db, w.teacher, '8th', {}), pb = await gradeDisplay(w.db, w.teacher, '8th', { periodId: b.id }); assert.match(g.items.find(i => i.key === g.selected)!.title, /lesson 6/); assert.match(pb.items.find(i => i.key === pb.selected)!.title, /lesson 3/)
  const r = await w.lock(D(12), day); assert.deepEqual(r.map(x => [x.label, x.makeup ?? false]).sort(), [['Period 1', false], ['Period 2', true]]); assert.match(r.find(x => x.makeup)!.waits!, /lesson 6/)
  const [wa, wb] = [(await w.of(D(12), a))!, (await w.of(D(12), b))!]; assert.match(wa.title, /lesson 6/); assert.match(wb.title, /lesson 3/); assert.notEqual(wa.opens, wb.opens, 'each class keeps its own times')
  const count = async (c: { id: string }) => (await w.db.query('select 1 from students s join app_users u on u.id = s.user_id and u.active where s.classroom_id = $1', [c.id])).length; assert.equal(wa.students, await count(a)); assert.equal(wb.students, await count(b))
  assert.equal((await w.work(D(12))).length, 2, 'one Bell Work per class, not two'); for (const c of [a, b]) assert.equal((await w.db.query("select 1 from bell_roster r join bell_sessions s on s.id = r.session_id and s.instructional_date = $2 join students st on st.user_id = r.student_id where st.classroom_id = $1 and s.classroom_id <> $1", [c.id, D(12)])).length, 0)
  assert.equal((await w.mine(b, 3)).s, wb.id); assert.equal((await w.mine(b, 6)).pub, null); assert.equal((await w.mine(a, 6)).s, wa.id)
  const shown = await w.db.query<{ c: string; t: string }>("select classroom_id::text as c, published->>'title' as t from classroom_lessons where classroom_id = any($1::uuid[])", [[a.id, b.id]]); assert.match(shown.find(x => x.c === b.id)!.t, /lesson 3/); assert.match(shown.find(x => x.c === a.id)!.t, /lesson 6/)
  assert.deepEqual((await w.needs(b)).map(n => [n.lesson, n.reason, n.date]), [[3, 'taught-elsewhere', D(7)], [6, 'makeup-took-its-day', D(12)]]); assert.deepEqual(await w.needs(a), []); assert.ok(grade)
  assert.deepEqual(await w.db.query('select id, version, sequence, planned_date, title from curriculum_items order by id'), curriculum, 'the shared curriculum is not touched')
})

run('marking the day taught marks what each class really had; the displaced lesson can be made up in turn', async w => {
  const { a, b, missed } = w, six = (await w.on(D(12)))!; await w.change(w.plan(b, missed.id, D(12)))
  await w.change(w.plan(b, six.id, D(13))) // the chain is possible right away: lesson 6 already waits
  await w.now(MORNING(12)); await w.lock(D(12)); const done = await w.complete(D(12)); assert.deepEqual(done.marked.map(m => [m.classroomId === b.id, m.makeup]).sort(), [[false, false], [true, true]])
  assert.deepEqual([(await w.mine(a, 6)).status, (await w.mine(b, 3)).status, (await w.mine(b, 3)).on, (await w.mine(b, 6)).status], ['completed', 'completed', D(12), 'planned'], 'the lesson period 2 did not have is not marked taught')
  await assert.rejects(w.complete(D(12)), /already marked/)
  await w.now(MORNING(13)); await w.lock(D(13)); assert.match((await w.of(D(13), b))!.title, /lesson 6/); assert.match((await w.of(D(13), a))!.title, /lesson 7/); await w.complete(D(13))
  assert.deepEqual((await w.needs(b)).map(n => n.lesson), [7]); const v = await w.view(); assert.deepEqual(v.classes.map(c => c.pace.completed).sort(), [3, 2].sort())
  // The teacher decides that period 2 does not need lesson 7. It is recorded, for this class only, and can be taken back.
  const seven = v.rows.find(r => r.number === 7)!, s = await w.change({ op: 'class-skip', id: seven.id, classroomId: b.id }); assert.match(s.summary, /^Period 2 does not need Lesson 7/); assert.deepEqual(await w.needs(b), [])
  const after = await w.view(); assert.ok(after.aligned && after.editable, 'the grade can still be planned together'); assert.deepEqual(after.rows.find(r => r.id === seven.id)!.excused, [b.id]); assert.equal((await w.mine(a, 7)).status, 'completed')
  const n = (await w.on(D(15)))!; await w.change({ op: 'delay', id: n.id, to: D(19) }); assert.equal((await w.mine(b, 9)).d, (await w.mine(a, 9)).d, 'both classes follow the move'); assert.equal((await w.mine(b, 7)).status, 'skipped')
  await assert.rejects(w.undo(s.changeId!).then(() => w.needs(b)).then(x => { assert.deepEqual(x.map(k => k.lesson), [7]); throw Error('taken back') }), /taken back/)
})

run('Off for a prepared makeup day: the work goes back, the makeup asks for a new day, and it returns when the day opens', async w => {
  const { b, missed } = w; await w.change(w.plan(b, missed.id, D(12))); await w.now(MORNING(12)); await w.lock(D(12)); const before = (await w.of(D(12), b))!
  await w.cal(D(12), 'non-instructional', { classroomId: b.id }); assert.equal((await w.work(D(12))).length, 1); assert.equal((await w.mine(b, 3)).pub, null)
  let [n] = await w.needs(b); assert.deepEqual([n.lesson, n.makeup!.open, n.makeup!.prepared], [3, false, false]); assert.deepEqual((await w.needs(b)).map(x => x.lesson), [3, 6])
  await w.cal(D(12), null, { classroomId: b.id }); assert.equal((await w.of(D(12), b))!.id, before.id, 'the same Bell Work returns'); [n] = await w.needs(b); assert.deepEqual([n.makeup!.open, n.makeup!.prepared], [true, true]); assert.equal((await w.mine(b, 3)).s, before.id)
  // Off again, and the makeup moves: the kept work is not forced back onto a day that now belongs to the grade's lesson.
  await w.cal(D(12), 'non-instructional', { classroomId: b.id }); await w.change(w.plan(b, missed.id, D(13))); await w.cal(D(12), null, { classroomId: b.id }); assert.equal(await w.of(D(12), b), undefined); assert.deepEqual((await w.needs(b)).map(x => x.lesson), [3, 7], 'lesson 6 is planned again for today')
})

run('undo and changes: exact before the makeup is prepared, refused in words afterwards', async w => {
  const { b, missed } = w, rows = () => w.db.query('select entry_id::text, planned_for::text as d from pacing_class_makeups where removed_at is null order by 1')
  const one = await w.change(w.plan(b, missed.id, D(12))), two = await w.change(w.plan(b, missed.id, D(13))); await assert.rejects(w.undo(one.changeId!), /changed again since/)
  await w.undo(two.changeId!); assert.deepEqual((await rows()).map(r => r.d), [D(12)]); await w.undo(one.changeId!); assert.deepEqual(await rows(), [])
  const gone = await w.change(w.plan(b, missed.id, D(12))), off = await w.change(w.plan(b, missed.id, null)); assert.deepEqual(await rows(), []); await w.undo(off.changeId!); assert.deepEqual((await rows()).map(r => r.d), [D(12)])
  await w.now(MORNING(12)); await w.lock(D(12)); const state = JSON.stringify([await rows(), await w.work(D(12))])
  await assert.rejects(w.undo(gone.changeId!), /prepared for class since/); await assert.rejects(w.preview(w.plan(b, missed.id, D(14))), /already prepared for/); await assert.rejects(w.preview(w.plan(b, missed.id, null)), /already prepared for/); assert.equal(JSON.stringify([await rows(), await w.work(D(12))]), state)
  // The day passed and it was not taught after all: a new day is possible, and both days keep their records.
  await w.now(MORNING(13)); await w.change(w.plan(b, missed.id, D(14))); assert.deepEqual((await w.needs(b)).map(n => [n.lesson, n.reason]), [[3, 'taught-elsewhere'], [6, 'makeup-took-its-day'], [8, 'makeup-took-its-day']])
  await w.now(MORNING(14)); await w.lock(D(14)); assert.match((await w.of(D(14), b))!.title, /lesson 3/); assert.match((await w.of(D(12), b))!.title, /lesson 3/)
})

run('a makeup is refused where it cannot be taught, and a page loaded before it is refused', async w => {
  const { a, b, missed } = w, six = (await w.on(D(12)))!, stale = await w.planned('8th', D(8)); await w.cal(D(14), 'non-instructional', { classroomId: b.id })
  for (const [to, why] of [[D(7), /no class on that day/], [D(18), /no class on that day/], [D(14), /no class on that day/], [D(16), /no class on that day/]] as const) await assert.rejects(w.preview(w.plan(b, missed.id, to)), why)
  await assert.rejects(w.preview(w.plan(b, six.id, D(13))), /still has that lesson ahead/); await assert.rejects(w.preview(w.plan(a, missed.id, D(13))), /already has that lesson/); await assert.rejects(w.preview(w.plan(b, missed.id, null)), /no makeup day/)
  await w.change(w.plan(b, missed.id, D(8))); await assert.rejects(w.lock(D(8), stale), /changed since this page was loaded/); assert.equal((await w.work(D(8))).length, 0)
  const five = (await w.on(D(8)))!; await assert.rejects(w.preview(w.plan(b, five.id, D(8))), /already has a makeup on that day/); await assert.rejects(w.preview(w.plan(b, missed.id, D(8))), /already on that day/)
  await w.lock(D(8), await w.planned('8th', D(8))); await assert.rejects(w.preview(w.plan(b, five.id, D(8))), /already has a makeup on that day/)
  assert.deepEqual((await w.needs(b)).map(n => n.lesson).sort(), [3, 4, 8], 'the lesson of its next day off is already listed')
})

run('publishing one period from Customize Display or Class Pacing follows the makeup too', async w => {
  const { a, b, missed } = w; await w.change(w.plan(b, missed.id, D(8))); const [l3, l4] = [await w.mine(b, 3), await w.mine(b, 4)], item = async (e: { id: string }) => (await w.db.query<{ i: string }>('select item_id::text as i from pacing_entries where id = $1', [e.id]))[0].i
  const p = (await loadPlan(w.db, w.teacher, b.id, D(8)))!; assert.deepEqual(p.standing!.today.map(e => e.id), [l3.id]); assert.equal(p.makeup!.waits!.entryId, l4.id)
  const four = await item(l4), both = await w.db.tx(q => publishGradeLesson(q, w.teacher, four, [a.id, b.id], D(8))); assert.deepEqual(both.map(r => [r.status, r.paced]), [['published', true], ['skipped', false]]); assert.match(both[1].reason!, /makeup of .*lesson 3/)
  const version = async () => Number((await w.db.query<{ v: number }>('select version as v from classroom_lessons where classroom_id = $1', [b.id]))[0]?.v ?? 0), load = async (e: string) => { const v = await version(); return w.db.tx(q => loadEntryToDisplay(q, w.teacher, b.id, e, 'automatic', v)) }, publish = async (e: string) => { const v = await version(); return w.db.tx(q => publishEntry(q, w.teacher, b.id, e, v, D(8))) }
  await load(l4.id); await assert.rejects(publish(l4.id), /has its makeup of/)
  await load(l3.id); await publish(l3.id)
  assert.match((await w.of(D(8), b))!.title, /lesson 3/); assert.equal((await w.view()).makeups[0].prepared, true); assert.equal((await w.mine(b, 4)).pub, null)
})

run('editing today’s lesson of the grade leaves out the class with its makeup and a class that is off', async w => {
  const { a, b, missed } = w; await w.change(w.plan(b, missed.id, D(12))); await w.now(MORNING(12)); await w.lock(D(12)); const mine = await w.of(D(12), b)
  const u = await w.db.tx(q => unlockGradeDay(q, w.teacher, { grade: '8th', date: D(12) })); assert.deepEqual(u.versions.map(v => v.id), [a.id]); assert.deepEqual(u.left, ['Period 2 (its own lesson today)']); assert.equal(u.canEditOpening, true)
  await w.db.tx(q => relockGradeDay(q, w.teacher, { grade: '8th', date: D(12), versions: u.versions, fields: { ...u.fields, title: 'Fictional corrected title', opening: 'Fictional corrected question' } as never }))
  const titles = await w.db.query<{ c: string; t: string }>("select classroom_id::text as c, published->>'title' as t from classroom_lessons where classroom_id = any($1::uuid[])", [[a.id, b.id]]); assert.equal(titles.find(x => x.c === a.id)!.t, 'Fictional corrected title'); assert.match(titles.find(x => x.c === b.id)!.t, /lesson 3/); assert.deepEqual(await w.of(D(12), b), mine)
  await w.now(MORNING(13)); await w.cal(D(13), 'non-instructional', { classroomId: b.id }); await w.lock(D(13)); const off = await w.db.tx(q => unlockGradeDay(q, w.teacher, { grade: '8th', date: D(13) })); assert.deepEqual(off.left, ['Period 2 (off today)'])
})

run('answers, times and XP of the makeup belong to the makeup; the other class owes nothing for it', async w => {
  const { a, b, missed } = w; await w.change(w.plan(b, missed.id, D(12))); await w.now(MORNING(12)); await w.lock(D(12)); const mine = (await w.of(D(12), b))!, [s] = await w.db.query<{ id: string; xp: number }>('select r.student_id::text as id, st.xp from bell_roster r join students st on st.user_id = r.student_id where r.session_id = $1 order by 1', [mine.id])
  await w.now(new Date(Date.parse(mine.opens) + 60_000).toISOString()); await submitBell(w.db, { id: s.id, role: 'student' } as SessionUser, mine.id, 'A fictional complete answer for the makeup lesson', 0)
  const [x] = await w.db.query<{ xp: number }>('select xp from students where user_id = $1', [s.id]); assert.ok(Number(x.xp) > Number(s.xp)); await assert.rejects(w.cal(D(12), 'non-instructional', { classroomId: b.id }), /student work|already opened/)
  const status = async (c: { id: string }) => (await weeklyLedger(w.db, w.teacher, { classroomIds: [c.id] })).flatMap(l => l.days.filter(d => d.date === D(12)).map(d => d.status)); assert.equal((await status(b)).length, (await w.of(D(12), b))!.students); assert.equal((await status(a)).length, (await w.of(D(12), a))!.students)
})

run('a class on its own plan keeps its own lesson when the teacher leaves it there, or gets the grade’s lesson', async w => {
  const { a, b } = w, v = async () => Number((await w.db.query<{ v: number }>('select version as v from pacing_plans where classroom_id = $1', [b.id]))[0].v), five = (await w.mine(b, 5)).id
  const now = await v(); await w.db.tx(q => pacingOp(q, w.teacher, b.id, { op: 'postpone', id: five }, { apply: true, version: now })); await w.now(MORNING(12)); const g = await gradeDisplay(w.db, w.teacher, '8th', {}); assert.deepEqual(g.classes.map(c => [c.label, c.plannedLabel!.match(/lesson \d+/)![0]]).sort(), [['Period 1', 'lesson 6'], ['Period 2', 'lesson 5']]); assert.equal(g.classes.filter(c => c.apart).length, 1)
  const six = await w.mine(a, 6), [it] = await w.db.query<{ i: string; v: number }>('select e.item_id::text as i, i.version as v from pacing_entries e join curriculum_items i on i.id = e.item_id where e.id = $1', [six.id]), input = { grade: '8th', date: D(12), itemId: it.i, version: Number(it.v), custom: null }
  const r = await w.db.tx(q => lockGradeDay(q, w.teacher, { ...input, own: [b.id] })); assert.equal(r.filter(x => x.own).length, 1); assert.match((await w.of(D(12), b))!.title, /lesson 5/); assert.equal((await w.mine(b, 5)).s, (await w.of(D(12), b))!.id); assert.equal((await w.mine(b, 6)).pub, null)
})

run('the history of one class never blocks the grade: a new Cookbook order, its undo and a new quarter end still work', async w => {
  const { a, b, missed } = w; await w.change(w.plan(b, missed.id, D(12))); await w.now(MORNING(12)); await w.lock(D(12)); await w.complete(D(12)); const six = (await w.needs(b))[0]; await w.change({ op: 'class-skip', id: six.row, classroomId: b.id })
  const plans = () => Promise.all([a, b].map(c => w.db.query<{ item: string; d: string | null }>("select item_id::text as item, planned_date::text as d from pacing_entries where classroom_id = $1 and status = 'planned' and published_at is null order by position", [c.id]))), before = await plans(); assert.deepEqual(before[0], before[1])
  const v = (await cookbookView(w.db, w.teacher, '8th'))!; assert.equal(v.consistent, true); const open = v.sequence.filter(s => s.movable).map(s => s.entryId), order = [open[1], open[0], ...open.slice(2)], p = await planReorder(w.db, w.teacher, { grade: '8th', scope: 'quarter', order })
  const r = await w.db.tx(q => planReorder(q, w.teacher, { grade: '8th', scope: 'quarter', order }, true, p.token)), after = await plans(); assert.deepEqual(after[0], after[1]); assert.notDeepEqual(after[0], before[0]); assert.equal((await w.view()).aligned, true)
  const u = await undoReorder(w.db, w.teacher, r.changeId) as { token: string }; await w.db.tx(q => undoReorder(q, w.teacher, r.changeId, true, u.token)); assert.deepEqual(await plans(), before)
  const [cq] = await w.db.query<{ s: string; e: string; off: string[] }>('select starts_on::text as s, ends_on::text as e, days_off as off from curriculum_quarters where id = $1', [w.quarterId]), edit = { id: w.quarterId, start: cq.s, end: cq.e, daysOff: [...cq.off, D(20)].sort() }
  const q1 = await w.db.tx(q => editQuarterCalendar(q, w.teacher, { ...edit, apply: false })); await w.db.tx(q => editQuarterCalendar(q, w.teacher, { ...edit, apply: true, token: q1.token })); const last = await plans(); assert.deepEqual(last[0], last[1]); assert.ok(last[0].every(e => e.d !== D(20))); assert.deepEqual([(await w.mine(b, 3)).status, (await w.mine(b, 6)).status], ['completed', 'skipped'])
})

run('a coming day off of one class does not pull its plan away from the grade when the order changes', async w => {
  const { a, b } = w; await w.cal(D(14), 'non-instructional', { classroomId: b.id }); const v = (await cookbookView(w.db, w.teacher, '8th'))!, open = v.sequence.filter(s => s.movable).map(s => s.entryId), order = [open[1], open[0], ...open.slice(2)]
  const p = await planReorder(w.db, w.teacher, { grade: '8th', scope: 'quarter', order }); await w.db.tx(q => planReorder(q, w.teacher, { grade: '8th', scope: 'quarter', order }, true, p.token))
  const dates = (c: { id: string }) => w.db.query("select item_id::text as i, planned_date::text as d from pacing_entries where classroom_id = $1 and status = 'planned' and published_at is null and planned_date >= '2027-01-08' order by position", [c.id]), v2 = await w.view()
  assert.deepEqual(await dates(a), await dates(b), 'one shared plan'); assert.equal(v2.aligned, true); assert.ok((await w.needs(b)).some(n => n.reason === 'off' && n.date === D(14)), 'the lesson of the day off is on the list')
})

run('every other reader shows the makeup for this class: Lesson Rehearsal, the projector and the calendar warning', async w => {
  const { a, b, missed } = w; await w.change(w.plan(b, missed.id, D(12))); assert.match((await rehearse(w.db, w.teacher, { classroomId: b.id, date: D(12) })).lesson!.label, /lesson 3/); assert.match((await rehearse(w.db, w.teacher, { classroomId: a.id, date: D(12) })).lesson!.label, /lesson 6/)
  const p = await w.db.tx(q => planAcademicCalendar(q, w.teacher, { changes: [{ day: D(12), kind: 'non-instructional', classroomId: b.id }] })); assert.ok(p.summary.warnings.some(x => /its makeup of .*lesson 3.* loses its day/.test(x)))
  const src = (classroomId: string, periods = [a.id, b.id]) => sharedProjectorSource({ cfu: null, periods, timer: false, grades: ['8th'], choice: { kind: 'lesson', grade: '8th', classroomId, scale: 1 } }); assert.equal(src(b.id), `/display/lesson?clean=1&c=${b.id}&scale=1`); assert.match(src('someone-else'), /grade=8th/)
})
