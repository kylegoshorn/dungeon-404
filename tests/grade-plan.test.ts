// The shared plan of a grade and what each class still needs. Nothing is skipped silently: every lesson a class did not get is listed
// with its reason, and a class follows the grade again only after every difference was decided. Fictional data and clock.
import test from 'node:test'
import assert from 'node:assert/strict'
import { pacingWorld, type World } from './fixtures/pacing-world.ts'
import { classEntries, classNeeds, gradePlan, type ClassPlan, type Makeup } from '../src/lib/curriculum/grade-plan.ts'
import type { Entry } from '../src/lib/curriculum/pacing-model.ts'
import { pacingOp, type PacingOpInput } from '../src/lib/curriculum/pacing.ts'
import { gradeTracking, trackRow } from '../src/lib/curriculum/grade-tracking.ts'
import { cookbookView } from '../src/lib/cookbook/server.ts'
import { editQuarterCalendar } from '../src/lib/curriculum/quarter-calendar.ts'

const D = (n: number) => `2027-01-${String(n).padStart(2, '0')}`, MORNING = (n: number) => `${D(n)}T11:30:00Z`
const E = (id: string, n: number, d: string | null, x: Partial<Entry> = {}): Entry => ({ id: id + n, itemId: 'i' + n, kind: 'lesson', origin: 'curriculum', label: 'Lesson ' + n, position: n, plannedDate: d, sameDay: false, status: 'planned', completedOn: null, publishedAt: null, ...x })
const DAYS = [11, 12, 13, 14, 15].map(D), P = (id: string, entries: Entry[], ownOff: string[] = []): ClassPlan => ({ id, entries, dates: DAYS, ownOff }), week = (id: string, x: Record<number, Partial<Entry>> = {}) => [1, 2, 3, 4, 5].map(n => E(id, n, DAYS[n - 1], x[n]))
const reasons = (plans: ClassPlan[], i: number, today: string, m: Makeup[] = []) => classNeeds(gradePlan(plans), plans, i, m, today).map(n => [n.entryId, n.reason])

