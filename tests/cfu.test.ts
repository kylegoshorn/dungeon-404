import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { Db, Queryable } from '../src/lib/db.ts'
import { freshDb } from './helpers.ts'
import { seedCurriculum, BANK_SHA256 } from '../src/lib/cfu/curriculum.ts'
import {
  launchAdhoc, launchFromBank, control, controlSet, submit, studentView, projectorView, teacherView,
  updateQuestion, lessonQuestions, questionRevisions, addQuestion, saveTeacherNotes, setArchived, history,
} from '../src/lib/cfu/server.ts'
import { publicBoard, setSummary, understanding, validateConfig, shuffleChoices, teachingPoint, UNREVIEWED_PLACEMENT, type Snapshot } from '../src/lib/cfu/model.ts'

let db: Db
let teacherId: string
const cls: Record<string, string> = {}

before(async () => {
  db = await freshDb()
  const [t] = await db.query<{ id: string }>(`select id from app_users where username = 'demo.teacher'`)
  teacherId = t.id
  for (const c of await db.query<{ id: string; grade: string }>('select id, grade from classrooms')) cls[c.grade] = c.id
})
after(async () => { await db.close() })

const tx = <T,>(fn: (q: Queryable) => Promise<T>) => db.tx(fn)
const students = (grade: string, n = 3) => db.query<{ user_id: string; xp: number }>('select user_id, xp from students where classroom_id = $1 order by crawler_name limit $2', [cls[grade], n])
const xpOf = async (id: string) => (await db.query<{ xp: number }>('select xp from students where user_id = $1', [id]))[0].xp
const expireNow = (id: string) => db.query(`update live_questions set expires_at = clock_timestamp() - interval '1 second' where id = $1`, [id])
const board = async (id: string) => (await tx(q => teacherView(q, id)))

test('curriculum: all 460 supplied questions imported unchanged, plus the 4 Day 15 observation cards', async () => {
  const source = JSON.parse(readFileSync('db/curriculum/OASIS_CFU_Question_Bank_All_Grades.json', 'utf8'))
  assert.equal(BANK_SHA256, 'b16facd413c983545b7e3e156cff48a45b712a14115e8a8ed77fdafe30004fe1')
  const rows = await db.query<{ grade: number; lesson_number: number; pacing_day: string; world: string; world_group: string; lesson_title: string; learning_objective: string; question_order: number; kind: string; prompt: string; choices: string[]; correct_choice: number | null }>(
    `select l.grade, l.lesson_number, l.pacing_day, l.world, l.world_group, l.lesson_title, l.learning_objective, q.question_order, q.kind, q.prompt, q.choices, q.correct_choice
     from cfu_questions q join cfu_lessons l on l.id = q.lesson_id where q.source_key like 'pacing-v1:%'`)
  assert.equal(rows.length, 460)
  const key = (g: number, n: number, o: number) => `${g}:${n}:${o}`
  const saved = new Map(rows.map(r => [key(r.grade, r.lesson_number, r.question_order), r]))
  for (const l of source.lessons) {
    l.questions.forEach((sq: { type: string; prompt: string; options: string[]; correct_answer: string }, i: number) => {
      const r = saved.get(key(l.grade, l.lesson_number, i + 1))!
      assert.equal(r.prompt, sq.prompt)
      assert.deepEqual(r.choices, sq.options)
      assert.equal(r.choices[r.correct_choice!], sq.correct_answer)
      assert.equal(r.kind, sq.type === 'multiple_choice' ? 'multiple' : 'boolean')
      for (const f of ['pacing_day', 'world', 'world_group', 'lesson_title', 'learning_objective'] as const) assert.equal(r[f], l[f])
    })
    const refl = saved.get(key(l.grade, l.lesson_number, 4))!
    assert.equal(refl.kind, 'short'); assert.equal(refl.prompt, l.short_response); assert.equal(refl.correct_choice, null)
  }
  const perGrade = await db.query<{ grade: number; n: number }>('select grade, count(*)::int as n from cfu_lessons group by grade order by grade')
  assert.deepEqual(perGrade.map(r => r.n), [37, 38, 40])
  const obs = await db.query<{ source_key: string; variant: string; teacher_notes: Record<string, unknown> }>(`select source_key, variant, teacher_notes from cfu_questions where source_key like 'observation-%' order by source_key`)
  assert.equal(obs.length, 4)
  assert.ok(obs.every(o => typeof o.teacher_notes.use_after === 'string'))
  const day15 = await db.query<{ teacher_notes: Record<string, unknown> }>(`select teacher_notes from cfu_questions where source_key like 'pacing-v1:8:15:%'`)
  assert.ok(day15.every(r => typeof r.teacher_notes.use_after === 'string'), 'reviewed teaching points attached to Day 15 Q1–Q4')
})

