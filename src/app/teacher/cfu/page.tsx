import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, teacherScope } from '@/lib/teacher-data'
import { gradeLabel, periodLabel } from '@/lib/scope'
import { WorkspaceHead, Help } from '../workspace-ui'
import { WORLD_GROUPS, TEACHER_NAME, STUDENT_NAME, teachingPoint, questionLabel, isUuid, type TeacherNotes, type BankKind, type Variant } from '@/lib/cfu/model'
import { ensureCurriculum } from '@/lib/cfu/curriculum'
import { lessons as listLessons, lessonQuestions, currentActivity, history } from '@/lib/cfu/server'
import { BankQuestion, LaunchSet, AdhocForm, LivePanel, type BankRow } from './client'

export const metadata = { title: TEACHER_NAME }
const GRADE_NUMBER: Record<string, number> = { '6th': 6, '7th': 7, '8th': 8 }

export default async function CfuPage({ searchParams }: { searchParams: Promise<{ c?: string; grade?: string; g?: string; l?: string; q?: string; archived?: string }> }) {
  const user = await requireStaff()
  const sp = await searchParams
  const db = await getDb()
  await ensureCurriculum(db)
  const classes = await staffClassrooms(db, user)
  // Grade-first: the question library is browsed for a whole grade; launching a live check needs one class period.
  const scope = await teacherScope(classes, sp)
  if (!scope) return <p>No classes.</p>
  const cls = scope.all && scope.gradeClasses.length > 1 ? null : scope.cls
  const grade = GRADE_NUMBER[scope.grade] ?? 8
  const group = (WORLD_GROUPS as readonly string[]).includes(sp.g ?? '') ? sp.g! : WORLD_GROUPS[0]
  const showArchived = sp.archived === '1'
  const lessons = await listLessons(db, grade, group, showArchived)
  const lesson = lessons.find(l => l.id === sp.l) ?? lessons[0]
  const questions = lesson ? (await lessonQuestions(db, lesson.id, showArchived)) as BankRow[] : []
  const active = cls ? await db.tx(t => currentActivity(t, cls.id)) : []
  const past = cls ? await history(db, cls.id) : []
  const watching = isUuid(sp.q) && past.some(h => h.id === sp.q) ? sp.q! : active[0] ?? null
  const where: Record<string, string> = cls ? { c: cls.id } : { grade: scope.grade }
  const cid = cls?.id ?? ''
  const base = { ...where, g: group, ...(lesson ? { l: lesson.id } : {}), ...(showArchived ? { archived: '1' } : {}) }
  const href = (extra: Record<string, string>) => ({ pathname: '/teacher/cfu', query: { ...base, ...extra } })

  return (
    <div className="stack ws cfu">
      <WorkspaceHead title="CFU" scope={cls ? `${gradeLabel(scope.grade)} · ${periodLabel(cls)}` : `${gradeLabel(scope.grade)} question library`} />
      {!cls && <section className="panel row wrap cfu-launch-in" aria-label="Choose a class period to launch">
        <span>Browse below. To launch a live check, choose a period:</span>
        {scope.gradeClasses.map(k => <Link key={k.id} className="btn sm primary" href={{ pathname: '/teacher/cfu', query: { c: k.id, g: group, ...(lesson ? { l: lesson.id } : {}) } }}>{periodLabel(k)}</Link>)}
      </section>}
      {cls && <section className="panel private">
        <h2 className="panel-title">Live control</h2>
        {watching ? <LivePanel key={watching} id={watching} /> : <p className="muted">Nothing is live for {periodLabel(cls)}. Launch a question below.</p>}
      </section>}
      <section className="panel">
        <h2 id="curriculum" className="panel-title">Curriculum bank · Grade {grade}</h2>
        <nav className="tabs row" aria-label="World group">
          {WORLD_GROUPS.map(w => <Link key={w} className={`btn sm ${w === group ? '' : 'ghost'}`} aria-current={w === group ? 'page' : undefined} href={{ pathname: '/teacher/cfu', query: { ...where, g: w } }}>{w}</Link>)}
          <span className="spacer" />
          <Link className="btn sm ghost" href={href({ archived: showArchived ? '' : '1' })}>{showArchived ? 'Hide archived' : 'Show archived'}</Link>
        </nav>
        {!lessons.length ? <p className="muted">No lessons in this world group.</p> : (
          <form className="row" action="/teacher/cfu">
            {Object.entries(where).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}<input type="hidden" name="g" value={group} />
            {showArchived && <input type="hidden" name="archived" value="1" />}
            <label>Lesson <select name="l" defaultValue={lesson?.id}>{lessons.map(l => <option key={l.id} value={l.id}>{`${l.world} · L${l.lesson_number} (Day ${l.pacing_day}) — ${l.lesson_title}${l.archived ? ' [archived]' : ''}`}</option>)}</select></label>
            <button className="btn sm">Open</button>
          </form>
        )}
        <div id="question-bank"/>
        {lesson && (
          <div className="stack">
            <div><h3>{lesson.lesson_title}</h3><p><strong>Objective:</strong> {lesson.learning_objective}</p><p className="dim">{lesson.world} · Lesson {lesson.lesson_number} · Pacing day {lesson.pacing_day}</p></div>
            <LaunchSet classroomId={cid} lessonId={lesson.id} lessonArchived={lesson.archived} />
            {questions.map(q => (
              <BankQuestion key={q.id} classroomId={cid} lessonId={lesson.id} row={q}
                label={questionLabel({ kind: q.kind as BankKind, question_order: q.question_order, variant: q.variant as Variant, teacher_notes: q.teacher_notes as TeacherNotes })}
                point={teachingPoint(q.teacher_notes as TeacherNotes, q.kind as BankKind)} />
            ))}
          </div>
        )}
      </section>

      <section className="panel">
        <h2 className="panel-title">Ad-hoc Live Check / Live Poll</h2>
        {cls ? <AdhocForm classroomId={cls.id} /> : <p className="muted">Choose a class period above to launch an ad-hoc check.</p>}
      </section>

      {cls && <section className="panel">
        <h2 id="history" className="panel-title">History (this class)</h2>
        {!past.length ? <p className="muted">No checks yet.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>When</th><th>Question</th><th>Type</th><th>Responded</th><th>Status</th><th></th></tr></thead>
            <tbody>{past.map(h => (
              <tr key={h.id} aria-current={h.id === watching ? 'true' : undefined}>
                <td className="mono">{new Date(h.created_at).toLocaleString()}</td>
                <td>{h.lesson_title ? <span className="dim">{h.lesson_title}{h.curriculum_order ? ` · Q${h.curriculum_order}` : ''} — </span> : null}{String(h.question).slice(0, 120)}</td>
                <td>{h.mode === 'poll' ? 'Poll' : 'Check'} · {h.kind}</td>
                <td className="mono">{h.responded}/{h.expected}{h.round > 1 ? ` (round ${h.round})` : ''}</td>
                <td><span className="chip">{h.status}</span></td>
                <td><Link className="btn xs ghost" href={href({ q: h.id })}>View</Link></td>
              </tr>))}
            </tbody>
          </table></div>
        )}
      </section>}
      <Help label="About CFU"><p>Students see this as “{STUDENT_NAME}”. Launch Q1–Q3 together as an objective set (90 s), a single saved question (30 s, reflection 60 s), or an ad-hoc Live Check / Live Poll. Results are private until you end responses and reveal them. Teaching points never leave this page.</p></Help>
    </div>
  )
}