test('history may differ, lessons to come may not', () => {
  const done = { status: 'completed' as const, completedOn: D(11) }, a = P('a', week('a', { 1: done })), g = (b: Entry[]) => gradePlan([a, P('b', b)])
  assert.deepEqual(g(week('b')).follows, [true, true]); assert.deepEqual(g(week('b', { 1: { plannedDate: D(12), publishedAt: 'x' } })).follows, [true, true], 'prepared on another day: history')
  const late = [P('a', week('a', { 2: { plannedDate: D(13), publishedAt: 'x' } })), P('b', week('b'))]; assert.deepEqual(gradePlan(late).follows, [true, true], 'the other class had it later: here it only waits'); assert.deepEqual(reasons(late, 1, D(13)), [['b2', 'not-prepared']])
  { const r = gradePlan(late).rows, out = classEntries(late[1], r, 1, r.map(x => x.entry), () => 'fresh'); assert.equal(out[1].plannedDate, D(12), 'a grade change does not touch the day of a waiting lesson'); assert.equal(classEntries(late[1], r, 1, r.map(x => x.entry), () => 'fresh', true)[1].plannedDate, D(13)) }
  assert.deepEqual(g(week('b', { 1: { plannedDate: D(12) } })).follows, [true, false], 'a later day of its own is another plan')
  assert.deepEqual(g(week('b', { 2: { status: 'skipped' } })).follows, [true, true], 'excused: decided'); assert.deepEqual(g(week('b', { 2: { plannedDate: D(13) } })).follows, [true, false])
  const fewer = g(week('b').filter(e => e.id !== 'b3')); assert.deepEqual(fewer.differences[1].map(d => [d.kind, d.label]), [['missing', 'Lesson 3']]); assert.deepEqual(fewer.same, [true, false])
  const more = g([...week('b'), E('b', 6, D(15), { origin: 'repeat', label: 'Repeat: Lesson 1' })]); assert.deepEqual(more.differences[1].map(d => d.kind), ['extra']); assert.deepEqual(g([...week('b'), E('b', 6, D(11), { origin: 'repeat', status: 'completed' })]).follows, [true, true], 'an extra day that was taught is history')
  assert.deepEqual(g(week('b', { 4: { kind: 'flex' } })).differences[1].map(d => d.kind), ['changed'])
  { const own = P('o', [...week('o'), E('o', 6, D(15), { origin: 'inserted', itemId: null, kind: 'review', label: 'Own' })]), flex = P('f', week('f', { 4: { kind: 'flex' } })); for (const x of [own, flex]) { assert.equal(gradePlan([x, a]).ref, 1, 'a tie: the plan nearest to the curriculum'); assert.equal(gradePlan([a, x]).ref, 0) } }
  assert.equal(gradePlan([P('odd', week('odd').slice(1)), a, P('b', week('b'))]).ref, 1, 'the plan most classes share stands for the grade')
})
test('every reason a class still needs a lesson', () => {
  const done = { status: 'completed' as const, completedOn: D(11) }, a = P('a', week('a', { 1: done })), b = (x: Record<number, Partial<Entry>> = {}, off: string[] = []) => P('b', week('b', x), off)
  assert.deepEqual(reasons([a, b()], 1, D(11)), [], 'later today is not late'); assert.deepEqual(reasons([a, b()], 1, D(12)), [['b1', 'taught-elsewhere']]); assert.deepEqual(reasons([a, b({ 1: { status: 'skipped' } })], 1, D(12)), [])
  assert.deepEqual(reasons([P('a', week('a')), b({}, [D(13)])], 1, D(12)), [['b3', 'off']], 'a coming day off is announced'); assert.deepEqual(reasons([P('a', week('a', { 1: { publishedAt: 'x' } })), b()], 1, D(12)), [['b1', 'not-prepared']])
  const m = (entryId: string, day: string, x: Partial<Makeup> = {}): Makeup => ({ id: 'm', classroomId: 'b', entryId, day, prepared: false, removed: false, ...x })
  assert.deepEqual(reasons([a, b()], 1, D(12), [m('b1', D(13))]), [['b1', 'taught-elsewhere'], ['b3', 'makeup-took-its-day']]); assert.deepEqual(reasons([a, b()], 1, D(14), [m('b1', D(13), { removed: true })]), [['b1', 'taught-elsewhere']], 'a makeup that never happened took nothing')
  assert.deepEqual(reasons([a, b()], 1, D(14), [m('b1', D(13), { removed: true, prepared: true })]), [['b1', 'taught-elsewhere'], ['b3', 'makeup-took-its-day']])
  assert.deepEqual(reasons([P('a', week('a')), b({ 2: { plannedDate: D(11), publishedAt: 'x' } })], 1, D(11)), [['b1', 'other-lesson-prepared']]); assert.deepEqual(reasons([P('a', week('a', { 1: { kind: 'flex', ...done } })), b({ 1: { kind: 'flex' } })], 1, D(12)), [], 'a flex day is nothing to catch up on')
})
test('a grade change keeps each class’s history, ids and own days in place', () => {
  const a = P('a', week('a')), b = P('b', [...week('b', { 1: { status: 'completed', plannedDate: D(11) }, 2: { status: 'skipped' } }), E('b', 9, D(11), { origin: 'inserted', itemId: null, label: 'Own day', status: 'completed', position: 1.5 })]), g = gradePlan([a, b])
  const after = [...g.rows.map(r => r.entry)].map(e => (e.id === 'a4' ? { ...e, plannedDate: D(15) } : e.id === 'a5' ? { ...e, plannedDate: null } : e)); after.splice(3, 0, { ...E('new', 1, D(14)), id: 'new', origin: 'repeat' })
  const out = classEntries(b, g.rows, 1, after, () => 'fresh'); assert.deepEqual(out.map(e => [e.id, e.plannedDate, e.status]), [['b1', D(11), 'completed'], ['b9', D(11), 'completed'], ['b2', D(12), 'skipped'], ['b3', D(13), 'planned'], ['fresh', D(14), 'planned'], ['b4', D(15), 'planned'], ['b5', null, 'planned']]); assert.deepEqual(out.map(e => e.position), [1, 2, 3, 4, 5, 6, 7])
})

async function world() {
  const w = await pacingWorld(MORNING(8), { clock: true }), [a, b] = [...w.eight].sort((x, y) => x.period.localeCompare(y.period)), ref = w.eight[0] // the first class stands for the grade when both plans are equally common
  const own = async (c: { id: string }, n: number) => { const [e] = await w.db.query<{ id: string }>("select e.id::text from pacing_entries e join curriculum_items i on i.id = e.item_id where e.classroom_id = $1 and e.origin = 'curriculum' and i.day_number = $2", [c.id, n]); return e.id }
  const op = async (c: { id: string }, input: PacingOpInput) => { const [{ v }] = await w.db.query<{ v: number }>('select version as v from pacing_plans where classroom_id = $1', [c.id]); return w.db.tx(q => pacingOp(q, w.teacher, c.id, input, { apply: true, version: Number(v), confirm: true })) }
  const track = async () => Promise.all(w.eight.map(async c => ({ id: c.id, label: c.id, grade: '8th', version: 1, flex: 0, overflow: 0, planned: true, rows: (await w.db.query('select *, planned_date::text as planned_date from pacing_entries where classroom_id = $1 order by position', [c.id])).map(trackRow) })))
  const quarter = async () => { const [r] = await w.db.query<{ s: string; e: string; off: string[] }>('select starts_on::text as s, ends_on::text as e, days_off as off from curriculum_quarters where id = $1', [w.quarterId]); return { start: r.s, end: r.e, daysOff: r.off } }
  const other = w.eight[1], cls = async (c = other) => (await w.view()).classes.find(x => x.id === c.id)!
  return { ...w, a, b, ref, other, own, op, cls, track, quarter }
}
const run = (name: string, fn: (w: World & Awaited<ReturnType<typeof world>>) => Promise<void>) => test(name, async () => { const w = await world(); try { await fn(w as never) } finally { await w.close() } })

