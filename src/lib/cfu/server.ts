// Check for Understanding / Live Checkpoint: authoritative server logic.
// Faithful port of the OASIS database functions live_launch, cfu_launch, live_prepare_launch,
// live_control, cfu_control_set, live_expire, live_submit(_answer), live_snapshot and
// cfu_set_snapshot. Every function runs inside the caller's transaction; callers authorize first
// (teachers through assertClassroom, students through their own session).
import { checkAchievements } from '../game/engine.ts'
import { randomInt, randomUUID } from 'node:crypto'
import type { Queryable, Row } from '../db.ts'
import { j } from '../db.ts'
import { GameError, activeSeasonId, audit, awardXp } from '../game/engine.ts'
import { recordRevision } from './curriculum.ts'
import {
  SECONDS, XP, publicBoard, setSummary, shuffleChoices, validateQuestion, validateTeacherNotes, validateThresholds,
  type LaunchConfig, type Snapshot, type TeacherNotes,
} from './model.ts'

const GRADE_NUMBER: Record<string, number> = { '6th': 6, '7th': 7, '8th': 8 }
export const CONTROL_ACTIONS = ['close', 'reopen', 'reveal', 'reveal_now', 'hide', 'archive', 'reset', 'clear_cards', 'remove', 'approve'] as const
export type ControlAction = typeof CONTROL_ACTIONS[number]
export const SET_ACTIONS = ['close', 'reopen', 'reset', 'archive', 'reveal', 'reveal_now', 'hide'] as const

async function requireSeason(q: Queryable) {
  const season = await activeSeasonId(q)
  if (!season) throw new GameError('Start an active season first.')
  return season
}

/** Serialize every launch/set control for one class (OASIS per-period advisory lock). */
export async function lockClass(q: Queryable, classroomId: string) {
  await q.query(`select pg_advisory_xact_lock(hashtextextended('live:' || $1::text, 0))`, [classroomId])
}

async function classroom(q: Queryable, classroomId: string) {
  const [c] = await q.query<{ id: string; grade: string; active: boolean }>('select id, grade, active from classrooms where id = $1', [classroomId])
  if (!c || !c.active) throw new GameError('Class not found', 404)
  return c
}

type InsertRow = {
  teacherId: string; classroomId: string; seasonId: string; mode: 'check' | 'poll'; kind: string; question: string
  choices: string[]; correct: number | null; showLive: boolean; ready: number; review: number; seconds: number
  lessonId?: string | null; questionId?: string | null; lessonSnapshot?: Record<string, unknown> | null
  notes?: TeacherNotes; order?: number | null; setId?: string | null
}

/** OASIS live_prepare_launch + insert + roster snapshot. */
async function insertLaunch(q: Queryable, r: InsertRow) {
  if (['multiple', 'boolean'].includes(r.kind) && new Set(r.choices).size !== r.choices.length) throw new GameError('Answer choices must have distinct content')
  const canonical = r.correct === null ? null : r.choices[r.correct]
  let choices = r.choices, correct = r.correct, seconds = r.seconds, participation: number = XP.participation, reflectionBonus = 0
  const showLive = r.mode === 'check' ? false : r.showLive
  if (r.mode === 'check' && (r.kind === 'multiple' || r.kind === 'boolean')) {
    ;({ choices, correct } = shuffleChoices(r.choices, r.correct, n => randomInt(n)))
  } else if (r.mode === 'check' && r.kind === 'short') {
    // Reflections: +2 participation, +5 if submitted within 60 seconds; late answers still accepted.
    reflectionBonus = XP.reflectionBonus; participation = XP.participation; seconds = SECONDS.reflection
  }
  const [row] = await q.query<{ id: string }>(`insert into live_questions(teacher_id, classroom_id, season_id, mode, kind, question, choices, correct_choice, canonical_answer,
      show_live, participation_xp, auto_correct_xp, reflection_bonus_xp, ready_threshold, review_threshold, response_seconds, expires_at,
      cfu_lesson_id, cfu_question_id, lesson_snapshot, teacher_notes_snapshot, curriculum_order, objective_set_id)
    values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,true,$12,$13,$14,$15, clock_timestamp() + make_interval(secs => $15::int),
      $16,$17,$18::jsonb,$19::jsonb,$20,$21) returning id`,
  [r.teacherId, r.classroomId, r.seasonId, r.mode, r.kind, r.question, j(choices), correct, canonical, showLive, participation, reflectionBonus,
    r.ready, r.review, seconds, r.lessonId ?? null, r.questionId ?? null, r.lessonSnapshot ? j(r.lessonSnapshot) : null, j(r.notes ?? {}), r.order ?? null, r.setId ?? null])
  await q.query(`insert into live_roster(question_id, student_id, student_name)
    select $1, s.user_id, s.real_name from students s join app_users u on u.id = s.user_id and u.active where s.classroom_id = $2`, [row.id, r.classroomId])
  return row.id
}