test('curriculum: repeat import keeps teacher edits and archive state', async () => {
  const [q1] = await db.query<{ id: string; updated_at: string }>(`select id, updated_at from cfu_questions where source_key = 'pacing-v1:6:2:1'`)
  await tx(q => updateQuestion(q, teacherId, q1.id, q1.updated_at, { kind: 'multiple', prompt: 'Edited by teacher?', choices: ['A', 'B', 'C'], correct_choice: 1 }))
  const [q2] = await db.query<{ id: string }>(`select id from cfu_questions where source_key = 'pacing-v1:6:2:2'`)
  await tx(q => setArchived(q, teacherId, 'question', q2.id, true))
  assert.equal(await tx(q => seedCurriculum(q)), 0)
  const [after1] = await db.query<{ prompt: string; teacher_notes: Record<string, unknown> }>('select prompt, teacher_notes from cfu_questions where id = $1', [q1.id])
  assert.equal(after1.prompt, 'Edited by teacher?')
  assert.equal(after1.teacher_notes.needs_review, true, 'content edit flags the teaching point for review')
  const [after2] = await db.query<{ archived: boolean }>('select archived from cfu_questions where id = $1', [q2.id])
  assert.equal(after2.archived, true)
  const revs = await tx(q => questionRevisions(q, q1.id))
  assert.ok(revs.length >= 2 && revs[0].change_source === 'teacher_edit', 'append-only history')
  await tx(q => setArchived(q, teacherId, 'question', q2.id, false))
})

test('bank edits: stale saves are rejected instead of overwriting a newer edit', async () => {
  const [q1] = await db.query<{ id: string; updated_at: string }>(`select id, updated_at from cfu_questions where source_key = 'pacing-v1:7:3:1'`)
  const edit = { kind: 'boolean', prompt: 'Changed?', choices: ['True', 'False'], correct_choice: 0 }
  await assert.rejects(() => tx(q => updateQuestion(q, teacherId, q1.id, q1.updated_at, { ...edit, kind: 'short', choices: [], correct_choice: null })), /objective/)
  await tx(q => updateQuestion(q, teacherId, q1.id, q1.updated_at, edit))
  await assert.rejects(() => tx(q => updateQuestion(q, teacherId, q1.id, q1.updated_at, edit)), /newer version/)
})

test('ad-hoc Live Check: shuffled snapshot, canonical scoring, +2/+5 XP once across reopen and reset', async () => {
  const [a, b] = await students('7th', 2)
  const id = await tx(q => launchAdhoc(q, teacherId, cls['7th'], validateConfig({ mode: 'check', kind: 'multiple', question: 'Which is a loop?', choices: ['for', 'print', 'input', 'import'], correct: 0 })))
  const t = await board(id)
  assert.equal(t.question.canonical_answer, 'for')
  assert.equal(t.question.choices[t.question.correct_choice!], 'for')
  assert.deepEqual([...t.question.choices].sort(), ['for', 'import', 'input', 'print'])
  assert.equal(t.roster.length, 25)
  assert.equal(new Date(t.question.expires_at!).getTime() - new Date(t.question.created_at).getTime() > 25_000, true)
  const before = [await xpOf(a.user_id), await xpOf(b.user_id)]
  assert.deepEqual((await tx(q => submit(q, a.user_id, id, { round: 1, attempt: 1, answer: 'for' }))).earned, 7)
  assert.deepEqual((await tx(q => submit(q, b.user_id, id, { round: 1, attempt: 1, answer: 'print' }))).earned, 2)
  await assert.rejects(() => tx(q => submit(q, a.user_id, id, { round: 1, attempt: 1, answer: 'print' })), /already answered/)
  await assert.rejects(() => tx(q => submit(q, a.user_id, id, { round: 1, attempt: 1, answer: 'not an option' })), /available answer/)
  // Students never receive the key or results before close + reveal.
  const sv = await tx(q => studentView(q, a.user_id))
  assert.equal(sv.items[0].board.correctChoice, null)
  assert.equal(sv.items[0].own?.answer, 'for')
  await assert.rejects(() => tx(q => control(q, teacherId, id, 'reveal')), /End responses/)
  await tx(q => control(q, teacherId, id, 'close'))
  await tx(q => control(q, teacherId, id, 'reveal'))
  const after = await board(id)
  assert.equal(after.board.classPercent, 50)
  assert.equal(after.board.understanding, '🔴 RETEACH')
  // Reopen: each student may replace an answer once; no repeated XP.
  await tx(q => control(q, teacherId, id, 'reopen'))
  assert.equal((await tx(q => submit(q, b.user_id, id, { round: 1, attempt: 2, answer: 'for' }))).earned, 5, 'first correct answer still earns +5 once')
  await tx(q => control(q, teacherId, id, 'reset'))
  assert.equal((await tx(q => submit(q, a.user_id, id, { round: 2, attempt: 1, answer: 'for' }))).earned, 0)
  assert.deepEqual([await xpOf(a.user_id) - before[0], await xpOf(b.user_id) - before[1]], [7, 7])
  // History keeps the earlier round.
  const round1 = await tx(q => teacherView(q, id, 1))
  assert.equal(round1.roster.filter(r => r.response).length, 2)
})

