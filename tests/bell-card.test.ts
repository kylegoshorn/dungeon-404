import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { bellCard, bellButton } from '../src/lib/bell-work/card.ts'
import { buildSegment, enqueue } from '../src/lib/hall/script.ts'
import { transmissionLook } from '../src/lib/hall/look.ts'
import { bellWeek, openWindow, submit } from './helpers-bell.ts'

test('card: every status has its own words and tone', () => {
  const c = (o: object) => bellCard({ disposition: 'required', clock: 'open', ...o } as never)
  assert.equal(c({}).tone, 'open'); assert.match(c({}).label, /Not submitted/)
  assert.equal(c({ clock: 'late' }).tone, 'open'); assert.match(c({ clock: 'late' }).label, /still accepted/)
  assert.equal(c({ clock: 'waiting' }).tone, 'waiting')
  assert.deepEqual([c({ clock: 'closed' }).tone, /Missing/.test(c({ clock: 'closed' }).label)], ['missing', true])
  // Punctuality comes from the first submission, whatever the clock says now.
  for (const clock of ['open', 'late', 'closed']) { assert.equal(c({ clock, submittedAt: 'x', status: 'on time' }).tone, 'on-time'); assert.equal(c({ clock, submittedAt: 'x', status: 'late' }).tone, 'late') }
  assert.equal(c({ disposition: 'excused' }).tone, 'excused'); assert.match(c({ disposition: 'excused' }).detail, /Nothing to submit/)
  assert.equal(c({ disposition: 'not required', optional: true, clock: 'closed' }).tone, 'neutral')
})
test('button: yellow only when there is something new to send, blue when saved, never a second send', () => {
  const b = (o: object) => bellButton({ text: 'a', saved: '', submitted: false, busy: false, failed: false, ...o })
  assert.deepEqual(b({ text: '  ' }), { state: 'empty', label: 'Submit Bell Work', disabled: true })
  assert.deepEqual(b({}), { state: 'ready', label: 'Submit Bell Work', disabled: false })
  assert.equal(b({ busy: true }).disabled, true); assert.equal(b({ failed: true }).state, 'retry')
  assert.deepEqual(b({ submitted: true, saved: 'a' }), { state: 'done', label: 'Submitted', disabled: true })
  assert.deepEqual(b({ submitted: true, saved: 'a', text: 'b' }).state, 'ready')
  assert.doesNotMatch(readFileSync(new URL('../src/components/bell-work.tsx', import.meta.url), 'utf8'), /Save revision/)
})
test('reduced motion stops the pulsing border', () => {
  const css = readFileSync(new URL('../src/components/bell-work.css', import.meta.url), 'utf8')
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.student-bell\.bw-open::after \{ animation: none/)
  assert.match(css, /data-motion='reduce'\] \.student-bell\.bw-open::after \{ animation: none/)
})
test('announcements: one for on time with +5, one for late without XP, none for revisions', async () => {
  const w = await bellWeek(); const { db, sessions, students } = w
  try {
    const s = sessions[0], [a, b] = students
    const said = (id: string) => db.query<{ id: string; kind: string; headline: string; body: string }>("select id::text,kind,headline,body from announcements where student_id=$1 and (kind like 'bell-%' or kind='xp') order by id", [id])
    await openWindow(db, s)
    await submit(db, s, a, 'One'); await submit(db, s, a, 'Two', 1)
    const on = await said(a); assert.equal(on.length, 1); assert.equal(on[0].kind, 'bell-on-time'); assert.match(on[0].body, /\+5 XP/)
    await db.query("update bell_roster set deadline=now()-interval '1 minute' where session_id=$1", [s])
    await submit(db, s, b, 'Late one'); await submit(db, s, b, 'Late two', 1)
    const late = await said(b); assert.equal(late.length, 1); assert.equal(late[0].kind, 'bell-late'); assert.doesNotMatch(late[0].headline + late[0].body, /\+\d+ XP/)
    // H.A.L.L. plays the confirmation first, and never again once played.
    const seg = buildSegment(on[0]), other = buildSegment({ id: '9', kind: 'level', headline: 'LEVEL UP' })
    assert.equal(enqueue([other], [seg], new Set())[0].kind, 'bell-on-time'); assert.equal(enqueue([], [seg], new Set([seg.key])).length, 0)
    assert.equal(transmissionLook(buildSegment(late[0])).style, 'bell-late')
  } finally { await db.close() }
})
