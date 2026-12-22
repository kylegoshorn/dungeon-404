// Check for Understanding (teacher-facing) / Live Checkpoint (student-facing): pure rules and DTOs.
// Ported from OASIS src/lib/live/model.ts and src/lib/cfu/model.ts with the same thresholds,
// privacy allowlists and understanding recommendations. No database or framework imports.

export type Kind = 'multiple' | 'boolean' | 'short' | 'confidence'
export type BankKind = 'multiple' | 'boolean' | 'short'
export type Variant = 'primary' | 'alternate' | 'recheck'
export const WORLD_GROUPS = ['Boot Sector', 'Code Caverns', 'Nexus Heights'] as const
export type WorldGroup = typeof WORLD_GROUPS[number]
export const CONFIDENCE = ['🟢 I’ve got it', '🟡 I’m a little unsure', '🔴 I need help']

/** Student-facing name. Teacher-facing academic screens say "Check for Understanding". */
export const STUDENT_NAME = 'Live Checkpoint'
export const TEACHER_NAME = 'Check for Understanding'

// OASIS timers (seconds), checked against the database clock on submission.
export const SECONDS = { objective: 30, confidence: 10, reflection: 60, set: 90 } as const
/** Phase H countdown presets for single questions and quick checks; 30 s is the default. Objective sets (90 s for
 *  three questions) and reflections (60 s bonus window, open until the teacher ends them) keep their own timing
 *  unless the teacher picks a preset. */
export const CFU_TIMER_PRESETS = [15, 30, 45, 60] as const
export const DEFAULT_CFU_SECONDS = 30
export function timerSeconds(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined
  const n = Number(raw)
  if (!(CFU_TIMER_PRESETS as readonly number[]).includes(n)) throw new Error('Choose a 15, 30, 45 or 60 second timer')
  return n
}
// OASIS XP rules: +2 participation, +5 correct objective answer, reflections +2 and +5 within 60 s.
export const XP = { participation: 2, correct: 5, reflectionBonus: 5 } as const

export type TeacherNotes = {
  label?: string; phase?: string; use_after?: string; students_need_first?: string; purpose?: string
  bubble_reference?: string | null; diagnostics?: Record<string, string>; needs_review?: boolean
}
export const UNREVIEWED_PLACEMENT = 'Placement not yet reviewed — add a teaching point.'
export function teachingPoint(notes: TeacherNotes | undefined, kind: BankKind) {
  return notes?.use_after?.trim() || notes?.phase?.trim() || (kind === 'short' ? 'End of lesson / Before closure.' : UNREVIEWED_PLACEMENT)
}

export type Question = {
  id: string; classroom_id: string; season_id: string; teacher_id: string; mode: 'check' | 'poll'; kind: Kind
  question: string; choices: string[]; correct_choice: number | null; canonical_answer: string | null
  show_live: boolean; revealed: boolean; status: 'open' | 'closed' | 'archived'; round: number; attempt: number
  participation_xp: number; auto_correct_xp: boolean; reflection_bonus_xp: number
  ready_threshold: number; review_threshold: number; response_seconds: number | null; expires_at: string | null
  cfu_lesson_id: string | null; cfu_question_id: string | null; lesson_snapshot: Record<string, unknown> | null
  teacher_notes_snapshot: TeacherNotes; curriculum_order: number | null; objective_set_id: string | null; created_at: string
}
export type ResponseRow = { id: string; student_id: string; choice: number | null; response_text: string | null; correct: boolean | null; attempt: number; submitted_at: string }
export type Snapshot = { question: Question; roster: { student_id: string; student_name: string }[]; responses: ResponseRow[]; cards: { response_id: string; body: string }[] }

export function understanding(percent: number | null, ready: number, review: number) {
  return percent === null ? null : percent >= ready ? '🟢 READY TO MOVE ON' : percent >= review ? '🟡 QUICK REVIEW' : '🔴 RETEACH'
}

export type PublicBoard = ReturnType<typeof publicBoard>
/**
 * The only shape that leaves the server for students and the projector. An explicit allowlist:
 * never spread a question, response, roster or card into it. No names or IDs of students.
 * Accuracy uses submitted responses only (each student's latest answer in the round); participation
 * is shown separately against the launch roster; zero responses gives no accuracy or recommendation.
 */