/** A second tap of the same launch (double tap, retry after a lost response, two devices) within a few seconds
 *  returns the launch already running instead of archiving it and starting a duplicate session. */
async function recentLaunch(q: Queryable, teacherId: string, classroomId: string, match: { questionId?: string | null; setLessonId?: string | null; question?: string; kind?: string; mode?: string }) {
  const [row] = await q.query<{ id: string }>(`select id from live_questions where teacher_id = $1 and classroom_id = $2 and status = 'open'
      and created_at > clock_timestamp() - interval '8 seconds'
      and (($3::uuid is not null and cfu_question_id = $3::uuid and objective_set_id is null)
        or ($4::uuid is not null and cfu_lesson_id = $4::uuid and objective_set_id is not null)
        or ($3::uuid is null and $4::uuid is null and cfu_question_id is null and question = $5 and kind = $6 and mode = $7))
    order by created_at asc, coalesce(curriculum_order, 0) asc limit 1`,
  [teacherId, classroomId, match.questionId ?? null, match.setLessonId ?? null, match.question ?? '', match.kind ?? '', match.mode ?? ''])
  return row?.id ?? null
}

async function archiveCurrent(q: Queryable, classroomId: string) {
  await q.query(`update live_questions set status = 'archived', updated_at = clock_timestamp() where classroom_id = $1 and status <> 'archived'`, [classroomId])
}

/** Ad-hoc Live Check / Live Poll (OASIS live_launch). Confidence 10 s, everything else 30 s. */
export async function launchAdhoc(q: Queryable, teacherId: string, classroomId: string, cfg: LaunchConfig, timer?: number) {
  await classroom(q, classroomId)
  await lockClass(q, classroomId)
  const seasonId = await requireSeason(q)
  const again = await recentLaunch(q, teacherId, classroomId, { question: cfg.question, kind: cfg.kind, mode: cfg.mode })
  if (again) return again
  await archiveCurrent(q, classroomId)
  const id = await insertLaunch(q, { teacherId, classroomId, seasonId, ...cfg, seconds: timer ?? (cfg.kind === 'confidence' ? SECONDS.confidence : SECONDS.objective) })
  await audit(q, teacherId, 'cfu.launch', 'live_question', id, { classroom_id: classroomId, mode: cfg.mode, kind: cfg.kind })
  return id
}

/**
 * Launch saved curriculum content (OASIS cfu_launch). With questionId: that one question.
 * Without: the objective set Q1–Q3 delivered together for 90 seconds.
 */
