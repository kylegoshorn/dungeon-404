// Curriculum Pacing Calendar on the real class plans: one shared plan per grade, moves with preview and undo, honest pace,
// classes that fall behind, Morning Setup, history and authorization. Fictional data, fixed school clock (Thu Jan 7, 2027).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { pacingWorld, type Change, type World } from './fixtures/pacing-world.ts'
import type { SessionUser } from '../src/lib/auth.ts'
import type { Queryable } from '../src/lib/db.ts'
import { planReorder, undoReorder } from '../src/lib/cookbook/server.ts'
import { changePacing, pacingCalendar, undoPacing } from '../src/lib/curriculum/pacing-calendar.ts'
import { gradeDisplay } from '../src/lib/curriculum/grade-display.ts'
import { pacingOp } from '../src/lib/curriculum/pacing.ts'
import { openWindow, submit } from './helpers-bell.ts'
import { attendanceAction } from '../src/lib/bell-work/attendance.ts'
import { WORKBOOK_COLUMNS, createWeeklyExport } from '../src/lib/bell-work/weekly-export.ts'
import { readXlsx } from '../src/lib/sheets/xlsx-read.ts'

const D = (n: number, m = 1) => `2027-0${m}-${String(n).padStart(2, '0')}`
const using = async (f: (w: World) => Promise<void>, at?: string) => { const w = await pacingWorld(at); try { await f(w) } finally { await w.close() } }
const same = async (w: World) => { const [a, b] = await Promise.all(w.eight.map(w.raw)); assert.deepEqual(a.map(x => [x.item, x.d, x.position, x.status, x.origin]), b.map(x => [x.item, x.d, x.position, x.status, x.origin]), 'both classes keep one plan') }

test('one view per grade: every lesson once, numbered, with its original and current day, shared by the classes', () => using(async w => {
  for (const g of ['6th', '7th', '8th']) {
    const b = await w.view(g); assert.ok(b.editable && b.aligned); assert.equal(b.classes.length, 2); assert.equal(b.rows.length, new Set(b.rows.map(r => r.id)).size)
    const first = b.rows.find(r => r.number === 1)!; assert.equal(first.date, D(5)); assert.equal(first.original, D(5)); assert.ok(first.title && !first.title.startsWith('Day '))
    assert.equal(b.days[D(18)].tag, 'off'); assert.ok(!b.dates.includes(D(18)))
  }
  const v = await pacingCalendar(w.db, w.teacher, { grade: '7th' }); assert.deepEqual(v.grades, ['6th', '7th', '8th']); assert.equal(v.quarter!.id, w.quarterId); assert.equal(v.grade, '7th')
}))

test('preview changes nothing; saving moves every class of the grade, keeps every lesson identity and never touches another grade', () => using(async w => {
  const a = (await w.on(D(11)))!, before = await w.raw(w.eight[0]), seven = await w.view('7th'), p = await w.preview({ op: 'place', id: a.id, to: D(8) }).catch((e: Error) => e)
  assert.match(String(p), /already has a lesson/); const s = await w.preview({ op: 'swap', id: a.id, with: (await w.on(D(8)))!.id }); assert.equal(s.changes.length, 2)
  assert.deepEqual(await w.raw(w.eight[0]), before); await w.change({ op: 'swap', id: a.id, with: (await w.on(D(8)))!.id }); await same(w)
  assert.equal((await w.on(D(8)))!.id, a.id); const after = await w.raw(w.eight[0]); assert.deepEqual(after.map(x => x.id).sort(), before.map(x => x.id).sort())
  assert.deepEqual((await w.view('7th')).rows, seven.rows); assert.equal((await w.on(D(8)))!.original, D(11), 'the original day stays visible')
  assert.equal((await w.db.query("select 1 from curriculum_items where updated_at > created_at + interval '1 minute'")).length, 0, 'the curriculum itself is not rewritten')
}))