run('a class with other lessons: every difference is a question, nothing is saved before all are answered, and undo is exact', async w => {
  const { other: c } = w; await w.op(c, { op: 'repeat', id: await w.own(c, 5) }); await w.op(c, { op: 'to-flex', id: await w.own(c, 9) }); await w.op(c, { op: 'insert', afterId: await w.own(c, 6), kind: 'review', label: 'Own review' })
  const start = await w.raw(c), grade = await w.raw(w.ref); assert.equal((await cookbookView(w.db, w.teacher, '8th'))!.consistent, false); let v = await w.cls(); assert.equal(v.sameLessons, false); assert.equal(v.differs, true); assert.deepEqual(v.differences.map(d => d.kind).sort(), ['changed', 'extra', 'extra'])
  await assert.rejects(w.preview({ op: 'swap', id: (await w.on(D(11)))!.id, with: (await w.on(D(12)))!.id }), /different plans/)
  const ask = { op: 'align' as const, classroomId: c.id }, p = await w.preview(ask); assert.equal(p.questions.length, 3); assert.ok(p.questions.every(x => x.answer === null)); assert.match(p.note.join(' '), /3 lessons differ and need your decision/)
  await assert.rejects(w.apply(ask, p.token), /Decide first/); assert.deepEqual(await w.raw(c), start)
  const answers = Object.fromEntries(p.questions.map(x => [x.key, x.kind === 'extra' ? 'leave-out' : 'teach'])) as Record<string, 'teach' | 'leave-out'>, some = { ...answers }; delete some[p.questions[0].key]
  await assert.rejects(w.preview({ ...ask, answers: some }).then(x => w.apply({ ...ask, answers: some }, x.token)), /Decide first/); await assert.rejects(w.preview({ ...ask, answers: { ...answers, gone: 'teach' } }), /changed since your preview/)
  const r = await w.change({ ...ask, answers }); v = await w.cls(); assert.equal(v.differs, false); assert.deepEqual(v.differences, []); assert.ok((await w.view()).aligned)
  const now = await w.raw(c); assert.ok(start.every(e => now.some(x => x.id === e.id)), 'nothing is deleted'); assert.deepEqual(now.filter(e => e.status === 'planned').map(e => [e.item, e.d]), grade.filter(e => e.status === 'planned').map(e => [e.item, e.d])); assert.equal(now.filter(e => e.status === 'skipped').length, 2); assert.deepEqual(await w.raw(w.ref), grade)
  const m = (await w.on(D(11)))!; const s = await w.change({ op: 'delay', id: m.id, to: D(13) }); assert.ok((await w.view()).aligned, 'the grade moves together again'); assert.equal((await cookbookView(w.db, w.teacher, '8th'))!.consistent, true); assert.equal(gradeTracking(await w.track(), D(8))[0].aligned, true, 'the dashboard too, although one class keeps a review day of its own as history'); { const q = { id: w.quarterId, ...(await w.quarter()) }; await w.db.tx(x => editQuarterCalendar(x, w.teacher, { ...q, apply: false })) } await w.undo(s.changeId!); await w.undo(r.changeId!); assert.deepEqual(await w.raw(c), start)
})
run('a lesson that is missing in one class: the teacher adds it back or says it is not needed; undo is exact', async w => {
  const { a, b } = w; for (const n of [7, 9]) await w.db.query('delete from pacing_entries where id = $1', [await w.own(a, n)]) // either class may lack it: the plan nearest to the curriculum stands for the grade
  const start = await w.raw(a), v = await w.view(); assert.deepEqual(v.classes.map(c => c.differs), v.classes.map(c => c.id === a.id)); assert.deepEqual((await w.cls(a)).differences.map(d => [d.kind, d.label.split(':')[0]]), [['missing', 'Lesson 7'], ['missing', 'Lesson 9']])
  const [x, y] = (await w.cls(a)).differences, ask = { op: 'align' as const, classroomId: a.id, answers: { [x.key]: 'teach' as const, [y.key]: 'leave-out' as const } }, p = await w.preview(ask), y0 = await w.own(b, 9); const r = await w.apply(ask, p.token)
  assert.ok((await w.view()).aligned); const now = await w.raw(a), grade = await w.raw(b); assert.deepEqual(now.filter(e => e.status === 'planned').map(e => [e.item, e.d]), grade.filter(e => e.item !== grade.find(g => g.id === y0)?.item).map(e => [e.item, e.d]))
  await w.undo(r.changeId!); const place = (es: typeof start) => es.map((e, i) => ({ ...e, position: i })); assert.deepEqual(place(await w.raw(a)), place(start), 'the same lessons in the same order; only the gap in the numbering is closed')
})
run('a class that fell behind is listed lesson by lesson when it follows the grade again', async w => {
  const { other: c, ref } = w, four = await w.own(c, 4); await w.op(c, { op: 'postpone', id: four }) // January 8: this class needs another day; lesson 4 is on the 11th for it
  for (const n of [8, 11, 12]) { await w.now(MORNING(n)); const row = (await w.view()).rows.find(r => r.date === D(n) && r.taught.length === 0 && r.number != null)!; await w.change({ op: 'complete', id: row.id, classes: [ref.id], on: D(n) }) }
  await w.now(MORNING(13)); let v = await w.cls(); assert.deepEqual(v.needs.map(n => [n.date, n.reason]), [[D(11), 'taught-elsewhere'], [D(12), 'taught-elsewhere']], 'lesson 6 is still ahead on this class’s own date')
  const p = await w.preview({ op: 'align', classroomId: c.id }); assert.deepEqual(p.questions, []); assert.match(p.note.join(' '), /The grade’s day has passed for .*still needs/); await w.apply({ op: 'align', classroomId: c.id }, p.token)
  v = await w.cls(); const board = await w.view(); assert.ok(board.aligned); assert.deepEqual(v.needs.map(n => board.rows.find(r => r.id === n.row)!.number), [4, 5, 6], 'not one lesson disappeared'); assert.ok(v.needs.every(n => n.reason === 'taught-elsewhere'))
  await w.change({ op: 'class-makeup', id: v.needs[0].row, classroomId: c.id, to: D(14) }); await w.change({ op: 'class-skip', id: v.needs[1].row, classroomId: c.id }); assert.deepEqual((await w.cls()).needs.map(n => board.rows.find(r => r.id === n.row)!.number), [4, 6, 8])
  const own = await w.own(c, 6); assert.equal((await w.db.query("select 1 from pacing_entries where id = $1 and status = 'planned'", [own])).length, 1)
})
run('a date that passes completes nothing: unmarked and undated lessons stay on the list', async w => {
  await w.now(MORNING(13)); let v = await w.view(); assert.deepEqual(v.unmarked.map(id => v.rows.find(r => r.id === id)!.number), [1, 2, 3, 4, 5, 6]); assert.deepEqual(v.classes.flatMap(c => c.needs), [])
  await w.change({ op: 'class-skip', id: v.unmarked[0], classroomId: w.b.id }).then(() => assert.fail('must refuse'), e => assert.match(e.message, /Skip it for the whole grade/))
  await w.change({ op: 'complete', id: v.unmarked[0], classes: w.eight.map(c => c.id), on: D(5) }); assert.equal((await w.view()).unmarked.length, 5)
  const before = (await w.view()).undated.length; for (const d of [14, 15, 19, 20]) await w.cal(D(d), 'non-instructional'); v = await w.view(); assert.ok(v.undated.length >= before); assert.equal(v.rows.filter(r => r.status === 'planned' && r.number != null).length, v.pace.remaining, 'every lesson left is still in the plan')
})
run('a shorter quarter keeps every lesson: what no longer fits stays visible without a day', async w => {
  const all = (await w.view()).rows.filter(r => r.status !== 'skipped').length
  const input = { id: w.quarterId, start: '2027-01-05', end: '2027-02-12', daysOff: ['2027-01-18'] }, p = await w.db.tx(q => editQuarterCalendar(q, w.teacher, { ...input, apply: false })); await w.db.tx(q => editQuarterCalendar(q, w.teacher, { ...input, apply: true, token: p.token }))
  const v = await w.view(); assert.equal(v.rows.filter(r => r.status !== 'skipped').length, all); assert.ok(v.undated.length > 0); assert.ok(v.rows.every(r => !r.date || r.date <= '2027-02-12'))
})