export function publicBoard(s: Snapshot, privatePreview = false, round = s.question.round, now = Date.now()) {
  const q = s.question
  const revealed = q.revealed && (q.mode !== 'check' || q.status !== 'open')
  const visible = privatePreview || revealed || (q.mode === 'poll' && q.show_live)
  const counts = q.choices.map((_, i) => s.responses.filter(r => r.choice === i).length)
  const correct = s.responses.filter(r => r.correct === true).length
  const accuracy = s.responses.length ? correct / s.responses.length * 100 : null
  const classPercent = accuracy === null ? null : Math.round(accuracy * 10) / 10
  const expired = q.status === 'open' && !q.reflection_bonus_xp && !!q.expires_at && Date.parse(q.expires_at) <= now
  return {
    id: q.id, mode: q.mode, kind: q.kind, question: q.question, choices: q.choices,
    status: expired ? 'closed' as const : q.status, expiresAt: q.expires_at, serverNow: now,
    autoCorrectXp: q.auto_correct_xp, reflectionBonusXp: q.reflection_bonus_xp, round, attempt: q.attempt,
    responded: s.responses.length, expected: s.roster.length, visible, revealed,
    counts: visible ? counts : null,
    cards: visible ? s.cards.map(c => c.body) : [],
    correctChoice: (revealed || privatePreview) ? q.correct_choice : null,
    classPercent: (revealed || privatePreview) && q.correct_choice !== null ? classPercent : null,
    understanding: (revealed || privatePreview) && q.correct_choice !== null && accuracy !== null ? understanding(accuracy, q.ready_threshold, q.review_threshold) : null,
    xp: q.participation_xp, setOrder: q.objective_set_id ? q.curriculum_order : null,
    lesson: q.lesson_snapshot ? { title: String(q.lesson_snapshot.lesson_title ?? ''), objective: String(q.lesson_snapshot.learning_objective ?? '') } : null,
  }
}

export type SetSummary = {
  questions: { order: number; responded: number; expected: number; percent: number | null }[]
  submitted: number; correct: number | null; percent: number | null; understanding: string | null
}
/** Combined objective-set result: total correct / total submitted (not an average of percentages). */
export function setSummary(snapshots: Snapshot[], privatePreview = false): SetSummary {
  const objective = snapshots.filter(s => s.question.mode === 'check' && s.question.correct_choice !== null)
  const submitted = objective.reduce((n, s) => n + s.responses.length, 0)
  const shown = (s: Snapshot) => privatePreview || (s.question.revealed && s.question.status !== 'open')
  const visible = objective.every(shown)
  const correct = visible ? objective.reduce((n, s) => n + s.responses.filter(r => r.correct === true).length, 0) : null
  const accuracy = correct !== null && submitted ? correct / submitted * 100 : null
  const first = objective[0]?.question
  return {
    questions: objective.map((s, i) => ({
      order: s.question.curriculum_order ?? i + 1, responded: s.responses.length, expected: s.roster.length,
      percent: shown(s) && s.responses.length ? Math.round(s.responses.filter(r => r.correct === true).length / s.responses.length * 1000) / 10 : null,
    })),
    submitted, correct, percent: accuracy === null ? null : Math.round(accuracy * 10) / 10,
    understanding: first ? understanding(accuracy, first.ready_threshold, first.review_threshold) : null,
  }
}

export function questionLabel(q: { kind: BankKind; question_order: number; variant: Variant; teacher_notes?: TeacherNotes }) {
  if (q.teacher_notes?.label) return q.teacher_notes.label
  const label = q.kind === 'short' && q.question_order === 4 ? 'Reflection' : `Q${q.question_order}`
  return q.variant === 'primary' ? label : `${label} · ${q.variant === 'recheck' ? 'Recheck' : 'Alternate'}`
}

/** Shuffle choices once for a launch snapshot; the key is remapped by original position, never by text. */
export function shuffleChoices(choices: string[], correct: number | null, rand: (n: number) => number) {
  const order = choices.map((_, i) => i)
  for (let i = order.length - 1; i > 0; i--) { const k = rand(i + 1); [order[i], order[k]] = [order[k], order[i]] }
  return { choices: order.map(i => choices[i]), correct: correct === null ? null : order.indexOf(correct) }
}

export const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)

