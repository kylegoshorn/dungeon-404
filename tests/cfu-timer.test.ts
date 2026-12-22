// Phase H · CFU countdown: presets (default 30), server-authoritative deadline, results hidden until expiry or teacher
// reveal, automatic reveal on expiry, early reveal, clear expired state, no duplicate session or response. Fictional data.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Db, Queryable } from '../src/lib/db.ts'
import { freshDb } from './helpers.ts'
import { launchAdhoc, launchFromBank, control, submit, projectorView, studentView } from '../src/lib/cfu/server.ts'
import { timerSeconds, CFU_TIMER_PRESETS, DEFAULT_CFU_SECONDS, validateConfig } from '../src/lib/cfu/model.ts'

let db: Db, teacherId: string, classId: string
before(async () => {
  db = await freshDb()
  teacherId = (await db.query<{ id: string }>(`select id from app_users where username = 'demo.teacher'`))[0].id
  classId = (await db.query<{ id: string }>(`select id from classrooms where grade = '8th' limit 1`))[0].id
})
after(async () => { await db.close() })
const tx = <T,>(fn: (q: Queryable) => Promise<T>) => db.tx(fn)
const row = async (id: string) => (await db.query('select status, revealed, response_seconds, extract(epoch from expires_at - created_at)::int as secs from live_questions where id = $1', [id]))[0]
const expireNow = (id: string) => db.query(`update live_questions set expires_at = clock_timestamp() - interval '1 second' where id = $1`, [id])
const cfg = (question: string) => validateConfig({ mode: 'check', kind: 'multiple', question, choices: ['Alpha', 'Beta', 'Gamma'], correct: 1, showLive: false, ready: 80, review: 60 })
const students = async (n = 2) => (await db.query<{ user_id: string }>('select user_id from students where classroom_id = $1 order by crawler_name limit $2', [classId, n])).map(r => r.user_id)

test('presets: 15/30/45/60 accepted, default 30, anything else refused', () => {
  assert.deepEqual([...CFU_TIMER_PRESETS], [15, 30, 45, 60]); assert.equal(DEFAULT_CFU_SECONDS, 30)
  for (const v of [15, 30, 45, 60, '45']) assert.equal(timerSeconds(v), Number(v))
  assert.equal(timerSeconds(undefined), undefined)
  for (const v of [0, 10, 31, 90, 'x']) assert.throws(() => timerSeconds(v))
})

test('the deadline is the database clock: quick check 15 s, saved question 45 s, default 30 s', async () => {
  const a = await tx(q => launchAdhoc(q, teacherId, classId, cfg('Fictional timer question A'), 15))
  assert.equal((await row(a)).response_seconds, 15); assert.equal((await row(a)).secs, 15)
  const d = await tx(q => launchAdhoc(q, teacherId, classId, cfg('Fictional timer question B')))
  assert.equal((await row(d)).secs, 30)
  const [lesson] = await db.query<{ id: string }>(`select l.id from cfu_lessons l join cfu_questions q on q.lesson_id = l.id where l.grade = 8 and not l.archived and q.kind = 'multiple' and not q.archived limit 1`)
  const [question] = await db.query<{ id: string }>(`select id from cfu_questions where lesson_id = $1 and kind = 'multiple' and not archived limit 1`, [lesson.id])
  const s = await tx(q => launchFromBank(q, teacherId, classId, lesson.id, question.id, { seconds: 45 }))
  assert.equal((await row(s)).secs, 45)
})

test('results stay hidden while open; expiry closes and reveals automatically; late answers refused', async () => {
  const id = await tx(q => launchAdhoc(q, teacherId, classId, cfg('Fictional hidden-results question'), 30))
  const [s1, s2] = await students()
  const view = await tx(q => studentView(q, s1))
  const own = view.items.find(v => v.board.id === id) as unknown as { board: { round: number; attempt: number; revealed: boolean; status: string } }
  assert.equal(own.board.revealed, false)
  await tx(q => submit(q, s1, id, { round: own.board.round, attempt: own.board.attempt, answer: 'Beta' }))
  // Duplicate response processing is refused (double tap / retry).
  await assert.rejects(() => tx(q => submit(q, s1, id, { round: own.board.round, attempt: own.board.attempt, answer: 'Gamma' })))
  const open = await tx(q => projectorView(q, classId))
  assert.ok(!JSON.stringify(open).includes('"revealed":true'), 'projector does not show results before expiry')
  await expireNow(id)
  await assert.rejects(() => tx(q => submit(q, s2, id, { round: own.board.round, attempt: own.board.attempt, answer: 'Alpha' })), /responses are closed/)
  await tx(q => projectorView(q, classId)) // any read persists the expiry
  const r = await row(id)
  assert.equal(r.status, 'closed'); assert.equal(r.revealed, true, 'scored quick checks reveal automatically on expiry')
  assert.equal((await db.query('select count(*)::int n from live_responses where question_id = $1', [id]))[0].n, 1)
})

test('early reveal ends responses and reveals in one step', async () => {
  const id = await tx(q => launchAdhoc(q, teacherId, classId, cfg('Fictional early reveal question'), 60))
  await assert.rejects(() => tx(q => control(q, teacherId, id, 'reveal')), /End responses before revealing/)
  await tx(q => control(q, teacherId, id, 'reveal_now'))
  const r = await row(id); assert.equal(r.status, 'closed'); assert.equal(r.revealed, true)
  const [s1] = await students(1)
  await assert.rejects(() => tx(q => submit(q, s1, id, { round: 1, attempt: 1, answer: 'Beta' })), /responses are closed/)
})

test('a repeated launch within seconds returns the running session instead of a duplicate', async () => {
  const a = await tx(q => launchAdhoc(q, teacherId, classId, cfg('Fictional double tap question'), 30))
  const b = await tx(q => launchAdhoc(q, teacherId, classId, cfg('Fictional double tap question'), 30))
  assert.equal(b, a)
  assert.equal((await row(a)).status, 'open', 'the first launch is not archived')
  const c = await tx(q => launchAdhoc(q, teacherId, classId, cfg('Fictional different question'), 30))
  assert.notEqual(c, a)
  assert.equal((await row(a)).status, 'archived', 'a different launch still replaces the current one')
  assert.equal((await db.query(`select count(*)::int n from live_questions where classroom_id = $1 and question = 'Fictional double tap question'`, [classId]))[0].n, 1)
})
