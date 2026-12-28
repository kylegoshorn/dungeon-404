// Final classroom practicality sprint: grade-first scope, end-at-time timer, Bell Work schedules and school-day
// controls, the simple display editor and the master sound policy. Fictional data only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { freshDb } from './helpers.ts'
import { resolveScope, resolveClass, scopeKind, periodLabel, type ScopeClass } from '../src/lib/scope.ts'
import { applyTimer, viewTimer, IDLE, parseClockTime, schoolClockInstant } from '../src/lib/classroom/timer-model.ts'
import { defaultSchedule, sessionWindow } from '../src/lib/bell-work/schedule.ts'
import { withDayKind, dayKindOf, bellPreview, DAY_KINDS } from '../src/lib/bell-work/school-day-model.ts'
import { classSchedule, setSchoolDay } from '../src/lib/bell-work/school-day.ts'
import { openBell, publishWithBell } from '../src/lib/bell-work/server.ts'
import { saveLesson, saveDisplay, lessonInput } from '../src/lib/classroom/lessons.ts'
import { mergeQuick, quickOf, saveQuickDisplay, markWritten, type QuickFields } from '../src/lib/classroom/quick-display.ts'
import { classroomAudio, setClassroomAudio, studentsQuiet, projectorQuiet, AUDIO_MODES } from '../src/lib/classroom/audio.ts'
import { setClassroomQuiet } from '../src/lib/classroom-presentation.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const root = path.resolve(import.meta.dirname, '..')
const src = (f: string) => readFileSync(path.join(root, f), 'utf8')
const iso = (d: Date) => d.toISOString()

// ── Grade-first scope ──────────────────────────────────────────────────────────────────────────────────────
const C = (id: string, grade: string, period: string): ScopeClass => ({ id: id.padEnd(36, '0'), name: `${grade} Grade · Period ${period}`, grade, period })
const p1 = C('a1', '8th', '1'), p2 = C('a2', '8th', '2'), p3 = C('b3', '7th', '3'), p4 = C('b4', '7th', '4'), p5 = C('c5', '6th', '5')
const all = [p5, p3, p4, p1, p2]

test('scope: one grade choice plus an optional period; never guesses for an ambiguous grade', () => {
  const g = resolveScope(all, { grade: '8th' })!
  assert.equal(g.grade, '8th'); assert.equal(g.all, true); assert.equal(g.cls, null, 'two 8th-grade periods: no class chosen')
  assert.deepEqual(g.gradeClasses.map(c => c.id), [p1.id, p2.id])
  assert.deepEqual(g.grades, ['6th', '7th', '8th'])
  const one = resolveScope(all, { c: p4.id })!
  assert.equal(one.cls?.id, p4.id); assert.equal(one.grade, '7th'); assert.equal(one.all, false)
  const sixth = resolveScope(all, { grade: '6th' })!
  assert.equal(sixth.cls?.id, p5.id, 'a grade with one period resolves to it'); assert.equal(sixth.all, true)
  // Remembered choice on this device, then URL wins.
  assert.equal(resolveScope(all, {}, { cls: p2.id, scope: 'class' })!.cls?.id, p2.id)
  assert.equal(resolveScope(all, {}, { cls: p2.id, scope: 'all' })!.cls, null)
  assert.equal(resolveScope(all, { grade: '7th' }, { cls: p2.id, scope: 'class' })!.grade, '7th')
  // An unauthorized or malformed class id is ignored, never trusted.
  const unknown = resolveScope(all, { c: '0'.repeat(8) + '-0000-4000-8000-' + '0'.repeat(12) }, { grade: '8th' })!
  assert.equal(unknown.grade, '8th'); assert.equal(unknown.cls, null, 'an unknown class falls back to the remembered grade, not a guess')
  assert.equal(resolveScope(all, { c: "' or 1=1 --" }, { grade: '7th' })!.cls, null)
  assert.equal(resolveScope([], {}), null)
  // Older single-class tools show exactly which class they use (remembered in grade, else first in grade).
  assert.equal(resolveClass(all, null, { grade: '8th', cls: p2.id })?.id, p2.id)
  assert.equal(resolveClass(all, null, { grade: '8th', cls: p4.id })?.id, p1.id)
  assert.equal(periodLabel(p3), 'Period 3')
})

