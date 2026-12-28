// A small fictional class and quarter for the achievement tests. No real person, class or answer.
import { freshDb } from './helpers.ts'
import type { Db } from '../src/lib/db.ts'
import { startSeason } from '../src/lib/season/rollover.ts'
import { awardXp } from '../src/lib/game/engine.ts'
import { generateWeeks } from '../src/lib/season/calendar.ts'
import type { SessionUser } from '../src/lib/auth.ts'
import { Q3, WEEKS as LIST } from './prepared/progression/curriculum.ts'
import type { Grade } from '../src/lib/achievements/rules.ts'
import { mondayOf } from '../src/lib/achievements/weeks.ts'
import { SWITCHES } from '../src/lib/achievements/texts.ts'
import { readSeasons, TYPING_CONFIRM } from '../src/lib/achievements/evidence.ts'
import { classContext, lockedSettings, settleClass, startQuarterBadges, writeSettings } from '../src/lib/achievements/engine.ts'
import { setSwitches } from '../src/lib/achievements/control.ts'

/** The documented January quarter: 44 class days in ten calendar weeks, some of them shortened. */
export const HOLIDAYS = Q3.closed, START = Q3.start, END = Q3.end
export const WEEKS = LIST.map(w => w.days)
export const at = (date: string, time = '15:00') => `${date}T${time}:00Z`
export type World = Awaited<ReturnType<typeof world>>
type Answer = 'on time' | 'late' | 'makeup submitted' | null