export async function launchFromBank(q: Queryable, teacherId: string, classroomId: string, lessonId: string, questionId: string | null, options: { ready?: unknown; review?: unknown; seconds?: unknown } = {}) {
  let thresholds
  try { thresholds = validateThresholds(options.ready, options.review) } catch { throw new GameError('Invalid understanding thresholds') }
  const c = await classroom(q, classroomId)
  await lockClass(q, classroomId)
  const [l] = await q.query<Row>('select * from cfu_lessons where id = $1 and not archived for share', [lessonId])
  if (!l) throw new GameError('Lesson unavailable or archived')
  if (GRADE_NUMBER[c.grade] !== l.grade) throw new GameError('Choose a class for this grade')
  const seasonId = await requireSeason(q)
  const set = questionId === null
  const again = await recentLaunch(q, teacherId, classroomId, set ? { setLessonId: l.id } : { questionId })
  if (again) return again
  const rows = await q.query<Row>(`select * from cfu_questions where lesson_id = $1 and not archived and
      (($2::uuid is not null and id = $2::uuid) or ($2::uuid is null and variant = 'primary' and question_order between 1 and 3 and kind <> 'short'))
    order by question_order for share`, [l.id, questionId])
  if (rows.length !== (set ? 3 : 1)) throw new GameError('Saved question(s) unavailable or archived')
  await archiveCurrent(q, classroomId)
  const setId = set ? randomUUID() : null
  let first: string | null = null
  for (const item of rows) {
    const seconds = options.seconds !== undefined && options.seconds !== null && options.seconds !== '' ? Number(options.seconds) : set ? SECONDS.set : item.kind === 'short' ? SECONDS.reflection : SECONDS.objective
    if (!Number.isInteger(seconds) || seconds < 5 || seconds > 600) throw new GameError('Invalid response time')
    const id = await insertLaunch(q, {
      teacherId, classroomId, seasonId, mode: 'check', kind: item.kind, question: item.prompt, choices: item.choices, correct: item.correct_choice,
      showLive: false, ...thresholds, seconds, lessonId: l.id, questionId: item.id, notes: item.teacher_notes, order: set ? item.question_order : null, setId,
      lessonSnapshot: { grade: l.grade, world: l.world, world_group: l.world_group, lesson_number: l.lesson_number, pacing_day: l.pacing_day, lesson_title: l.lesson_title, learning_objective: l.learning_objective, question_order: item.question_order, variant: item.variant },
    })
    first ??= id
  }
  await audit(q, teacherId, 'cfu.launch', 'live_question', first!, { classroom_id: classroomId, lesson_id: l.id, question_id: questionId, set })
  return first!
}

/** Persist the deadline. Reflections with a bonus window stay open until the teacher ends them. */
export async function expire(q: Queryable, id: string) {
  // Phase H: scored checks (saved or quick) reveal their results automatically when the countdown ends.
  const changed=await q.query(`update live_questions set status = 'closed', revealed = case when mode='check' and kind in ('multiple','boolean') then true else revealed end, updated_at = clock_timestamp()
    where id = $1 and status = 'open' and reflection_bonus_xp = 0 and expires_at <= clock_timestamp() returning id`, [id])
  if(changed.length) {
    const roster=await q.query<{student_id:string}>('select student_id from live_roster where question_id=$1 order by student_id',[id])
    for(const member of roster) await checkAchievements(q,member.student_id,['academic'])
  }
}

async function lockQuestion(q: Queryable, id: string) {
  const [row] = await q.query<Row>('select * from live_questions where id = $1 for update', [id])
  if (!row) throw new GameError('Question not found', 404)
  return row
}