test('postpone, insert, teach again, makeup, skip and undo, one after another', () => using(async w => {
  const start = await Promise.all(w.eight.map(w.raw)), ids: string[] = [], x = (await w.on(D(12)))!, y = (await w.on(D(14)))!
  const lastFree = (await w.view()).rows.filter(r => r.date).length
  ids.push((await w.change({ op: 'insert', id: x.id, to: D(14) })).changeId!); assert.equal((await w.on(D(14)))!.id, x.id); assert.equal((await w.on(D(13)))!.id, y.id); await same(w)
  ids.push((await w.change({ op: 'add', kind: 'makeup', to: D(13) })).changeId!); assert.equal((await w.on(D(13)))!.kind, 'makeup'); assert.equal((await w.on(D(14)))!.id, y.id); await same(w)
  ids.push((await w.change({ op: 'repeat', id: y.id, to: D(15) })).changeId!); const again = (await w.on(D(15)))!; assert.equal(again.origin, 'repeat'); assert.equal(again.number, null); await same(w)
  const z = (await w.on(D(20)))!; ids.push((await w.change({ op: 'skip', id: z.id, close: true })).changeId!); assert.equal((await w.view()).rows.find(r => r.id === z.id)!.status, 'skipped'); await same(w)
  const d = (await w.on(D(21)))!; ids.push((await w.change({ op: 'delay', id: d.id, to: D(25) })).changeId!); assert.equal((await w.on(D(25)))!.id, d.id); assert.equal(await w.on(D(21)), undefined); await same(w)
  assert.ok(lastFree > 0); await assert.rejects(w.undo(ids[1]), /changed again since|is on|later change/, 'an earlier change cannot be pulled out from under a later one')
  for (const c of [...ids].reverse()) await w.undo(c)
  assert.deepEqual(await Promise.all(w.eight.map(w.raw)), start, 'everything is exactly as before, positions included'); await assert.rejects(w.undo(ids[0]), /already undone/)
}))

test('a lesson without a day takes a flex day; undo gives both back', () => using(async w => {
  await w.cal(D(13), 'non-instructional', { grade: '8th' }); const v = await w.view(), flex = v.rows.find(r => r.kind === 'flex' && r.date)!, lost = v.rows.find(r => r.number != null && !r.date)!, start = await Promise.all(w.eight.map(w.raw))
  const r = await w.change({ op: 'use', id: lost.id, to: flex.date! }); assert.equal((await w.on(flex.date!))!.id, lost.id); assert.equal((await w.view()).rows.find(x => x.id === flex.id)!.status, 'skipped'); await same(w)
  await w.undo(r.changeId!); assert.deepEqual(await Promise.all(w.eight.map(w.raw)), start)
}))

test('days off, weekends, past days and the end of the quarter are never lesson days', () => using(async w => {
  const a = (await w.on(D(11)))!; for (const to of [D(18), D(16), D(6), D(11, 3)]) await assert.rejects(w.preview({ op: 'place', id: a.id, to }), /no school|Past days/)
  await w.cal(D(13), 'non-instructional'); await assert.rejects(w.preview({ op: 'place', id: a.id, to: D(13) }), /no school/); await same(w)
}))

test('taught and prepared lessons are protected, and stay on their day when others move', () => using(async w => {
  const first = (await w.on(D(5)))!, today = (await w.on(D(7)))!; await w.change({ op: 'complete', id: first.id, classes: w.eight.map(c => c.id), on: D(5) })
  await w.lock(); const sessions = await w.db.query('select * from bell_sessions order by id'), next = (await w.on(D(8)))!
  for (const id of [first.id, today.id]) for (const c of [{ op: 'delay', id, to: D(12) }, { op: 'swap', id, with: next.id }, { op: 'skip', id, close: true }] as const) await assert.rejects(w.preview(c), /cannot be/)
  await assert.rejects(w.preview({ op: 'insert', id: next.id, to: D(7) }), /prepared/)
  await w.change({ op: 'delay', id: next.id, to: D(12) }); const v = await w.view(); assert.equal(v.rows.find(r => r.id === today.id)!.date, D(7)); assert.equal(v.rows.find(r => r.id === first.id)!.date, D(5))
  assert.deepEqual(await w.db.query('select * from bell_sessions order by id'), sessions, 'Bell Work is untouched')
  // Teach it again: the lesson keeps its day and its Bell Work; the new day has no Bell Work yet.
  await w.change({ op: 'repeat', id: today.id, to: D(8) }); const [copy] = await w.db.query("select item_id::text as i, bell_session_id, published_at from pacing_entries where origin='repeat' limit 1"); assert.equal(copy.bell_session_id, null); assert.equal(copy.published_at, null)
  assert.deepEqual(await w.db.query('select * from bell_sessions order by id'), sessions)
}))