test('timers: late objective answers are rejected by the server clock', async () => {
  const [a] = await students('7th', 1)
  const id = await tx(q => launchAdhoc(q, teacherId, cls['7th'], validateConfig({ mode: 'check', kind: 'boolean', question: 'Loops repeat code.', correct: 0 })))
  await expireNow(id)
  await assert.rejects(() => tx(q => submit(q, a.user_id, id, { round: 1, attempt: 1, answer: 'True' })), /closed/)
  assert.equal((await board(id)).question.status, 'closed', 'deadline persisted as closed')
  const conf = await tx(q => launchAdhoc(q, teacherId, cls['7th'], validateConfig({ mode: 'poll', kind: 'confidence', question: 'How confident are you?' })))
  const c = await board(conf)
  const secs = (new Date(c.question.expires_at!).getTime() - new Date(c.question.created_at).getTime()) / 1000
  assert.ok(secs > 8 && secs <= 11, 'confidence checks use 10 seconds')
})

test('reflections: +7 within 60 seconds, +2 late, private until approved; replacing removes the card', async () => {
  const [l] = await db.query<{ id: string }>(`select id from cfu_lessons where grade = 6 and lesson_number = 3`)
  const qs = await tx(q => lessonQuestions(q, l.id))
  const refl = qs.find(x => x.kind === 'short')!
  const id = await tx(q => launchFromBank(q, teacherId, cls['6th'], l.id, refl.id))
  const [a, b] = await students('6th', 2)
  assert.equal((await tx(q => submit(q, a.user_id, id, { round: 1, attempt: 1, text: 'I am unsure about My Name Here' }))).earned, 7)
  await expireNow(id)
  assert.equal((await tx(q => submit(q, b.user_id, id, { round: 1, attempt: 1, text: 'Loops' }))).earned, 2, 'late reflection still accepted for participation')
  const t = await board(id)
  assert.equal(t.question.status, 'open', 'reflection stays open until the teacher ends it')
  const resp = t.roster.find(r => r.studentId === a.user_id)!.response!
  await tx(q => control(q, teacherId, id, 'approve', resp.id, 'I am unsure about [name removed]'))
  let proj = await tx(q => projectorView(q, cls['6th']))
  assert.deepEqual(proj.boards[0].cards, [], 'cards hidden until reveal')
  await tx(q => control(q, teacherId, id, 'close'))
  await tx(q => control(q, teacherId, id, 'reveal'))
  proj = await tx(q => projectorView(q, cls['6th']))
  assert.deepEqual(proj.boards[0].cards, ['I am unsure about [name removed]'])
  assert.ok(!JSON.stringify(proj).includes('My Name Here'))
  for (const r of t.roster) assert.ok(!JSON.stringify(proj).includes(r.name), 'projector never contains student names')
  await tx(q => control(q, teacherId, id, 'reopen'))
  await tx(q => submit(q, a.user_id, id, { round: 1, attempt: 2, text: 'Different answer' }))
  await tx(q => control(q, teacherId, id, 'close'))
  await tx(q => control(q, teacherId, id, 'reveal'))
  assert.deepEqual((await tx(q => projectorView(q, cls['6th']))).boards[0].cards, [])
})