/** OASIS live_control: end, reopen, reveal (only after ending), hide, archive, reset, and moderation. */
export async function control(q: Queryable, teacherId: string, id: string, action: ControlAction, responseId: string | null = null, text: string | null = null) {
  if (!CONTROL_ACTIONS.includes(action)) throw new GameError('Unknown action')
  await expire(q, id)
  const lq = await lockQuestion(q, id)
  const season = await activeSeasonId(q)
  if (['close', 'reopen', 'reset'].includes(action) && (lq.status === 'archived' || lq.season_id !== season)) throw new GameError('Launch another question for the current class')
  const restart = `expires_at = clock_timestamp() + make_interval(secs => coalesce(response_seconds, case when kind = 'confidence' then ${SECONDS.confidence} else ${SECONDS.objective} end))`
  switch (action) {
    case 'close': await q.query(`update live_questions set status = 'closed' where id = $1`, [id]); break
    case 'reopen':
      if (lq.status !== 'closed') throw new GameError('End responses before reopening')
      await q.query(`update live_questions set ${restart}, status = 'open', attempt = attempt + 1, revealed = false, show_live = false where id = $1`, [id]); break
    case 'reveal':
      if (lq.mode === 'check' && lq.status === 'open') throw new GameError('End responses before revealing results')
      await q.query('update live_questions set revealed = true where id = $1', [id]); break
    case 'reveal_now': // early reveal: end responses now and show the results in one step
      if (lq.status === 'archived') throw new GameError('Launch another question for the current class')
      await q.query(`update live_questions set status = case when status = 'open' then 'closed' else status end, revealed = true where id = $1`, [id]); break
    case 'hide': await q.query('update live_questions set revealed = false, show_live = false where id = $1', [id]); break
    case 'archive': await q.query(`update live_questions set status = 'archived' where id = $1`, [id]); break
    case 'reset': await q.query(`update live_questions set ${restart}, round = round + 1, attempt = 1, status = 'open', revealed = false, show_live = false where id = $1`, [id]); break
    case 'clear_cards': await q.query('delete from live_board_cards where question_id = $1 and round = $2', [id, lq.round]); break
    case 'remove': await q.query('delete from live_board_cards where question_id = $1 and response_id = $2', [id, responseId]); break
    case 'approve': {
      const body = (text ?? '').trim()
      if (!body || body.length > 500) throw new GameError('Board text must be 1–500 characters')
      const [r] = await q.query<{ id: string }>('select id from live_responses where id = $1 and question_id = $2 and round = $3', [responseId, id, lq.round])
      if (!r || lq.kind !== 'short') throw new GameError('Short response required')
      await q.query(`insert into live_board_cards(question_id, round, response_id, body) values ($1,$2,$3,$4)
        on conflict (response_id) do update set body = excluded.body`, [id, lq.round, r.id, body])
      break
    }
  }
  await q.query('update live_questions set updated_at = clock_timestamp() where id = $1', [id])
  if(['close','archive','reveal_now'].includes(action)) {
    const roster=await q.query<{student_id:string}>('select student_id from live_roster where question_id=$1 order by student_id',[id])
    for(const member of roster) await checkAchievements(q,member.student_id,['academic'])
  }
  await audit(q, teacherId, `cfu.${action}`, 'live_question', id, responseId ? { response_id: responseId } : {})
}

/** Apply one action to every member of an objective set (OASIS cfu_control_set). */
export async function controlSet(q: Queryable, teacherId: string, id: string, action: typeof SET_ACTIONS[number]) {
  if (!SET_ACTIONS.includes(action)) throw new GameError('Invalid set action')
  const [anchor] = await q.query<{ objective_set_id: string | null; classroom_id: string }>('select objective_set_id, classroom_id from live_questions where id = $1', [id])
  if (!anchor?.objective_set_id) throw new GameError('Objective set required')
  await lockClass(q, anchor.classroom_id)
  const members = await q.query<{ id: string }>('select id from live_questions where objective_set_id = $1 order by curriculum_order', [anchor.objective_set_id])
  for (const m of members) await control(q, teacherId, m.id, action)
}

/**
 * Student submission (OASIS live_submit + live_submit_answer). Multiple choice / True-False answers
 * are sent as exact answer content and scored against the launch-time canonical answer.
 * XP: +2 participation once; +5 correct once; reflections +5 within 60 seconds once.
 */