test('student answers, punctuality, approved times, XP, snapshots and the weekly export stay the same through every pacing change', () => using(async w => {
  await w.lock(); const { db, teacher } = w, [s] = await db.query<{ id: string }>('select id from bell_sessions where classroom_id=$1', [w.eight.find(x => x.period === '1')!.id]), item = (await w.raw(w.eight[0])).find(x => x.d === D(7))!.item
  const [a, b, c] = (await db.query<{ i: string }>('select student_id as i from bell_roster where session_id=$1 order by student_id', [s.id])).map(r => r.i); assert.ok(c, 'three fictional students')
  await openWindow(db, s.id); await submit(db, s.id, a, 'fictional first answer'); await openWindow(db, s.id, false); await submit(db, s.id, b, 'fictional late answer')
  const soon = (m: number) => new Date(Math.floor(Date.now() / 1000) * 1000 + m * 60_000).toISOString(), [{ now }] = await db.query<{ now: number }>('select extract(epoch from now())::float8*1000 as now'), t = (m: number) => new Date(Date.parse(soon(m)) - Date.now() + now).toISOString()
  await db.tx(q => attendanceAction(q, teacher, { sessionId: s.id, ids: [c], kind: 'timing', note: 'Fictional approved time', deadline: t(50), closesAt: t(80) }))
  const tables = ['bell_sessions', 'bell_roster', 'bell_responses', 'bell_response_revisions', 'xp_events']
  const history = async () => Object.fromEntries(await Promise.all(tables.map(async x => [x, (await db.query(`select to_jsonb(t) as r from ${x} t order by to_jsonb(t)::text`)).map(r => r.r)])))
  const rows = async () => { // the export without its new random student references
    const out = await db.tx(q => createWeeklyExport(q, teacher, { grade: '8th', monday: D(4) })), [h, ...r] = readXlsx(out.workbook).sheets.find(x => x.name === 'Bell Work Responses')!.rows.map(x => x.map(v => String(v?.value ?? '')))
    assert.deepEqual(h, [...WORKBOOK_COLUMNS]); return r.map(x => x.slice(1).join('|')).sort() }
  const before = await history(), exported = await rows(); assert.equal(before.bell_responses.length, 2); assert.ok(before.xp_events.length); assert.ok(exported.some(r => r.includes('fictional first answer')))

  const l = async (d: number, m = 1) => (await w.on(D(d, m)))!.id
  await w.change({ op: 'swap', id: await l(8), with: await l(11) }); await w.change({ op: 'insert', id: await l(12), to: D(14) }); await w.change({ op: 'delay', id: await l(13), to: D(14) })
  await w.change({ op: 'repeat', id: await l(7), to: D(8) }); await w.change({ op: 'skip', id: await l(19), close: true }); await w.cal(D(15), 'non-instructional'); await w.cal(D(12), 'two-hour-delay')
  const made = await w.change({ op: 'add', kind: 'makeup', to: D(20) }); await w.undo(made.changeId!); await w.change({ op: 'complete', id: await l(7), classes: w.eight.map(x => x.id), on: D(7) })
  assert.deepEqual(await history(), before, 'nothing a student did or was promised has changed'); assert.deepEqual(await rows(), exported, 'the export of that week is the same')
  const [link] = await db.query("select item_id::text as i from pacing_entries where bell_session_id=$1", [s.id]); assert.equal(link.i, item, 'the Bell Work still belongs to its lesson')

  // A late improvement of an on-time answer stays on time and earns nothing more.
  await submit(db, s.id, a, 'fictional improved answer', 1); const xp = (await db.query('select to_jsonb(t) as r from xp_events t order by to_jsonb(t)::text')).map(r => r.r); assert.deepEqual(xp, before.xp_events)
  assert.ok((await rows()).some(r => r.includes('fictional improved answer') && r.includes('|on time|')))
}))

test('undo stops when a lesson was prepared, taught or moved since, and changes nothing', () => using(async w => {
  const a = (await w.on(D(8)))!, r = await w.change({ op: 'swap', id: a.id, with: (await w.on(D(7)))!.id }); await w.lock()
  const now = await w.raw(w.eight[0]); await assert.rejects(w.undo(r.changeId!), /prepared for class since/); assert.deepEqual(await w.raw(w.eight[0]), now)
  const m = await w.change({ op: 'place', id: (await w.on(D(11)))!.id, to: D(9, 3) }).catch(() => null)
  const s = await w.change({ op: 'swap', id: (await w.on(D(12)))!.id, with: (await w.on(D(13)))!.id }); await w.cal(D(12), 'non-instructional'); await assert.rejects(w.undo(s.changeId!), /changed again since|no school/); assert.ok(m === null || m.changeId)
}))
test('undo after the old day has passed is refused in words', () => using(async w => {
  const r = await w.change({ op: 'skip', id: (await w.on(D(8)))!.id, close: false }), t = await w.change({ op: 'place', id: (await w.on(D(11)))!.id, to: D(8) }); w.now('2027-01-12T12:00:00Z')
  await assert.rejects(w.undo(t.changeId!), /has passed/); await w.undo(r.changeId!).then(() => assert.fail('must refuse'), e => assert.match(e.message, /is on|has passed/))
}))