test('objective set: Q1–Q3 together for 90 s, combined accuracy, set controls, snapshot immune to bank edits', async () => {
  const [l] = await db.query<{ id: string }>(`select id from cfu_lessons where grade = 8 and lesson_number = 15`)
  const first = await tx(q => launchFromBank(q, teacherId, cls['8th'], l.id, null))
  const t = await board(first)
  assert.equal(t.set!.ids.length, 3)
  const secs = (new Date(t.question.expires_at!).getTime() - new Date(t.question.created_at).getTime()) / 1000
  assert.ok(secs > 85 && secs <= 91)
  assert.equal(t.question.teacher_notes_snapshot.use_after?.startsWith('AFTER the opening model'), true, 'private teaching point copied into the launch')
  const [a] = await students('8th', 1)
  const view = await tx(q => studentView(q, a.user_id))
  assert.equal(view.items.length, 3)
  assert.ok(!JSON.stringify(view).includes('use_after'), 'teaching notes never reach students')
  // Answer Q1 correctly, Q2 incorrectly, Q3 correctly by answer content.
  const sets = await Promise.all(t.set!.ids.map(id => board(id)))
  for (const [i, s] of sets.entries()) {
    const right = s.question.choices[s.question.correct_choice!]
    const wrong = s.question.choices.find(c => c !== right)!
    await tx(q => submit(q, a.user_id, s.question.id, { round: 1, attempt: 1, answer: i === 1 ? wrong : right }))
  }
  // Bank edit after launch does not change the live snapshot.
  const [q1] = await db.query<{ id: string; updated_at: string }>(`select id, updated_at from cfu_questions where source_key = 'pacing-v1:8:15:1'`)
  await tx(q => updateQuestion(q, teacherId, q1.id, q1.updated_at, { kind: 'multiple', prompt: 'Edited after launch', choices: ['x', 'y'], correct_choice: 0 }))
  assert.equal((await board(t.set!.ids[0])).question.question, 'What does an if statement allow a program to do?')
  await tx(q => controlSet(q, teacherId, first, 'close'))
  let proj = await tx(q => projectorView(q, cls['8th']))
  assert.equal(proj.summary!.percent, null, 'combined result hidden until revealed')
  await tx(q => controlSet(q, teacherId, first, 'reveal'))
  proj = await tx(q => projectorView(q, cls['8th']))
  assert.equal(proj.summary!.submitted, 3)
  assert.equal(proj.summary!.correct, 2)
  assert.equal(proj.summary!.percent, 66.7)
  assert.equal(proj.summary!.understanding, '🟡 QUICK REVIEW')
  // Launching anything else archives the whole set.
  await tx(q => launchAdhoc(q, teacherId, cls['8th'], validateConfig({ mode: 'poll', kind: 'short', question: 'Exit ticket' })))
  const [n] = await db.query<{ n: number }>(`select count(*)::int as n from live_questions where classroom_id = $1 and status <> 'archived'`, [cls['8th']])
  assert.equal(n.n, 1)
  assert.ok((await tx(q => history(q, cls['8th']))).length >= 4)
})

test('access: other classes, wrong grade and archived content are refused', async () => {
  const [l6] = await db.query<{ id: string }>(`select id from cfu_lessons where grade = 6 and lesson_number = 5`)
  await assert.rejects(() => tx(q => launchFromBank(q, teacherId, cls['8th'], l6.id, null)), /grade/)
  const id = await tx(q => launchAdhoc(q, teacherId, cls['6th'], validateConfig({ mode: 'check', kind: 'boolean', question: 'Q?', correct: 1 })))
  const [other] = await students('7th', 1)
  await assert.rejects(() => tx(q => submit(q, other.user_id, id, { round: 1, attempt: 1, answer: 'True' })), /Not enrolled/)
  assert.equal((await tx(q => studentView(q, other.user_id))).items.some(i => i.board.id === id), false)
  const qs = await tx(q => lessonQuestions(q, l6.id))
  await tx(q => setArchived(q, teacherId, 'question', qs[0].id, true))
  await assert.rejects(() => tx(q => launchFromBank(q, teacherId, cls['6th'], l6.id, null)), /unavailable/)
  await assert.rejects(() => tx(q => launchFromBank(q, teacherId, cls['6th'], l6.id, qs[0].id)), /unavailable/)
})

