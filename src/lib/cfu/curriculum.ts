// Imports the OASIS Check for Understanding curriculum exactly as supplied.
// Source files in db/curriculum/ are byte-for-byte copies from kylegoshorn/theoasis/curriculum.
// Mirrors OASIS migrations 20261028143829 (bank import), 20261031130303 (Grade 8 Day 15 observation
// cards) and 20261101031236 (reviewed "When to use" notes). Re-running never overwrites teacher edits,
// never revives archived content and never rewrites launched snapshots.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { Db, Queryable } from '../db.ts'
import { j, LOCKS } from '../db.ts'

export const BANK_FILE = 'OASIS_CFU_Question_Bank_All_Grades.json'
export const BANK_SHA256 = 'b16facd413c983545b7e3e156cff48a45b712a14115e8a8ed77fdafe30004fe1'
export const EXPECTED = { lessons: { 6: 37, 7: 38, 8: 40 }, questions: 460, objective: 345, reflections: 115 } as const

type SourceQuestion = { type: 'multiple_choice' | 'true_false'; prompt: string; options: string[]; correct_answer: string }
type SourceLesson = {
  grade: number; lesson_number: number; pacing_day: string; world: string; world_group: string
  lesson_title: string; learning_objective: string; questions: SourceQuestion[]; short_response: string
}
type ObservationQuestion = {
  source_key: string; question_order: number; variant: 'primary' | 'recheck'; base_source_key?: string
  kind: 'multiple' | 'boolean'; prompt: string; choices: string[]; correct_answer: string; teacher_notes: Record<string, unknown>
}

export function curriculumDir() {
  return path.join(process.cwd(), 'db', 'curriculum')
}

export function readBank(dir = curriculumDir()) {
  const raw = readFileSync(path.join(dir, BANK_FILE))
  const sha = createHash('sha256').update(raw).digest('hex')
  if (sha !== BANK_SHA256) throw new Error(`CFU question bank checksum mismatch (${sha}). The source file must stay unchanged.`)
  return JSON.parse(raw.toString('utf8')) as { lessons: SourceLesson[] }
}

const readJson = <T,>(dir: string, file: string) => JSON.parse(readFileSync(path.join(dir, file), 'utf8')) as T

/** Index of the option whose text equals the supplied correct answer (text match, never position). */
export function answerIndex(options: string[], correct: string) {
  const i = options.indexOf(correct)
  if (i < 0 || options.indexOf(correct, i + 1) >= 0) throw new Error(`Answer key does not match exactly one option: ${correct}`)
  return i
}

async function recordRevision(q: Queryable, questionId: string, source: string, actorId: string | null = null) {
  await q.query(`insert into cfu_question_revisions(question_id, revision, question_snapshot, change_source, actor_id)
    select q.id, coalesce((select max(revision) from cfu_question_revisions r where r.question_id = q.id), 0) + 1, to_jsonb(q), $2, $3
    from cfu_questions q where q.id = $1`, [questionId, source, actorId])
}
export { recordRevision }

async function insertQuestion(q: Queryable, v: { lessonId: string; order: number; kind: string; prompt: string; choices: string[]; correct: number | null; variant?: string; baseId?: string | null; sourceKey: string; notes?: Record<string, unknown> }, source: string) {
  const [row] = await q.query<{ id: string }>(`insert into cfu_questions(lesson_id, question_order, kind, prompt, choices, correct_choice, variant, base_question_id, source_key, teacher_notes)
    values ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10::jsonb) on conflict (source_key) do nothing returning id`,
    [v.lessonId, v.order, v.kind, v.prompt, j(v.choices), v.correct, v.variant ?? 'primary', v.baseId ?? null, v.sourceKey, j(v.notes ?? {})])
  if (row) await recordRevision(q, row.id, source)
  return row?.id ?? null
}