test('ahead and behind: only lessons marked taught count; a closed day moves the expectation, not the pace', () => using(async w => {
  w.now('2027-01-12T21:00:00Z'); let v = await w.view(); assert.equal(v.pace.completed, 0); assert.equal(v.pace.difference, -v.pace.expectedBefore, 'a date in the past completes nothing')
  for (const d of [5, 6, 7, 8, 11]) await w.change({ op: 'complete', id: (await w.on(D(d)))!.id, classes: w.eight.map(c => c.id), on: D(d) })
  v = await w.view(); assert.equal(v.pace.difference, 0); assert.equal(v.pace.closed, 0)
  await w.cal(D(13), 'non-instructional'); await w.cal(D(14), 'non-instructional'); w.now('2027-01-15T12:00:00Z'); v = await w.view()
  assert.equal(v.pace.closedSoFar, 2); assert.equal(v.pace.difference, -1, 'Tuesday’s lesson is still not marked; the two closed days are not counted')
  await w.change({ op: 'complete', id: (await w.on(D(12)))!.id, classes: w.eight.map(c => c.id), on: D(12) }); assert.equal((await w.view()).pace.difference, 0)
  await w.change({ op: 'complete', id: (await w.on(D(15)))!.id, classes: w.eight.map(c => c.id), on: D(15) }); await w.change({ op: 'complete', id: (await w.on(D(19)))!.id, classes: w.eight.map(c => c.id), on: D(15) }); assert.equal((await w.view()).pace.difference, 1)
  await assert.rejects(w.change({ op: 'complete', id: (await w.on(D(20)))!.id, classes: [w.eight[0].id], on: D(20) }), /on or after/)
}))

test('one class falls behind: it is shown, gets its own makeup day, and the shared plan does not split or advance it', () => using(async w => {
  const [a, b] = w.eight, l = (await w.on(D(7)))!; await w.cal(D(7), 'non-instructional', { classroomId: b.id }); await w.lock()
  assert.equal((await w.db.query('select 1 from bell_sessions')).length, 1, 'only the class that meets is prepared')
  assert.match((await w.preview({ op: 'class-makeup', id: l.id, classroomId: b.id, to: D(12) })).summary, /^Period \d only: makeup of/, 'a class that is off today can plan its makeup right away')
  await assert.rejects(w.preview({ op: 'class-makeup', id: l.id, classroomId: a.id, to: D(12) }), /still has that lesson ahead/)
  await w.change({ op: 'complete', id: l.id, classes: [a.id], on: D(7) }); w.now('2027-01-08T12:00:00Z')
  let v = await w.view(), cb = v.classes.find(c => c.id === b.id)!; assert.ok(v.aligned); assert.deepEqual(cb.needs.map(n => [n.row, n.makeup]), [[l.id, null]]); assert.deepEqual(v.classes.find(c => c.id === a.id)!.needs, []); assert.equal(cb.pace.completed, 0)
  await assert.rejects(w.preview({ op: 'class-makeup', id: l.id, classroomId: b.id, to: D(18) }), /no class on that day/)
  const p = await w.change({ op: 'class-makeup', id: l.id, classroomId: b.id, to: D(12) }); assert.match(p.note.join(), /instead of Lesson .* and then still needs that lesson.*other classes get no extra work/); v = await w.view(); assert.equal(v.classes.find(c => c.id === b.id)!.needs[0].makeup!.day, D(12)); assert.equal(v.rows.find(r => r.id === l.id)!.date, D(7))
  await w.cal(D(12), 'non-instructional', { classroomId: b.id }); assert.equal((await w.view()).classes.find(c => c.id === b.id)!.needs[0].makeup!.open, false, 'a makeup on a day that was closed later is flagged')
  await w.change({ op: 'class-makeup', id: l.id, classroomId: b.id, to: D(13) }); w.now('2027-01-13T21:00:00Z')
  const r = await w.change({ op: 'complete', id: l.id, classes: [b.id], on: D(13) }); v = await w.view(); const open = (v: Awaited<ReturnType<World['view']>>) => v.classes.find(c => c.id === b.id)!.needs.map(n => v.rows.find(r => r.id === n.row)!.date); assert.deepEqual(open(v), [D(12), D(13)], 'the lesson of the second day off and the one that gave its day to the makeup are left'); assert.equal((await w.db.query('select completed_on::text as d from pacing_entries where classroom_id=$1 and status=$2', [b.id, 'completed']))[0].d, D(13)); assert.ok(v.aligned)
  await w.undo(r.changeId!); assert.deepEqual(open(await w.view()), [D(7), D(12), D(13)], 'a wrong mark can be taken back'); assert.equal((await w.db.query("select 1 from pacing_entries where status='completed'")).length, 1)
}))

