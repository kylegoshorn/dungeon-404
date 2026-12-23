import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Db } from '../src/lib/db.ts'
import { freshDb } from './helpers.ts'
import { seedCurriculum } from '../src/lib/cfu/curriculum.ts'
import { prepareQuestion, waitingQuestion, launchFromBank, submit, control, studentView, projectorView } from '../src/lib/cfu/server.ts'
import { overlayView, boardKey, type OverlayItem } from '../src/lib/cfu/overlay.ts'

let db: Db, teacher: string, lesson: string, q1: { id: string; prompt: string; choices: string[] }
const cls: Record<string, string> = {}
before(async () => {
  db = await freshDb()
  ;[{ id: teacher }] = await db.query<{ id: string }>(`select id from app_users where username='demo.teacher'`)
  for (const c of await db.query<{ id: string; grade: string }>('select id, grade from classrooms')) cls[c.grade] = c.id
  await db.tx(q => seedCurriculum(q))
  ;[{ id: lesson }] = await db.query<{ id: string }>(`select id from cfu_lessons where grade=8 and not archived order by display_order limit 1`)
  ;[q1] = await db.query<typeof q1>(`select id, prompt, choices from cfu_questions where lesson_id=$1 and question_order=1 and variant='primary'`, [lesson])
})
after(async () => { await db.close() })
const students = (g: string) => db.query<{ user_id: string }>('select user_id from students where classroom_id=$1 order by user_id', [cls[g]])

test('a chosen question waits on every device in that class only, without choices or the key', async () => {
  const [a, b] = await students('8th'), [other] = await students('7th')
  await db.tx(q => prepareQuestion(q, teacher, cls['8th'], q1.id))
  for (const s of [a, b]) {
    const v = await db.tx(q => studentView(q, s.user_id))
    assert.equal(v.waiting?.question, q1.prompt)
    assert.deepEqual(Object.keys(v.waiting!).sort(), ['id', 'kind', 'lesson', 'question'])
    for (const c of q1.choices.filter(c => !q1.prompt.includes(c))) assert.ok(!JSON.stringify(v.waiting).includes(JSON.stringify(c)), 'no choice before launch')
  }
  assert.equal((await db.tx(q => studentView(q, other.user_id))).waiting, null)
})
test('the teacher can cancel; launching replaces the waiting screen; it lets go by itself after ten minutes', async () => {
  const [a] = await students('8th')
  await db.tx(q => prepareQuestion(q, teacher, cls['8th'], null))
  assert.equal(await waitingQuestion(db, cls['8th']), null)
  await db.tx(q => prepareQuestion(q, teacher, cls['8th'], q1.id))
  const id = await db.tx(q => launchFromBank(q, teacher, cls['8th'], lesson, q1.id))
  let v = await db.tx(q => studentView(q, a.user_id))
  assert.equal(v.waiting, null); assert.equal(v.items.length, 1)
  await db.tx(q => control(q, teacher, id, 'archive'))
  v = await db.tx(q => studentView(q, a.user_id))
  assert.equal(v.waiting, null); assert.equal(v.items.length, 0, 'cancelled: nothing holds the screen')
  await db.tx(q => prepareQuestion(q, teacher, cls['8th'], q1.id))
  await db.query(`update audit_log set created_at = created_at - interval '11 minutes' where action='cfu.prepare'`)
  assert.equal(await waitingQuestion(db, cls['8th']), null)
})
test('a question from another grade cannot be shown to a class', async () => {
  await assert.rejects(db.tx(q => prepareQuestion(q, teacher, cls['7th'], q1.id)), /unavailable/)
})
test('the public board carries counts and nonresponses, never a name, id or individual answer', async () => {
  const roster = await students('8th')
  const id = await db.tx(q => launchFromBank(q, teacher, cls['8th'], lesson, q1.id))
  const open = await db.tx(q => projectorView(q, cls['8th']))
  assert.equal(open.boards[0].counts, null); assert.equal(open.boards[0].correctChoice, null)
  await db.tx(q => submit(q, roster[0].user_id, id, { round: 1, attempt: 1, answer: open.boards[0].choices[0] }))
  await assert.rejects(db.tx(q => submit(q, roster[0].user_id, id, { round: 1, attempt: 1, answer: open.boards[0].choices[1] })), /already answered/)
  await db.query(`update live_questions set expires_at = clock_timestamp() - interval '1 second' where id=$1`, [id])
  const { boards: [b] } = await db.tx(q => projectorView(q, cls['8th']))
  assert.equal(b.revealed, true); assert.equal(b.counts!.reduce((x, y) => x + y, 0), 1)
  assert.equal(b.expected - b.responded, roster.length - 1)
  const text = JSON.stringify(b)
  for (const s of await db.query<{ user_id: string; real_name: string; crawler_name: string }>('select user_id, real_name, crawler_name from students where classroom_id=$1', [cls['8th']]))
    for (const secret of [s.user_id, s.real_name, s.crawler_name]) assert.ok(!text.includes(secret))
})

const item = (status: string, own: number | null = null, attempt = 1, id = 'q'): OverlayItem => ({ board: { id, status, round: 1, attempt }, own: own === null ? null : { attempt: own } })
const base = { waitingId: null, minimized: null, facing: null }
test('overlay: covers the page only while something is open and unanswered', () => {
  assert.equal(overlayView({ ...base, items: [] }).kind, 'hidden')
  assert.equal(overlayView({ ...base, items: [item('closed')] }).kind, 'hidden', 'signing in after the end shows nothing')
  assert.equal(overlayView({ ...base, items: [item('open')] }).kind, 'answer')
  assert.equal(overlayView({ ...base, items: [item('open', 1)] }).kind, 'hidden', 'already answered, for example after a refresh')
  assert.equal(overlayView({ ...base, items: [item('open', 1, 2)] }).kind, 'answer', 'reopened by the teacher')
})
test('overlay: every ending has a way back', () => {
  const facing = boardKey(item('open').board)
  assert.deepEqual(overlayView({ ...base, facing, items: [item('open', 1)] }), { kind: 'done', reason: 'answered' })
  assert.deepEqual(overlayView({ ...base, facing, items: [item('closed')] }), { kind: 'done', reason: 'expired' })
  assert.deepEqual(overlayView({ ...base, facing, items: [] }), { kind: 'done', reason: 'cancelled' })
  assert.equal(overlayView({ ...base, facing, items: [item('open')], lostAndExpired: true }).kind, 'offline')
})
test('overlay: a set moves to the next unanswered question; waiting can be set aside, an open question cannot', () => {
  const set = [item('open', 1, 1, 'a'), item('open', null, 1, 'b'), item('open', null, 1, 'c')]
  assert.deepEqual(overlayView({ ...base, items: set }), { kind: 'answer', index: 1 })
  assert.deepEqual(overlayView({ ...base, items: set, pick: 2 }), { kind: 'answer', index: 2 })
  assert.deepEqual(overlayView({ ...base, items: set, pick: 0 }), { kind: 'answer', index: 1 })
  assert.equal(overlayView({ ...base, items: [], waitingId: '7' }).kind, 'waiting')
  assert.equal(overlayView({ ...base, items: [], waitingId: '7', minimized: '7' }).kind, 'hidden')
  assert.equal(overlayView({ ...base, items: [item('open')], waitingId: '7', minimized: '7' }).kind, 'answer')
})