test('bank tools: add recheck / alternate / extra question, teaching-point review acknowledgement', async () => {
  const [base] = await db.query<{ id: string }>(`select id from cfu_questions where source_key = 'pacing-v1:7:10:2'`)
  const recheck = await tx(q => addQuestion(q, teacherId, base.id, 'recheck'))
  const extra = await tx(q => addQuestion(q, teacherId, base.id, 'primary'))
  const rows = await db.query<{ id: string; variant: string; base_question_id: string | null; question_order: number }>('select id, variant, base_question_id, question_order from cfu_questions where id in ($1,$2)', [recheck, extra])
  assert.deepEqual(rows.find(r => r.id === recheck)!.base_question_id, base.id)
  assert.ok(rows.find(r => r.id === extra)!.question_order >= 5)
  await tx(q => saveTeacherNotes(q, teacherId, recheck, { use_after: 'After reteaching', needs_review: true }, true))
  const [n] = await db.query<{ teacher_notes: Record<string, unknown> }>('select teacher_notes from cfu_questions where id = $1', [recheck])
  assert.deepEqual(n.teacher_notes, { use_after: 'After reteaching' })
})

test('model: understanding thresholds, zero responses, allowlisted public board, shuffle remap', () => {
  assert.equal(understanding(80, 80, 60), '🟢 READY TO MOVE ON')
  assert.equal(understanding(79.99, 80, 60), '🟡 QUICK REVIEW')
  assert.equal(understanding(59.9, 80, 60), '🔴 RETEACH')
  assert.equal(understanding(null, 80, 60), null)
  const s: Snapshot = { question: { id: 'q', classroom_id: 'c', season_id: 's', teacher_id: 't', mode: 'check', kind: 'multiple', question: 'Q', choices: ['a', 'b'], correct_choice: 1, canonical_answer: 'b', show_live: false, revealed: true, status: 'closed', round: 1, attempt: 1, participation_xp: 2, auto_correct_xp: true, reflection_bonus_xp: 0, ready_threshold: 80, review_threshold: 60, response_seconds: 30, expires_at: null, cfu_lesson_id: null, cfu_question_id: null, lesson_snapshot: null, teacher_notes_snapshot: { purpose: 'secret' }, curriculum_order: null, objective_set_id: null, created_at: '' }, roster: [{ student_id: 'u1', student_name: 'Real Name' }], responses: [], cards: [] }
  const b = publicBoard(s)
  assert.equal(b.classPercent, null); assert.equal(b.understanding, null)
  assert.ok(!JSON.stringify(b).includes('Real Name') && !JSON.stringify(b).includes('secret') && !JSON.stringify(b).includes('u1'))
  assert.equal(setSummary([s]).percent, null)
  const sh = shuffleChoices(['w', 'x', 'y', 'z'], 2, n => n - 1)
  assert.equal(sh.choices[sh.correct!], 'y')
  assert.equal(teachingPoint({}, 'multiple'), UNREVIEWED_PLACEMENT)
  assert.throws(() => validateConfig({ mode: 'check', kind: 'multiple', question: 'Q', choices: ['a', 'a'] }), /distinct/)
  assert.throws(() => validateConfig({ mode: 'check', kind: 'boolean', question: 'Q' }), /correct answer/)
})

test('hosted activation: ensureCurriculum imports once into an empty bank, concurrently and repeat-safely', async () => {
  const { openDb, migrate } = await import('../src/lib/db.ts')
  const { emptyDb } = await import('./helpers.ts')
  const { ensureCurriculum } = await import('../src/lib/cfu/curriculum.ts')
  const fresh = await emptyDb()
  try {
    await migrate(fresh) // schema only, as on the hosted database after migration 002
    const peers = fresh.url ? [fresh, await openDb({ url: fresh.url }), await openDb({ url: fresh.url })] : [fresh, fresh, fresh]
    const results = await Promise.all(peers.map(d => ensureCurriculum(d)))
    assert.equal(results.filter(Boolean).length, 1, 'exactly one visit performs the import')
    const [c] = await fresh.query<{ l: number; q: number; r: number }>('select (select count(*)::int from cfu_lessons) l, (select count(*)::int from cfu_questions) q, (select count(*)::int from cfu_question_revisions) r')
    assert.deepEqual(c, { l: 115, q: 464, r: 468 })
    assert.equal(await ensureCurriculum(fresh), false, 'a later visit is a cheap no-op')
    for (const d of peers.slice(1)) if (d !== fresh) await d.close()
  } finally { await fresh.close() }
})