test('a class with its own dates is named, blocks shared moves, and can follow the grade again', () => using(async w => {
  const [a, b] = w.eight, [p] = await w.db.query('select version from pacing_plans where classroom_id=$1', [b.id]), rows = await w.raw(b)
  await w.db.tx(q => pacingOp(q, w.teacher, b.id, { op: 'postpone', id: rows.find(r => r.d === D(12))!.id }, { apply: true, version: Number(p.version) }))
  const v = await w.view(); assert.equal(v.aligned, false); assert.deepEqual(v.classes.map(c => c.differs).filter(Boolean).length, 1)
  await assert.rejects(w.preview({ op: 'insert', id: (await w.on(D(11)))!.id, to: D(13) }), /different plans/)
  const r = await w.change({ op: 'align', classroomId: b.id }); assert.ok((await w.view()).aligned); assert.deepEqual((await w.raw(b)).map(x => x.id), rows.map(x => x.id)); assert.ok(r.changeId); void a
}))

test('Morning Setup shows the lesson the pacing calendar has for today, and refuses a page that is out of date', () => using(async w => {
  const key = async () => (await gradeDisplay(w.db, w.teacher, '8th', {})).selected, seen = await w.planned(), before = await key(), tomorrow = (await w.on(D(8)))!
  await w.change({ op: 'swap', id: tomorrow.id, with: (await w.on(D(7)))!.id }); const after = await key(); assert.notEqual(after, before)
  assert.equal((await w.items()).find(i => i.key === after)!.title, tomorrow.title)
  await assert.rejects(w.lock(D(7), seen), /changed since this page was loaded/); assert.equal((await w.db.query('select 1 from bell_sessions')).length, 0)
  await w.lock(D(7), await w.planned()); const v = await w.view(); assert.equal(v.rows.find(r => r.id === tomorrow.id)!.prepared, true); assert.equal((await gradeDisplay(w.db, w.teacher, '6th', {})).items.length > 0, true)
}))

test('Off with open days: the push stops at the first open day', () => using(async w => {
  const x = (await w.on(D(14)))!, end = (await w.view()).rows.filter(r => r.date && r.date > D(14)).map(r => [r.id, r.date]); await w.change({ op: 'skip', id: x.id, close: false }); await w.cal(D(12), 'non-instructional')
  const v = await w.view(); assert.deepEqual(v.rows.filter(r => r.date && r.date > D(14) && r.status !== 'skipped').map(r => [r.id, r.date]), end); await same(w)
}))

test('only the owner sees or changes a plan; students are refused; bad input is refused', () => using(async w => {
  const a = (await w.on(D(11)))!, [s] = await w.db.query("select user_id::text as id from students limit 1"), student = { id: s.id, role: 'student' } as SessionUser
  const [o] = await w.db.query("insert into app_users(username,password_hash,role,display_name) values ('other.teacher','x','teacher','Other') returning id::text").catch(() => w.db.query("select id::text from app_users where role='teacher' and id<>$1 limit 1", [w.teacher.id])), other = { id: o?.id ?? crypto.randomUUID(), role: 'teacher' } as SessionUser
  await assert.rejects(pacingCalendar(w.db, student), /Staff only/); await assert.rejects(w.db.tx(q => changePacing(q, student, w.full({ op: 'skip', id: a.id, close: true }))), /Staff only/)
  assert.equal((await pacingCalendar(w.db, other, { quarterId: w.quarterId })).quarter, null); await assert.rejects(w.db.tx(q => changePacing(q, other, w.full({ op: 'skip', id: a.id, close: true }))), /Quarter not found/)
  const r = await w.change({ op: 'skip', id: a.id, close: true }); await assert.rejects(w.db.tx(q => undoPacing(q, other, r.changeId!)), /not found/); await assert.rejects(w.db.tx(q => undoPacing(q, student, r.changeId!)), /Staff only/)
  for (const bad of [null, {}, { op: 'drop' }, w.full({ op: 'place', id: a.id, to: 'soon' } as never), { ...w.full({ op: 'skip', id: a.id, close: true }), extra: 1 }]) await assert.rejects(w.db.tx(q => changePacing(q, w.teacher, bad)), /Choose a lesson/)
}))