export async function submit(q: Queryable, studentId: string, id: string, input: { round: number; attempt: number; answer?: string | null; text?: string | null }) {
  const lq = await lockQuestion(q, id)
  const [{ now }] = await q.query<{ now: string }>('select clock_timestamp() as now')
  const submittedAt = new Date(now).getTime()
  const expiresAt = lq.expires_at ? new Date(lq.expires_at).getTime() : null
  if (lq.status !== 'open' || (lq.reflection_bonus_xp === 0 && expiresAt !== null && submittedAt >= expiresAt) || lq.round !== input.round || lq.attempt !== input.attempt) {
    throw new GameError('Question changed or responses are closed. Please refresh the panel.', 409)
  }
  const season = await activeSeasonId(q)
  const [enrolled] = await q.query(`select 1 from live_roster r join students s on s.user_id = r.student_id join app_users u on u.id = s.user_id and u.active
    where r.question_id = $1 and r.student_id = $2 and s.classroom_id = $3`, [id, studentId, lq.classroom_id])
  if (!enrolled || lq.season_id !== season) throw new GameError('Not enrolled in this question', 403)
  let choice: number | null = null, text: string | null = null
  if (lq.kind === 'short') {
    text = (input.text ?? '').trim()
    if (input.answer != null || !text || text.length > 500) throw new GameError('Enter a response of 1–500 characters')
  } else {
    if (input.text != null || typeof input.answer !== 'string') throw new GameError('Choose an available answer')
    choice = (lq.choices as string[]).indexOf(input.answer)
    if (choice < 0) throw new GameError('Choose an available answer')
  }
  const correct = lq.correct_choice === null ? null : (lq.choices as string[])[choice!] === (lq.canonical_answer ?? (lq.choices as string[])[lq.correct_choice])
  try {
    await q.query(`insert into live_responses(question_id, student_id, round, attempt, choice, response_text, correct, submitted_at) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [id, studentId, lq.round, lq.attempt, choice, text, correct, now])
  } catch (e) {
    if (/unique|duplicate/i.test(String((e as Error).message))) throw new GameError('You already answered. Wait for your teacher to reopen the question.', 409)
    throw e
  }
  let earned = 0
  const xp = async (delta: number, reason: string) => {
    await awardXp(q, { studentId, delta, reason, category: 'checkpoint', actorId: lq.teacher_id, requestId: randomUUID() })
    earned += delta
  }
  if (lq.participation_xp > 0) {
    const [first] = await q.query('insert into live_xp_awards(question_id, student_id) values ($1,$2) on conflict do nothing returning student_id', [id, studentId])
    if (first) await xp(lq.participation_xp, 'Live Checkpoint participation')
  }
  if (lq.reflection_bonus_xp > 0 && expiresAt !== null && submittedAt < expiresAt) {
    const [bonus] = await q.query('update live_xp_awards set reflection_bonus_awarded = true where question_id = $1 and student_id = $2 and not reflection_bonus_awarded returning student_id', [id, studentId])
    if (bonus) await xp(lq.reflection_bonus_xp, 'Live Checkpoint: reflection submitted within 60 seconds')
  }
  if (lq.auto_correct_xp && lq.mode === 'check' && correct === true) {
    const [won] = await q.query('insert into live_correct_awards(question_id, student_id, awarded_round) values ($1,$2,$3) on conflict do nothing returning student_id', [id, studentId, lq.round])
    if (won) await xp(XP.correct, 'Live Checkpoint: correct answer')
  }
  // A replaced answer must not leave previously approved text on the board.
  await q.query(`delete from live_board_cards b using live_responses r where b.response_id = r.id and r.question_id = $1 and r.round = $2 and r.student_id = $3 and r.id <> (
      select id from live_responses where question_id = $1 and round = $2 and student_id = $3 order by attempt desc limit 1)`, [id, lq.round, studentId])
  await checkAchievements(q,studentId,['academic'])
  return { earned }
}

/** One SQL statement so a concurrent reset can't mix rounds (OASIS live_snapshot). Latest answer per student. */
export async function snapshot(q: Queryable, id: string, round: number | null = null): Promise<Snapshot | null> {
  const [row] = await q.query<{ s: Snapshot }>(`select jsonb_build_object('question', to_jsonb(lq),
      'roster', coalesce((select jsonb_agg(jsonb_build_object('student_id', r.student_id, 'student_name', r.student_name) order by r.student_name) from live_roster r where r.question_id = lq.id), '[]'::jsonb),
      'responses', coalesce((select jsonb_agg(to_jsonb(x)) from (select distinct on (student_id) id, student_id, choice, response_text, correct, attempt, submitted_at
          from live_responses where question_id = lq.id and round = coalesce($2::int, lq.round) order by student_id, attempt desc) x), '[]'::jsonb),
      'cards', coalesce((select jsonb_agg(jsonb_build_object('response_id', b.response_id, 'body', b.body) order by b.created_at) from live_board_cards b where b.question_id = lq.id and b.round = coalesce($2::int, lq.round)), '[]'::jsonb)) as s
    from live_questions lq where lq.id = $1`, [id, round])
  return row?.s ?? null
}

/** All members of an objective set (OASIS cfu_set_snapshot). */
export async function setSnapshots(q: Queryable, id: string): Promise<Snapshot[]> {
  const ids = await q.query<{ id: string }>(`select m.id from live_questions a join live_questions m on m.objective_set_id = a.objective_set_id
    where a.id = $1 and a.objective_set_id is not null order by m.curriculum_order`, [id])
  const out: Snapshot[] = []
  for (const r of ids) { const s = await snapshot(q, r.id); if (s) out.push(s) }
  return out
}

/** The class's current (non-archived) activity: one question or one objective set, in order. */
export async function currentActivity(q: Queryable, classroomId: string) {
  const rows = await q.query<{ id: string }>(`select id from live_questions where classroom_id = $1 and status <> 'archived' order by coalesce(curriculum_order, 0), created_at`, [classroomId])
  for (const r of rows) await expire(q, r.id)
  return rows.map(r => r.id)
}

type Own = { choice: number | null; text: string | null; attempt: number; answer: string | null } | null
function ownAnswer(s: Snapshot, studentId: string): Own {
  const r = s.responses.find(x => x.student_id === studentId)
  return r ? { choice: r.choice, text: r.response_text, attempt: r.attempt, answer: r.choice === null ? null : s.question.choices[r.choice] ?? null } : null
}

/** Student view of the current Live Checkpoint for their own class. */
export async function studentView(q: Queryable, studentId: string) {
  const [st] = await q.query<{ classroom_id: string }>('select s.classroom_id from students s join app_users u on u.id = s.user_id and u.active where s.user_id = $1', [studentId])
  if (!st) throw new GameError('No active class enrollment.', 403)
  const season = await activeSeasonId(q)
  const ids = await currentActivity(q, st.classroom_id)
  const items = []
  for (const id of ids) {
    const s = await snapshot(q, id)
    if (!s || s.question.season_id !== season || !s.roster.some(r => r.student_id === studentId)) continue
    items.push({ board: publicBoard(s), own: ownAnswer(s, studentId) })
  }
  const waiting = items.some(i => i.board.status === 'open') ? null : await waitingQuestion(q, st.classroom_id)
  return { items, setId: items.length > 1 ? ids[0] : null, waiting }
}

/** How long a chosen question waits on student screens before it lets go by itself. */
export const WAITING_MINUTES = 10
/** The teacher chose a question: every student device in the class shows it and waits. Like the classroom phase, this
 *  is an audited event, not a table: the newest event decides. `null` takes the waiting screens down again. */
export async function prepareQuestion(q: Queryable, actorId: string, classroomId: string, questionId: string | null) {
  await classroom(q, classroomId)
  if (questionId !== null && !await projectorPreview(q, classroomId, questionId)) throw new GameError('Saved question(s) unavailable or archived')
  if (questionId === null && !await waitingQuestion(q, classroomId)) return
  await audit(q, actorId, 'cfu.prepare', 'classroom', classroomId, { questionId })
}
/** The question this class is waiting for, if any: the prompt only, never the choices or the key. */
export async function waitingQuestion(q: Queryable, classroomId: string) {
  const [r] = await q.query<{ id: string; question_id: string | null }>(`select a.id::text as id, a.metadata->>'questionId' as question_id from audit_log a
    where a.action = 'cfu.prepare' and a.entity_type = 'classroom' and a.entity_id = $1 and a.created_at > clock_timestamp() - make_interval(mins => ${WAITING_MINUTES})
      and not exists (select 1 from live_questions l where l.classroom_id = $1::uuid and l.created_at > a.created_at)
    order by a.id desc limit 1`, [classroomId])
  if (!r?.question_id) return null
  const p = await projectorPreview(q, classroomId, r.question_id)
  return p ? { id: r.id, ...p } : null
}

/** Staff-only bank preview: validate classroom grade, and return only the prompt.
 * Choices are shuffled at launch; never expose the bank's correct answer or teaching notes. */
export async function projectorPreview(q:Queryable,classroomId:string,questionId:string){
 const c=await classroom(q,classroomId)
 const [r]=await q.query<{prompt:string;lesson_title:string;kind:string}>(`select b.prompt,l.lesson_title,b.kind from cfu_questions b join cfu_lessons l on l.id=b.lesson_id where b.id=$1 and l.grade=$2 and not b.archived and not l.archived`,[questionId,GRADE_NUMBER[c.grade]])
 return r?{question:r.prompt,lesson:r.lesson_title,kind:r.kind}:null
}

/** Anonymous projector view: public allowlist only, never names. */
export async function projectorView(q: Queryable, classroomId: string, questionId: string | null = null) {
  const ids = questionId ? [questionId] : await currentActivity(q, classroomId)
  const snaps: Snapshot[] = []
  for (const id of ids) {
    const s = await snapshot(q, id)
    if (s && s.question.classroom_id === classroomId) snaps.push(s)
  }
  const set = snaps.length > 1 || snaps[0]?.question.objective_set_id ? snaps : null
  return { boards: snaps.map(s => publicBoard(s)), summary: set ? setSummary(set) : null }
}

/** Private teacher view: roster with each student's latest answer, private preview, teaching notes, bonuses. */
export async function teacherView(q: Queryable, id: string, round: number | null = null) {
  await expire(q, id)
  const s = await snapshot(q, id, round)
  if (!s) throw new GameError('Question unavailable', 404)
  if (round !== null && (!Number.isInteger(round) || round < 1 || round > s.question.round)) throw new GameError('Invalid round')
  const bonus = s.question.reflection_bonus_xp
    ? await q.query<{ student_id: string }>('select student_id from live_xp_awards where question_id = $1 and reflection_bonus_awarded', [id])
    : await q.query<{ student_id: string }>('select student_id from live_correct_awards where question_id = $1', [id])
  const members = s.question.objective_set_id ? await setSnapshots(q, id) : null
  return {
    question: s.question,
    board: publicBoard(s, false, round ?? s.question.round),
    preview: publicBoard(s, true, round ?? s.question.round),
    roster: s.roster.map(r => ({ name: r.student_name, studentId: r.student_id, response: s.responses.find(x => x.student_id === r.student_id) ?? null })),
    cards: s.cards,
    bonusStudentIds: bonus.map(b => b.student_id),
    set: members ? { ids: members.map(m => m.question.id), summary: setSummary(members, true), publicSummary: setSummary(members) } : null,
  }
}

export async function history(q: Queryable, classroomId: string, page = 1, pageSize = 20) {
  const p = Number.isInteger(page) && page > 0 ? page : 1
  return q.query<Row>(`select lq.id, lq.mode, lq.kind, lq.question, lq.status, lq.round, lq.created_at, lq.objective_set_id, lq.curriculum_order,
      lq.lesson_snapshot->>'lesson_title' as lesson_title,
      (select count(*)::int from live_roster r where r.question_id = lq.id) as expected,
      (select count(distinct student_id)::int from live_responses x where x.question_id = lq.id and x.round = lq.round) as responded
    from live_questions lq where lq.classroom_id = $1 order by lq.created_at desc, coalesce(lq.curriculum_order, 0) limit $2 offset $3`, [classroomId, pageSize, (p - 1) * pageSize])
}

// ---------------------------------------------------------------- curriculum bank (teacher editing)

export async function lessons(q: Queryable, grade: number, worldGroup: string | null, includeArchived = false) {
  return q.query<Row>(`select id, grade, world, world_group, lesson_number, pacing_day, lesson_title, learning_objective, archived, display_order, updated_at
    from cfu_lessons where grade = $1 and ($2::text is null or world_group = $2) and ($3 or not archived) order by display_order, lesson_number`, [grade, worldGroup, includeArchived])
}

export async function lessonQuestions(q: Queryable, lessonId: string, includeArchived = true) {
  return q.query<Row>(`select id, lesson_id, question_order, kind, prompt, choices, correct_choice, archived, variant, base_question_id, teacher_notes, updated_at
    from cfu_questions where lesson_id = $1 and ($2 or not archived) order by question_order, case variant when 'primary' then 0 else 1 end, created_at`, [lessonId, includeArchived])
}

/**
 * Edit saved content. Stale edits (another device saved first) are rejected rather than overwritten.
 * A change to prompt, type, options or key flags the private teaching point for review (OASIS trigger).
 */
export async function updateQuestion(q: Queryable, actorId: string, id: string, expectedUpdatedAt: string, raw: unknown) {
  let v
  try { v = validateQuestion(raw) } catch (e) { throw new GameError((e as Error).message) }
  const [cur] = await q.query<Row>('select * from cfu_questions where id = $1 for update', [id])
  if (!cur) throw new GameError('Question not found', 404)
  if (new Date(cur.updated_at).getTime() !== new Date(expectedUpdatedAt).getTime()) throw new GameError('Someone saved a newer version. Reload before editing.', 409)
  if (cur.question_order <= 3 && cur.variant === 'primary' && v.kind === 'short') throw new GameError('Q1–Q3 must stay objective questions.')
  if (cur.question_order === 4 && cur.variant === 'primary' && v.kind !== 'short') throw new GameError('The reflection must stay a written response.')
  const contentChanged = cur.kind !== v.kind || cur.prompt !== v.prompt || JSON.stringify(cur.choices) !== JSON.stringify(v.choices) || cur.correct_choice !== v.correct_choice
  let notes: TeacherNotes = (v as { teacher_notes?: TeacherNotes }).teacher_notes ?? cur.teacher_notes
  if (contentChanged) notes = { ...notes, needs_review: true }
  await q.query(`update cfu_questions set kind = $2, prompt = $3, choices = $4::jsonb, correct_choice = $5, teacher_notes = $6::jsonb, updated_at = clock_timestamp() where id = $1`,
    [id, v.kind, v.prompt, j(v.choices), v.correct_choice, j(notes)])
  await recordRevision(q, id, 'teacher_edit', actorId)
  await audit(q, actorId, 'cfu.question.edit', 'cfu_question', id, { content_changed: contentChanged })
}

export async function saveTeacherNotes(q: Queryable, actorId: string, id: string, raw: unknown, acknowledge = false) {
  let notes
  try { notes = validateTeacherNotes(raw) } catch (e) { throw new GameError((e as Error).message) }
  if (acknowledge) delete notes.needs_review
  const [row] = await q.query('update cfu_questions set teacher_notes = $2::jsonb, updated_at = clock_timestamp() where id = $1 returning id', [id, j(notes)])
  if (!row) throw new GameError('Question not found', 404)
  await recordRevision(q, id, acknowledge ? 'teaching_point_reviewed' : 'teaching_point_edit', actorId)
  await audit(q, actorId, acknowledge ? 'cfu.notes.review' : 'cfu.notes.edit', 'cfu_question', id)
}

export async function setArchived(q: Queryable, actorId: string, table: 'question' | 'lesson', id: string, archived: boolean) {
  const t = table === 'question' ? 'cfu_questions' : 'cfu_lessons'
  const [row] = await q.query(`update ${t} set archived = $2, updated_at = clock_timestamp() where id = $1 returning id`, [id, archived])
  if (!row) throw new GameError('Not found', 404)
  if (table === 'question') await recordRevision(q, id, archived ? 'archive' : 'restore', actorId)
  await audit(q, actorId, `cfu.${table}.${archived ? 'archive' : 'restore'}`, t, id)
}

/** Duplicate as an extra primary question, or add an alternate / recheck linked to a base question. */
export async function addQuestion(q: Queryable, actorId: string, baseId: string, variant: 'primary' | 'alternate' | 'recheck') {
  const [base] = await q.query<Row>('select * from cfu_questions where id = $1', [baseId])
  if (!base) throw new GameError('Question not found', 404)
  let order = base.question_order, link: string | null = base.variant === 'primary' ? base.id : base.base_question_id
  if (variant === 'primary') {
    const [m] = await q.query<{ n: number }>(`select greatest(5, coalesce(max(question_order), 4) + 1)::int as n from cfu_questions where lesson_id = $1 and variant = 'primary'`, [base.lesson_id])
    order = m.n; link = null
  }
  const [row] = await q.query<{ id: string }>(`insert into cfu_questions(lesson_id, question_order, kind, prompt, choices, correct_choice, variant, base_question_id, teacher_notes)
    values ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9::jsonb) returning id`,
  [base.lesson_id, order, base.kind, base.prompt, j(base.choices), base.correct_choice, variant, link, j({ ...base.teacher_notes, label: undefined, needs_review: true })])
  await recordRevision(q, row.id, `teacher_${variant === 'primary' ? 'duplicate' : variant}`, actorId)
  await audit(q, actorId, 'cfu.question.add', 'cfu_question', row.id, { base: baseId, variant })
  return row.id
}

export async function questionRevisions(q: Queryable, id: string) {
  return q.query<Row>('select revision, change_source, recorded_at, question_snapshot from cfu_question_revisions where question_id = $1 order by revision desc limit 50', [id])
}