/** Import (or top up) the curriculum. Returns how many questions were newly inserted. */
export async function seedCurriculum(q: Queryable, dir = curriculumDir()) {
  const bank = readBank(dir)
  let inserted = 0
  for (const l of bank.lessons) {
    await q.query(`insert into cfu_lessons(grade, world, world_group, lesson_number, pacing_day, lesson_title, learning_objective, display_order)
      values ($1,$2,$3,$4,$5,$6,$7,$4) on conflict (grade, lesson_number) do nothing`,
      [l.grade, l.world, l.world_group, l.lesson_number, l.pacing_day, l.lesson_title, l.learning_objective])
    const [saved] = await q.query<{ id: string }>('select id from cfu_lessons where grade = $1 and lesson_number = $2', [l.grade, l.lesson_number])
    for (const [i, item] of l.questions.entries()) {
      const kind = item.type === 'multiple_choice' ? 'multiple' : 'boolean'
      if (await insertQuestion(q, { lessonId: saved.id, order: i + 1, kind, prompt: item.prompt, choices: item.options, correct: answerIndex(item.options, item.correct_answer), sourceKey: `pacing-v1:${l.grade}:${l.lesson_number}:${i + 1}` }, 'import:pacing-v1')) inserted++
    }
    if (await insertQuestion(q, { lessonId: saved.id, order: 4, kind: 'short', prompt: l.short_response, choices: [], correct: null, sourceKey: `pacing-v1:${l.grade}:${l.lesson_number}:4` }, 'import:pacing-v1')) inserted++
  }
  const [c] = await q.query<{ total: number; objective: number; reflections: number }>(`select count(*)::int as total,
      count(*) filter (where question_order between 1 and 3)::int as objective, count(*) filter (where question_order = 4)::int as reflections
    from cfu_questions where source_key like 'pacing-v1:%'`)
  if (c.total !== EXPECTED.questions || c.objective !== EXPECTED.objective || c.reflections !== EXPECTED.reflections) throw new Error('CFU import count validation failed')
  for (const [grade, total] of Object.entries(EXPECTED.lessons)) {
    const [r] = await q.query<{ n: number }>('select count(*)::int as n from cfu_lessons where grade = $1', [Number(grade)])
    if (r.n < total) throw new Error('CFU lesson count validation failed')
  }

  // Grade 8, Day 15 observation cards: separate teacher-selectable questions; Q1–Q4 stay intact.
  const obs = readJson<{ revision: string; grade: number; world_group: string; lesson_number: number; expected_lesson_title: string; questions: ObservationQuestion[] }>(dir, 'observation-grade8-day15.json')
  const [target] = await q.query<{ id: string; world_group: string; lesson_title: string }>('select id, world_group, lesson_title from cfu_lessons where grade = $1 and lesson_number = $2', [obs.grade, obs.lesson_number])
  if (!target || target.world_group !== obs.world_group || target.lesson_title !== obs.expected_lesson_title) throw new Error('Observation target lesson changed; review Grade 8 pacing Day 15')
  for (const item of obs.questions) {
    const [exists] = await q.query('select 1 from cfu_questions where source_key = $1', [item.source_key])
    if (exists) continue
    let order: number, baseId: string | null = null
    if (item.variant === 'primary') {
      const [m] = await q.query<{ n: number }>(`select greatest(5, coalesce(max(question_order), 4) + 1)::int as n from cfu_questions where lesson_id = $1 and variant = 'primary'`, [target.id])
      order = m.n
    } else {
      const [base] = await q.query<{ id: string; question_order: number }>(`select id, question_order from cfu_questions where lesson_id = $1 and source_key = $2 and variant = 'primary'`, [target.id, item.base_source_key])
      if (!base) throw new Error('Observation hinge required before its recheck')
      baseId = base.id; order = base.question_order
    }
    if (await insertQuestion(q, { lessonId: target.id, order, kind: item.kind, prompt: item.prompt, choices: item.choices, correct: answerIndex(item.choices, item.correct_answer), variant: item.variant, baseId, sourceKey: item.source_key, notes: item.teacher_notes }, `import:${obs.revision}`)) inserted++
  }

  // Reviewed "When to use" teaching points: attach only to unchanged content with no custom notes.
  const notes = readJson<{ revision: string; notes: Record<string, Record<string, unknown>> }>(dir, 'grade8-day15-teaching-notes.json')
  const bySource = new Map<string, { prompt: string; choices: string[]; correct: number | null }>(bank.lessons.filter(l => l.grade === 8 && l.lesson_number === 15).flatMap(l => [
    ...l.questions.map((item, i) => [`pacing-v1:8:15:${i + 1}`, { prompt: item.prompt, choices: item.options, correct: answerIndex(item.options, item.correct_answer) }] as const),
    [`pacing-v1:8:15:4`, { prompt: l.short_response, choices: [] as string[], correct: null as number | null }] as const,
  ]))
  for (const [sourceKey, note] of Object.entries(notes.notes)) {
    const [row] = await q.query<{ id: string; prompt: string; choices: string[]; correct_choice: number | null; teacher_notes: Record<string, unknown> }>('select id, prompt, choices, correct_choice, teacher_notes from cfu_questions where source_key = $1 for update', [sourceKey])
    const expected = bySource.get(sourceKey)
    if (!row || !expected) throw new Error(`Saved question missing for teaching point: ${sourceKey}`)
    const unchanged = row.prompt === expected.prompt && JSON.stringify(row.choices) === JSON.stringify(expected.choices) && row.correct_choice === expected.correct
    if (!unchanged) {
      if (row.teacher_notes.needs_review === undefined) await q.query(`update cfu_questions set teacher_notes = teacher_notes || '{"needs_review":true}'::jsonb where id = $1`, [row.id])
    } else if (Object.keys(row.teacher_notes).length === 0) {
      await q.query('update cfu_questions set teacher_notes = $2::jsonb, updated_at = clock_timestamp() where id = $1', [row.id, j(note)])
      await recordRevision(q, row.id, `import:${notes.revision}`)
    }
  }
  return inserted
}

/**
 * Hosted databases run with AUTO_MIGRATE=false. Once migration 002 exists, the first staff visit to the
 * CFU page imports the bank with this same tested code, under the seed lock. The import is repeat-safe:
 * existing rows and teacher edits are never touched. Returns true if anything was imported.
 */
export async function ensureCurriculum(db: Db) {
  const [r] = await db.query<{ n: number }>('select count(*)::int as n from cfu_lessons')
  if (r.n >= 115) return false
  return db.tx(async q => {
    await q.query('select pg_advisory_xact_lock($1)', [LOCKS.seed])
    return (await seedCurriculum(q)) > 0
  })
}