/** `join` puts a second class into a database and quarter that already exist (used by the browser checks). */
export async function world(grade: Grade = '8th', size = 3, join?: { db: Db; season?: string }) {
  const db = join?.db ?? await freshDb()
  const [admin] = await db.query("select id, role, username, display_name from app_users where role = 'admin' limit 1")
  const [cls] = await db.query('select teacher_id from classrooms where campaign_grade = $1 limit 1', [grade])
  const teacher = { id: cls.teacher_id as string, role: 'teacher' } as SessionUser
  const [room] = await db.query("insert into classrooms(name, grade, period, campaign_grade, teacher_id) values ('Fictional class',$1,'9',$1,$2) returning id", [grade, teacher.id])
  const students: string[] = []
  const enroll = async (date: string) => {
    const tag = `Fictional${students.length + 1}${Math.floor(Math.random() * 1e6)}`
    const [u] = await db.query("insert into app_users(role, username, display_name) values ('student',$1,$1) returning id", [tag])
    await db.query('insert into students(user_id, classroom_id, real_name, crawler_name, created_at) values ($1,$2,$3,$3,$4)', [u.id, room.id, tag, at(date)])
    students.push(u.id as string)
    return u.id as string
  }
  const quarter = async (name: string, start: string, end: string, copyObjectives = true) => {
    const { id } = await db.tx(q => startSeason(q, admin as never, { name, theme: 'Fictional', startsOn: start, endsOn: end, copyObjectives, carryXp: false }))
    await db.query('update seasons set created_at = $2 where id = $1', [id, at(start, '06:00')])
    if (start === START) await calendar(id)
    return id
  }
  const calendar = (id: string) => db.query('insert into season_calendars(season_id, grade, config, updated_by) values ($1,$2,$3::jsonb,$4)', [id, grade, JSON.stringify({ holidays: HOLIDAYS, weeks: generateWeeks(START, HOLIDAYS), paused: false, override: null, floorOverrides: {}, bossOverrides: {} }), teacher.id])
  if (!join?.season) await db.query("update seasons set created_at = '2026-08-01', starts_on = '2026-10-12', ends_on = '2026-12-18' where status in ('active','archived')") // the seeded demo quarters are older
  const season = join?.season ?? await quarter('Quarter 3: Fictional', START, END)
  if (join?.season) await calendar(season)
  for (let i = 0; i < size; i++) await enroll('2026-09-01')

  const w = {
    db, grade, room: room.id as string, teacher, admin: admin as unknown as SessionUser, season, students, enroll, quarter,
    close: () => db.close(),
    /** Quick XP the way the teacher's button gives it. */
    async xp(student: string, reason: string, date: string, actor: string | null = teacher.id, delta = 5) {
      const requestId = crypto.randomUUID()
      await db.tx(q => awardXp(q, { studentId: student, delta, reason, actorId: actor, requestId }))
      const [e] = await db.query('update xp_events set created_at = $2 where request_id = $1 returning id::text', [requestId, at(date)])
      return e.id as string
    },
    /** One Bell Work day. */
    async bell(date: string, who: Record<string, { answer?: Answer; text?: string; attendance?: string; disposition?: string; technical?: boolean; makeup?: boolean }>, season_ = season) {
      const [s] = await db.query(`insert into bell_sessions(classroom_id, season_id, instructional_date, snapshot, opens_at, deadline, closes_at, created_by) values ($1,$2,$3,'{}',$4,$5,$6,$7) returning id`,
        [room.id, season_, date, at(date, '13:00'), at(date, '13:10'), at(date, '14:00'), teacher.id])
      for (const [id, x] of Object.entries(who)) {
        await db.query('insert into bell_roster(session_id, student_id, classroom_id, deadline, closes_at, disposition, technical_problem) values ($1,$2,$3,$4,$5,$6,$7)', [s.id, id, room.id, at(date, '13:10'), at(date, '14:00'), x.disposition ?? 'required', x.technical ?? false])
        if (x.makeup) {
          const [m] = await db.query(`insert into bell_makeups(session_id, student_id, opens_at, deadline, closes_at, reason, created_by) values ($1,$2,$3,$4,$4,'Fictional',$5) returning id`, [s.id, id, at(date, '18:00'), at(date, '19:00'), teacher.id])
          await db.query('update bell_roster set makeup_id = $3 where session_id = $1 and student_id = $2', [s.id, id, m.id])
        }
        if (x.answer) {
          const [r] = await db.query(`insert into bell_responses(session_id, student_id, original_response, response, submitted_at, deadline, status) values ($1,$2,$6,$6,$3,$4,$5) returning id`, [s.id, id, at(date, '13:05'), at(date, '13:10'), x.answer, x.text ?? 'Fictional answer'])
          await db.query(`insert into bell_response_revisions(response_id, revision, response, submitted_at, deadline, status) values ($1,1,'Fictional answer',$2,$3,$4)`, [r.id, at(date, '13:05'), at(date, '13:10'), x.answer])
        }
        if (x.attendance) await db.query('insert into bell_attendance(session_id, student_id, status, updated_by) values ($1,$2,$3,$4)', [s.id, id, x.attendance, teacher.id])
      }
      return s.id as string
    },
    /** One lesson check of three questions. A number is the count of correct answers, null means no answer at all. */
    async check(date: string, who: Record<string, number | null>, opts: { status?: string; season?: string } = {}) {
      const [lesson] = await db.query('select l.id, q.id as qid from cfu_lessons l join cfu_questions q on q.lesson_id = l.id limit 1')
      const set = crypto.randomUUID()
      for (let k = 1; k <= 3; k++) {
        const [lq] = await db.query(`insert into live_questions(teacher_id, classroom_id, season_id, mode, kind, question, choices, correct_choice, canonical_answer, status, objective_set_id, cfu_lesson_id, cfu_question_id, curriculum_order, created_at)
          values ($1,$2,$3,'check','multiple','Fictional question','["yes","no"]',0,'yes',$4,$5,$6,$7,$8,$9) returning id`, [teacher.id, room.id, opts.season ?? season, opts.status ?? 'closed', set, lesson.id, lesson.qid, k, at(date, `16:0${k}`)])
        for (const [id, correct] of Object.entries(who)) {
          await db.query(`insert into live_roster(question_id, student_id, student_name) values ($1,$2,'Fictional')`, [lq.id, id])
          if (correct !== null) await db.query('insert into live_responses(question_id, student_id, round, attempt, choice, correct, submitted_at) values ($1,$2,1,1,$3,$4,$5)', [lq.id, id, k <= correct ? 0 : 1, k <= correct, at(date, `16:0${k}`)])
        }
      }
      return set
    },
    /** The teacher's weekly typing confirmation, recorded on the last day of the week or on `on`. */
    async typing(week: number, who: Record<string, 'complete' | 'missed' | 'excused'> | string[], on = WEEKS[week - 1].at(-1)!) {
      const list = Array.isArray(who) ? Object.fromEntries(who.map(s => [s, 'complete'])) : who
      await db.query("insert into audit_log(actor_id, action, entity_type, entity_id, metadata, created_at) values ($1,$2,'classroom',$3,$4::jsonb,$5)", [teacher.id, TYPING_CONFIRM, room.id, JSON.stringify({ season, week: mondayOf(WEEKS[week - 1][0]), students: list }), at(on)])
    },
    /** Switches badges on the way the teacher's page does it. `quarterly` also starts the badges of this quarter, approved before it began. */
    async on(badges: readonly string[] = SWITCHES, quarterly = false) {
      await db.tx(q => setSwitches(q, admin as never, { on: true, badges: Object.fromEntries(badges.map(b => [b, true])) }))
      if (quarterly) {
        const [{ id: from }] = await db.query("select id from seasons where id <> $1 order by created_at desc limit 1", [season])
        await db.tx(async q => { await writeSettings(q, { ...await lockedSettings(q, 'update'), next: { at: '2026-12-20T12:00:00.000Z', by: null, from: from as string } }); await startQuarterBadges(q, season, from as string) })
      }
    },
    async context(through: string, season_ = season, today = through) { return (await classContext(db, room.id, (await readSeasons(db)).find(s => s.id === season_)!, { through, today }))! },
    /** The run of one day. */
    async run(through: string, season_ = season, beforeAward?: () => Promise<void>) { return settleClass(db, await w.context(through, season_), { beforeAward }) },
    async attend(date: string, who: Record<string, string>) {
      for (const [id, status] of Object.entries(who)) await db.query(`insert into classroom_non_bell_attendance(classroom_id, instructional_date, student_id, status, updated_by) values ($1,$2,$3,$4,$5)
        on conflict (classroom_id, instructional_date, student_id) do update set status = excluded.status`, [room.id, date, id, status, teacher.id])
    },
    async earned(student: string) {
      return (await db.query('select achievement_id from achievements_earned where student_id = $1 order by 1', [student])).map(r => (r.achievement_id as string).replace(/^ach-ch-[0-9a-f]{8}-/, 'ch-'))
    },
  }
  return w
}
/** The badges this sprint is about, without the ones the game already awards by itself. */
export const ours = (list: string[]) => list.filter(id => id.startsWith('ch-') || id.startsWith('ach-bell-') || ['ach-tutorial-wasnt-optional', 'ach-great-question', 'ach-helpful-crawler', 'ach-focused-like-a-laser', 'ach-keyboard-gladiator', 'ach-home-row-hero', 'ach-mini-challenge-master'].includes(id))