test('a finished quarter is history: it can be read, not changed', () => using(async w => {
  const a = (await w.on(D(11)))!; w.now('2027-03-15T12:00:00Z'); const v = await w.view(); assert.equal(v.editable, false); assert.ok(v.rows.length > 30); await assert.rejects(w.preview({ op: 'skip', id: a.id, close: true }), /finished/)
}))

test('migration 104 is additive and protected; its rollback refuses while it holds data; without it the calendar can still be read', { skip: process.env.TEST_DATABASE_URL ? false : 'needs psql and PostgreSQL' }, () => using(async w => {
  const sql = readFileSync('db/migrations/104_pacing_calendar.sql', 'utf8').replace(/--.*$/gm, ''); assert.doesNotMatch(sql, /\b(drop \w|delete from|update \w+ set|truncate|insert into)/i)
  assert.deepEqual([...sql.matchAll(/alter table (\w+)/g)].map(m => m[1]).sort(), ['pacing_calendar_changes', 'pacing_class_makeups']); assert.ok((await w.db.query("select relrowsecurity as on from pg_class where relname in ('pacing_calendar_changes','pacing_class_makeups')")).every(r => r.on))
  const run = (n = 104) => { try { return execFileSync('psql', [(w.db as unknown as { url: string }).url, '-X', '-v', 'ON_ERROR_STOP=1', '-f', `db/ops/rollback-${n}.sql`], { encoding: 'utf8', stdio: 'pipe' }) } catch (e) { return String((e as { stderr: string }).stderr) } }
  const a = (await w.on(D(11)))!; await w.change({ op: 'swap', id: a.id, with: (await w.on(D(12)))!.id }); const plan = await w.raw(w.eight[0]); assert.match(run(), /Run db\/ops\/rollback-105.sql first/); assert.match(run(105), /ROLLBACK 105 DONE/); assert.match(run(), /Refusing: the pacing calendar tables hold data/)
  await w.db.query('delete from pacing_calendar_changes'); assert.match(run(), /ROLLBACK 104 DONE/); assert.deepEqual(await w.raw(w.eight[0]), plan, 'lesson dates stay')
  const v = await pacingCalendar(w.db, w.teacher, { grade: '8th', quarterId: w.quarterId }); assert.equal(v.ready, false); assert.equal(v.board!.editable, false); assert.ok(v.board!.rows.length > 30)
}))

test('a Cookbook reorder and its undo hold the classes in the same order as every other schedule change', () => using(async w => {
  // Periods in the opposite order of the ids: locking “by period” would then be the wrong way round.
  const ids = w.eight.map(c => c.id).sort(); for (const [i, id] of ids.entries()) await w.db.query('update classrooms set period = $2 where id = $1', [id, String(ids.length - i)])
  const held = async <T>(f: (q: Queryable) => Promise<T>) => { const seen: string[] = []; const r = await w.db.tx(async q => f({ query: ((sql: string, v?: unknown[]) => { if (sql.includes("'pacing:'")) seen.push(String(v![0])); return q.query(sql, v) }) as Queryable['query'] } as Queryable)); return { r, seen: [...new Set(seen)] } }
  const order = (await w.raw(w.eight.find(c => c.id === ids.at(-1))!)).map(e => e.id); [order[6], order[7]] = [order[7], order[6]]
  const raw = { grade: '8th', scope: 'quarter' as const, order }, p = await w.db.tx(q => planReorder(q, w.teacher, raw))
  const saved = await held(q => planReorder(q, w.teacher, raw, true, p.token)); assert.deepEqual(saved.seen, ids)
  const back = await w.db.tx(q => undoReorder(q, w.teacher, saved.r.changeId!)), undone = await held(q => undoReorder(q, w.teacher, saved.r.changeId!, true, back.token)); assert.deepEqual(undone.seen, ids); await same(w)
  const move: Change = { op: 'swap', id: (await w.on(D(8)))!.id, with: (await w.on(D(11)))!.id }, { token } = await w.preview(move)
  assert.deepEqual((await held(q => changePacing(q, w.teacher, w.full(move), true, token))).seen, ids, 'the pacing calendar too')
}))