export type LaunchConfig = { mode: 'check' | 'poll'; kind: Kind; question: string; choices: string[]; correct: number | null; showLive: boolean; ready: number; review: number }
/** Ad-hoc Live Check / Live Poll validation (OASIS validateConfig). */
export function validateConfig(raw: unknown): LaunchConfig {
  const x = (raw ?? {}) as Record<string, unknown>
  if (!['check', 'poll'].includes(String(x.mode)) || !['multiple', 'boolean', 'short', 'confidence'].includes(String(x.kind))) throw Error('Choose a valid question type.')
  const question = typeof x.question === 'string' ? x.question.trim() : ''
  if (!question || question.length > 1000) throw Error('Question must be 1–1000 characters.')
  const kind = x.kind as Kind
  const choices = kind === 'boolean' ? ['True', 'False'] : kind === 'confidence' ? CONFIDENCE : kind === 'short' ? [] :
    Array.isArray(x.choices) ? x.choices.map(c => typeof c === 'string' ? c.trim() : '') : []
  if (kind === 'multiple' && (choices.length < 2 || choices.length > 6 || choices.some(c => !c || c.length > 200) || new Set(choices).size !== choices.length)) throw Error('Use 2–6 distinct choices, each 1–200 characters.')
  const correct = x.correct === null || x.correct === '' || x.correct === undefined ? null : Number(x.correct)
  if (correct !== null && (x.mode !== 'check' || !['multiple', 'boolean'].includes(kind) || !Number.isInteger(correct) || correct < 0 || correct >= choices.length)) throw Error('Choose a valid correct answer or leave unscored.')
  if (x.mode === 'check' && ['multiple', 'boolean'].includes(kind) && correct === null) throw Error('Select the correct answer for an understanding check. Use Live Poll for an unscored question.')
  const { ready, review } = validateThresholds(x.ready, x.review)
  return { mode: x.mode as 'check' | 'poll', kind, question, choices, correct, showLive: x.showLive === true, ready, review }
}

export function validateThresholds(readyRaw: unknown, reviewRaw: unknown) {
  const ready = Number(readyRaw ?? 80), review = Number(reviewRaw ?? 60)
  if (!Number.isInteger(ready) || !Number.isInteger(review) || review < 1 || ready <= review || ready > 100) throw Error('Thresholds must satisfy 1 ≤ review < ready ≤ 100.')
  return { ready, review }
}

/** Bank question edit validation (OASIS validateQuestion). */
export function validateQuestion(raw: unknown) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Enter a question.')
  const x = raw as Record<string, unknown>
  if (!['multiple', 'boolean', 'short'].includes(String(x.kind))) throw Error('Choose a question type.')
  const kind = x.kind as BankKind
  const prompt = typeof x.prompt === 'string' ? x.prompt.trim() : ''
  if (!prompt || prompt.length > 1000) throw Error('Prompt must be 1–1000 characters.')
  const choices = kind === 'boolean' ? ['True', 'False'] : kind === 'short' ? [] : Array.isArray(x.choices) ? x.choices.map(c => typeof c === 'string' ? c.trim() : '') : []
  if (kind === 'multiple' && (choices.length < 2 || choices.length > 6 || choices.some(c => !c || c.length > 200) || new Set(choices).size !== choices.length)) throw Error('Use 2–6 distinct choices of 1–200 characters.')
  const correct = x.correct_choice
  if (kind !== 'short' && (typeof correct !== 'number' || !Number.isInteger(correct) || correct < 0 || correct >= choices.length)) throw Error('Choose the correct answer.')
  if (kind === 'short' && correct !== null && correct !== undefined) throw Error('Reflections do not have a correct answer.')
  return { kind, prompt, choices, correct_choice: kind === 'short' ? null : correct as number,
    ...(x.teacher_notes !== undefined ? { teacher_notes: validateTeacherNotes(x.teacher_notes) } : {}) }
}

export function validateTeacherNotes(raw: unknown): TeacherNotes {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Enter valid teacher notes.')
  const x = raw as Record<string, unknown>, notes: TeacherNotes = {}
  for (const [field, max] of Object.entries({ label: 80, phase: 100, use_after: 600, students_need_first: 900, purpose: 1200, bubble_reference: 120 })) {
    if (x[field] === undefined) continue
    if (field === 'bubble_reference' && x[field] === null) { notes.bubble_reference = null; continue }
    if (typeof x[field] !== 'string' || (x[field] as string).length > max) throw Error('Teacher notes are too long or invalid.')
    Object.assign(notes, { [field]: (x[field] as string).trim() })
  }
  if (x.needs_review !== undefined) {
    if (typeof x.needs_review !== 'boolean') throw Error('Enter a valid teaching-note review status.')
    notes.needs_review = x.needs_review
  }
  if (x.diagnostics !== undefined) {
    if (!x.diagnostics || typeof x.diagnostics !== 'object' || Array.isArray(x.diagnostics) || Object.keys(x.diagnostics).length > 6) throw Error('Use at most six answer diagnostics.')
    notes.diagnostics = {}
    for (const [answer, note] of Object.entries(x.diagnostics as Record<string, unknown>)) {
      if (!answer || answer.length > 200 || typeof note !== 'string' || note.length > 500) throw Error('Enter valid answer diagnostics.')
      Object.defineProperty(notes.diagnostics, answer, { value: note.trim(), enumerable: true, configurable: true, writable: true })
    }
  }
  return notes
}