test('scope: grade-level workflows default to the whole grade; class-only tools ask for a period', () => {
  const q = (s = '') => new URLSearchParams(s)
  for (const p of ['/teacher/bell-display', '/teacher/cfu', '/teacher/xp-import', '/teacher/achievements']) assert.equal(scopeKind(p, q()), 'grade', p)
  assert.equal(scopeKind('/teacher/xp', q('tab=classes')), 'grade')
  assert.equal(scopeKind('/teacher/xp', q('tab=seating')), 'choose')
  for (const p of ['/teacher', '/teacher/today', '/teacher/timer', '/teacher/seating', '/teacher/bell-work', '/teacher/pacing']) assert.equal(scopeKind(p, q()), 'choose', p)
  // Class-only pages gate on a chosen period instead of picking the first class.
  for (const f of ['src/app/teacher/seating/page.tsx', 'src/app/teacher/bell-work/page.tsx', 'src/app/teacher/pacing/page.tsx', 'src/app/teacher/command-center.tsx']) assert.ok(src(f).includes('classGate('), f)
  assert.match(src('src/app/teacher/today/page.tsx'), /<CommandCenter searchParams=\{searchParams\}/, 'Today delegates to the gated command center')
  assert.match(src('src/app/teacher/timer/page.tsx'), /await requireStaff\(\)/)
  assert.match(src('src/app/teacher/timer/page.tsx'), /roomKey=\{.+user\.id.+room-timer/)
  // The class is named once: no per-page class tab rows or class bars remain in the daily pages.
  for (const f of ['src/app/teacher/today-classroom.tsx', 'src/app/teacher/pacing/page.tsx', 'src/app/teacher/xp/page.tsx', 'src/app/teacher/bell-display/page.tsx']) {
    assert.ok(!src(f).includes('class-tabs') && !src(f).includes('ClassBar'), f)
  }
  // Bulk XP across periods is confirmed, naming each period.
  assert.match(src('src/app/teacher/deck.tsx'), /periods\.length > 1 && !confirm\(/)
  // CFU: browse a grade; launching needs a class (buttons disabled without one).
  assert.match(src('src/app/teacher/cfu/client.tsx'), /disabled=\{pending \|\| row\.archived \|\| !classroomId\}/)
})

// ── Timer: end at an exact school-clock time ───────────────────────────────────────────────────────────────
test('timer: clock times parse only when unambiguous', () => {
  assert.equal(parseClockTime('1:30 PM'), '13:30')
  assert.equal(parseClockTime('1:30pm'), '13:30')
  assert.equal(parseClockTime('1 pm'), '13:00')
  assert.equal(parseClockTime('9:15 a.m.'), '09:15')
  assert.equal(parseClockTime('12:05 AM'), '00:05')
  assert.equal(parseClockTime('12:10 PM'), '12:10')
  assert.equal(parseClockTime('1:30', 'PM'), '13:30')
  assert.equal(parseClockTime('13:45'), '13:45')
  assert.equal(parseClockTime('1:30'), null, 'no AM/PM: ambiguous')
  for (const bad of ['25:00', '1:75 PM', '', 'soon', '13:30 PM']) assert.equal(parseClockTime(bad), null, bad)
})

test('timer: End at time stores the exact end from the server clock, refuses past times, never schedules tomorrow', () => {
  const now = new Date('2026-12-16T18:00:00Z') // 1:00 PM EST
  const r = applyTimer(IDLE, { op: 'until', at: '13:30', label: 'Finish the lab' }, now)
  assert.equal(r.state, 'running'); assert.equal(iso(new Date(r.ends_at!)), '2026-12-16T18:30:00.000Z')
  assert.equal(viewTimer(r, now).remainingMs, 30 * 60_000)
  assert.throws(() => applyTimer(IDLE, { op: 'until', at: '12:30' }, now), /already passed today/)
  assert.throws(() => applyTimer(IDLE, { op: 'until', at: '13:00' }, now), /already passed/)
  assert.throws(() => applyTimer(IDLE, { op: 'until', at: '23:59' }, now), /more than 180 minutes/)
  assert.throws(() => applyTimer(IDLE, { op: 'until', at: '1:30 PM' }, now), /Enter a time/)
  // DST: the same wall-clock time maps to the right instant on either side of the change.
  assert.equal(iso(schoolClockInstant('2027-03-12', '09:15')), '2027-03-12T14:15:00.000Z')
  assert.equal(iso(schoolClockInstant('2027-03-15', '09:15')), '2027-03-15T13:15:00.000Z')
  const summer = applyTimer(IDLE, { op: 'until', at: '10:00' }, new Date('2027-03-15T13:20:00Z'))
  assert.equal(iso(new Date(summer.ends_at!)), '2027-03-15T14:00:00.000Z')
  // Pause freezes what is left; resuming moves the end later by the pause (shown to the teacher on the button).
  const paused = applyTimer(r, { op: 'pause' }, new Date('2026-12-16T18:10:00Z'))
  assert.equal(paused.remaining_ms, 20 * 60_000); assert.equal(paused.ends_at, null)
  const resumed = applyTimer(paused, { op: 'resume' }, new Date('2026-12-16T18:15:00Z'))
  assert.equal(iso(new Date(resumed.ends_at!)), '2026-12-16T18:35:00.000Z')
  const ui = src('src/components/mission-timer.tsx')
  assert.ok(ui.includes('Resume · ends') && ui.includes('End at time') && ui.includes('Duration'))
})

// ── Bell Work schedules ────────────────────────────────────────────────────────────────────────────────────
test('schedule: the four configured classes, every day type, with 15-minute opening and 3-minute grace', () => {
  const table: [string, string, string[][]][] = [
    ['8th', '1', [['09:15', '10:00'], ['09:55', '10:30'], ['10:40', '11:10']]],
    ['8th', '2', [['10:05', '10:50'], ['10:35', '11:10'], ['11:15', '11:45']]],
    ['7th', '3', [['11:27', '12:12'], ['11:53', '12:28'], ['12:01', '12:31']]],
    ['7th', '4', [['12:47', '13:32'], ['13:03', '13:38'], ['12:36', '13:06']]],
  ]
  const mon = '2026-12-14', wed = '2026-12-16', est = (d: string, t: string) => new Date(`${d}T${t}:00-05:00`).getTime()
  for (const [g, p, [std, wsl, dly]] of table) {
    const s = defaultSchedule(g, p)!
    assert.deepEqual([s.types.standard, s.types.wednesday, s.types.delay].map(x => [x.start, x.end]), [std, wsl, dly], `${g} P${p}`)
    const m = sessionWindow(s, mon)
    assert.equal(m.type, 'standard')
    assert.equal(m.opensAt.getTime(), est(mon, std[0]) - 15 * 60_000, 'opens 15 minutes before the bell')
    assert.equal(m.deadline.getTime(), est(mon, std[0]) + 3 * 60_000, 'on time until exactly 3 minutes after the bell')
    assert.equal(m.closesAt.getTime(), est(mon, std[1]), 'late accepted until class ends')
    const w = sessionWindow(s, wed)
    assert.equal(w.type, 'wednesday', 'Wednesday late start needs no manual selection')
    assert.equal(w.deadline.getTime(), est(wed, wsl[0]) + 3 * 60_000)
    const d = sessionWindow(withDayKind(s, mon, 'delay'), mon)
    assert.equal(d.type, 'delay'); assert.equal(d.deadline.getTime(), est(mon, dly[0]) + 3 * 60_000)
  }
  assert.equal(defaultSchedule('6th', '5'), null, '6th grade uses Typing.com; no times are invented')
  // Two classes' grace periods are each 3 minutes (6 minutes across two periods), never shared.
  const a = sessionWindow(defaultSchedule('8th', '1')!, mon), b = sessionWindow(defaultSchedule('8th', '2')!, mon)
  assert.equal((a.deadline.getTime() - a.opensAt.getTime()) - 15 * 60_000 + (b.deadline.getTime() - b.opensAt.getTime()) - 15 * 60_000, 6 * 60_000)
  // DST: 09:15 stays 09:15 school time.
  assert.equal(iso(sessionWindow(defaultSchedule('8th', '1')!, '2027-03-15').deadline), '2027-03-15T13:18:00.000Z')
})

test('school day: Automatic, Normal, Wednesday, Delay and No school map onto the date override', () => {
  const s = defaultSchedule('7th', '4')!, wed = '2026-12-16', mon = '2026-12-14'
  assert.deepEqual([...DAY_KINDS], ['automatic', 'normal', 'wednesday', 'delay', 'none'])
  assert.equal(dayKindOf(s, wed), 'automatic')
  assert.equal(sessionWindow(withDayKind(s, wed, 'normal'), wed).type, 'standard', 'a Wednesday can be run on the normal bell')
  assert.equal(sessionWindow(withDayKind(s, mon, 'wednesday'), mon).type, 'wednesday')
  assert.equal(dayKindOf(withDayKind(s, mon, 'delay'), mon), 'delay')
  assert.throws(() => sessionWindow(withDayKind(s, mon, 'none'), mon), /No instruction/)
  assert.equal(dayKindOf(withDayKind(s, mon, 'none'), mon), 'none')
  assert.deepEqual(withDayKind(withDayKind(s, mon, 'delay'), mon, 'automatic').overrides, {}, 'Automatic removes the exception')
  assert.throws(() => sessionWindow(s, '2026-12-19'), /No instruction/, 'weekends have no session')
  assert.throws(() => sessionWindow(s, '2026-12-28', ['2026-12-28']), /No instruction/, 'holidays have no session')
  const pv = bellPreview(withDayKind(s, mon, 'delay'), mon)
  assert.ok(pv.ok && pv.bell === '2026-12-14T17:36:00.000Z' && pv.deadline === '2026-12-14T17:39:00.000Z')
  assert.equal(bellPreview(s, '2026-12-19').ok, false)
  assert.throws(() => withDayKind({ ...s, types: { standard: s.types.standard, wednesday: s.types.wednesday } }, mon, 'delay'), /No two-hour delay bell times/)
})

// ── Database: school-day controls, display editor and sound policy ─────────────────────────────────────────
async function world() {
  const db = await freshDb()
  // Explicit season covering the fixed test day (2026-12-14); the seeded season follows the real date.
  await db.query("update seasons set starts_on='2026-11-30', ends_on='2027-01-29' where status='active'")
  const [p1] = await db.query("select * from classrooms where campaign_grade='8th' and period='1'")
  const [p5] = await db.query("select * from classrooms where campaign_grade='6th'")
  const [p2] = await db.query("insert into classrooms(name,grade,period,campaign_grade,teacher_id) values('8th Grade · Period 2','8th','2','8th',$1) returning *", [p1.teacher_id])
  const teacher = { id: p1.teacher_id, role: 'teacher' } as SessionUser
  return { db, p1, p2, p5, teacher }
}
const fields = (over: Partial<QuickFields> = {}): QuickFields => ({ title: 'Fictional loops day', objectives: 'I can trace a loop.', successCriteria: 'I can predict output', opening: 'What does a loop repeat?', agenda: '1. Bell Work\n2. Lab', assessments: 'Lab due Friday', announcements: 'Club meets Tuesday', resources: 'Loop cheat sheet', standards: 'CS.7.1', ...over })

test('school day: one action updates every authorized class; opened sessions keep their deadlines; 6th grade is reported', async () => {
  const { db, p1, p2, p5, teacher } = await world()
  const day = '2026-12-14'
  const l = lessonInput.parse({ grade: '8th', course: 'CS', week: 5, lessonNumber: 3, instructionalDay: 3, title: 'Fictional', body: { bellWork: 'Fictional question?' } })
  const t = await saveLesson(db, teacher, l)
  const d = await db.tx(q => saveDisplay(q, teacher, p1.id, 'automatic', l, t.id, 0))
  const s = await db.tx(q => publishWithBell(q, teacher, p1.id, d.version, day))
  const stale = await classSchedule(db, p2 as never)
  const [before] = await db.query('select deadline, closes_at from bell_sessions where id=$1', [s.sessionId])
  const r = await db.tx(q => setSchoolDay(q, teacher, [p1.id, p2.id, p5.id], day, 'delay'))
  assert.deepEqual(r.map(x => [x.applied, x.existingSession]), [[true, true], [true, false], [false, false]])
  assert.match(r[2].note, /Typing\.com/)
  const [after] = await db.query('select deadline, closes_at from bell_sessions where id=$1', [s.sessionId])
  assert.deepEqual(after, before, 'an opened session keeps its historical deadline')
  const [cfg] = await db.query('select config from classroom_schedules where classroom_id=$1', [p2.id])
  assert.equal(cfg.config.overrides[day], 'delay')
  await assert.rejects(db.tx(q=>setSchoolDay(q,teacher,[p2.id],day,'none',[{id:p2.id,config:stale}])),/updated in another tab/)
  assert.equal((await db.query('select config from classroom_schedules where classroom_id=$1',[p2.id]))[0].config.overrides[day],'delay','a stale tab cannot replace a newer schedule')
  // A session opened afterwards uses the delay bell (P2 delay 11:15 → on time until 11:18 EST).
  await db.tx(q => saveQuickDisplay(q, teacher, [{ classroomId: p2.id, version: 0 }], fields()))
  const opened = await db.tx(q => openBell(q, teacher, p2.id, day))
  assert.equal(iso(new Date(opened.deadline)), '2026-12-14T16:18:00.000Z')
  const [aud] = await db.query("select count(*)::int as n from audit_log where action='bell.school-day'")
  assert.equal(aud.n, 2, 'each changed class is audited')
  // Another teacher cannot change these classes.
  const other = { id: '00000000-0000-4000-8000-000000000999', role: 'teacher' } as SessionUser
  await assert.rejects(db.tx(q => setSchoolDay(q, other, [p1.id], day, 'none')), /access/)
  await assert.rejects(db.tx(q => setSchoolDay(q, teacher, [p1.id], day, 'later' as never)), /school-day type/)
})

test('display editor: Save Display updates only the projector, keeps hidden fields, and never touches Bell Work or templates', async () => {
  const { db, p1, p2, p5, teacher } = await world()
  const day = '2026-12-14'
  const l = lessonInput.parse({ grade: '8th', course: 'CS', week: 5, lessonNumber: 7, instructionalDay: 7, title: 'Planned lesson', body: { bellWork: 'Original question?', curriculumKey: 'G8-W5-L7', standards: 'OLD' } })
  const t = await saveLesson(db, teacher, l)
  const d = await db.tx(q => saveDisplay(q, teacher, p1.id, 'automatic', l, t.id, 0))
  const s = await db.tx(q => publishWithBell(q, teacher, p1.id, d.version, day))
  const [snap] = await db.query('select snapshot from bell_sessions where id=$1', [s.sessionId])
  const [tpl] = await db.query('select body, title from lesson_templates where id=$1', [t.id])
  const [{ version: v1 }] = await db.query('select version from classroom_lessons where classroom_id=$1', [p1.id])
  const sessionsBefore = (await db.query('select count(*)::int as n from bell_sessions'))[0].n
  // Grade-wide: both 8th-grade periods in one save, each version-checked.
  const out = await db.tx(q => saveQuickDisplay(q, teacher, [{ classroomId: p1.id, version: v1 }, { classroomId: p2.id, version: 0 }], fields()))
  assert.deepEqual(out.map(o => o.name), ['8th Grade · Period 1', '8th Grade · Period 2'])
  for (const id of [p1.id, p2.id]) {
    const [row] = await db.query('select published, draft, mode from classroom_lessons where classroom_id=$1', [id])
    assert.equal(row.published.title, 'Fictional loops day'); assert.equal(row.published.resources, 'Loop cheat sheet'); assert.equal(row.published.standards, 'CS.7.1')
    assert.equal(row.published.bellWork, 'What does a loop repeat?'); assert.equal(row.mode, 'manual')
  }
  const [p1row] = await db.query('select draft from classroom_lessons where classroom_id=$1', [p1.id])
  assert.equal(p1row.draft.body.curriculumKey, 'G8-W5-L7', 'the pacing link survives a hand edit')
  assert.equal(p1row.draft.lessonNumber, 7)
  assert.deepEqual((await db.query('select snapshot from bell_sessions where id=$1', [s.sessionId]))[0].snapshot, snap.snapshot, 'opened Bell Work keeps its question')
  assert.deepEqual(await db.query('select body, title from lesson_templates where id=$1', [t.id]), [tpl], 'templates are unchanged')
  assert.equal((await db.query('select count(*)::int as n from bell_sessions'))[0].n, sessionsBefore, 'Save Display opens no Bell Work')
  // Stale version (another device saved first) is refused for the whole batch.
  await assert.rejects(db.tx(q => saveQuickDisplay(q, teacher, [{ classroomId: p2.id, version: 0 }], fields())), /changed on another device/)
  // 6th grade: the opening box is the Typing.com reminder; written Bell Work is refused.
  await db.tx(q => saveQuickDisplay(q, teacher, [{ classroomId: p5.id, version: 0 }], fields({ opening: 'Typing.com: home row, 3 minutes' })))
  const [six] = await db.query('select published, draft, version from classroom_lessons where classroom_id=$1', [p5.id])
  assert.equal(six.published.openingMode, 'typing'); assert.equal(six.published.typingReminder, 'Typing.com: home row, 3 minutes')
  await assert.rejects(db.tx(q => markWritten(q, teacher, p5.id, six.version)), /Typing\.com/)
  assert.equal(quickOf(six.draft)!.opening, 'Typing.com: home row, 3 minutes')
  await assert.rejects(db.tx(q => saveQuickDisplay(q, teacher, [{ classroomId: p1.id, version: 99 }], fields({ title: ' ' }))), /lesson title/)
})

test('display editor: the opening box maps to the field the projector shows, and back', () => {
  const other = lessonInput.parse({ grade: '7th', course: 'CS', week: 1, lessonNumber: 1, instructionalDay: 1, title: 'x', body: { openingMode: 'other', opening: 'Partner warm-up' } })
  assert.equal(quickOf(other)!.opening, 'Partner warm-up')
  const m = mergeQuick(other, '7th', fields({ opening: 'Stretch and plan' }))
  assert.equal(m.body.openingMode, 'other'); assert.equal(m.body.opening, 'Stretch and plan'); assert.equal(m.body.bellWork, '')
  const none = mergeQuick(null, '8th', fields({ opening: '' }))
  assert.equal(none.body.openingMode, 'none')
  const fresh = mergeQuick(null, '8th', fields())
  assert.equal(fresh.body.openingMode, 'written-required'); assert.equal(fresh.grade, '8th')
  const wrongGrade = mergeQuick(lessonInput.parse({ ...other, grade: '8th' }), '7th', fields())
  assert.equal(wrongGrade.grade, '7th', 'a draft from another grade is never reused')
  const ui = src('src/app/teacher/bell-display/display-editor.tsx')
  assert.ok(ui.includes('Save Display') && ui.includes('Save &amp; open today’s Bell Work') && ui.includes('Fill from'))
  assert.ok(!ui.includes('template') || ui.includes('Templates, lesson numbering and CFU links stay in the Lesson Library'))
})

test('sound: three modes over the existing quiet switch; teacher restrictions win; no polling', async () => {
  assert.deepEqual([...AUDIO_MODES], ['mute', 'projector', 'students'])
  assert.deepEqual(AUDIO_MODES.map(studentsQuiet), [true, true, false])
  assert.deepEqual(AUDIO_MODES.map(projectorQuiet), [true, false, false])
  const { db, p1, p2, p5, teacher } = await world()
  assert.equal(await classroomAudio(db, p1.id), 'students', 'no choice yet: earlier behavior')
  await db.tx(q => setClassroomAudio(q, teacher, [p1.id, p2.id, p5.id], 'projector'))
  for (const c of [p1, p2, p5]) {
    assert.equal(await classroomAudio(db, c.id), 'projector')
    assert.equal((await db.query('select quiet from classroom_presentation where classroom_id=$1', [c.id]))[0].quiet, true, 'student devices silent')
  }
  await db.tx(q => setClassroomAudio(q, teacher, [p1.id], 'mute'))
  assert.equal(await classroomAudio(db, p1.id), 'mute'); assert.equal(await classroomAudio(db, p2.id), 'projector')
  await db.tx(q => setClassroomAudio(q, teacher, [p2.id], 'students'))
  assert.equal((await db.query('select quiet from classroom_presentation where classroom_id=$1', [p2.id]))[0].quiet, false)
  // The older per-class quiet toggle still works and wins over a stale choice.
  await db.tx(q => setClassroomQuiet(q, teacher, p2.id, true))
  assert.equal(await classroomAudio(db, p2.id), 'mute')
  await assert.rejects(db.tx(q => setClassroomAudio(q, teacher, [p1.id], 'loud')), /sound setting/)
  const other = { id: '00000000-0000-4000-8000-000000000999', role: 'teacher' } as SessionUser
  await assert.rejects(db.tx(q => setClassroomAudio(q, other, [p1.id], 'students')), /access/)
  // Client wiring: the projector chime follows projectorQuiet; students get the quiet flag on their existing feed
  // poll, which cancels playing and queued narration without replay; the toolbar control reads only when opened.
  assert.ok(src('src/app/api/timer/route.ts').includes('projectorQuiet(audio)'))
  assert.ok(src('src/components/announcer.tsx').includes('hall.archiveQuiet'))
  const ctl = src('src/components/navigation/sound-control.tsx')
  assert.ok(ctl.includes('audioStatusAction') && !/setInterval|setTimeout/.test(ctl))
})
