import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, pickClass } from '@/lib/teacher-data'
import { ClassTabs } from '@/components/teacher/nav'
import { WORLD_GROUPS, TEACHER_NAME, STUDENT_NAME, teachingPoint, questionLabel, isUuid, type TeacherNotes, type BankKind, type Variant } from '@/lib/cfu/model'
import { ensureCurriculum } from '@/lib/cfu/curriculum'
import { lessons as listLessons, lessonQuestions, currentActivity, history } from '@/lib/cfu/server'
import { BankQuestion, LaunchSet, AdhocForm, LivePanel, type BankRow } from './client'

export const metadata = { title: TEACHER_NAME }
const GRADE_NUMBER: Record<string, number> = { '6th': 6, '7th': 7, '8th': 8 }

export default async function CfuPage({ searchParams }: { searchParams: Promise<{ c?: string; g?: string; l?: string; q?: string; archived?: string }> }) {
  const user = await requireStaff()
  const sp = await searchParams
  const db = await getDb()
  await ensureCurriculum(db)
  const classes = await staffClassrooms(db, user)
  const cls = pickClass(classes, sp.c)
  if (!cls) return <p>No classes.</p>
  const grade = GRADE_NUMBER[String(cls.grade)] ?? 8
  const group = (WORLD_GROUPS as readonly string[]).includes(sp.g ?? '') ? sp.g! : WORLD_GROUPS[0]
  const showArchived = sp.archived === '1'
  const lessons = await listLessons(db, grade, group, showArchived)
  const lesson = lessons.find(l => l.id === sp.l) ?? lessons[0]
  const questions = lesson ? (await lessonQuestions(db, lesson.id, showArchived)) as BankRow[] : []
  const active = await db.tx(t => currentActivity(t, cls.id))
  const past = await history(db, cls.id)
  const watching = isUuid(sp.q) && past.some(h => h.id === sp.q) ? sp.q! : active[0] ?? null
  const base = { c: cls.id, g: group, ...(lesson ? { l: lesson.id } : {}), ...(showArchived ? { archived: '1' } : {}) }
  const href = (extra: Record<string, string>) => ({ pathname: '/teacher/cfu', query: { ...base, ...extra } })

  return (
    <div className="stack">
      <div className="page-head"><div><div className="kicker">Teacher tool · students see this as “{STUDENT_NAME}”</div><h1>{TEACHER_NAME}</h1></div>
        <p className="muted" style={{ maxWidth: 560 }}>OASIS curriculum bank (Grades 6–8). Launch Q1–Q3 together as an objective set (90 s), a single saved question (30 s, reflection 60 s), or an ad-hoc Live Check / Live Poll. Results are private until you end responses and reveal them. Teaching points never leave this page.</p></div>
      <ClassTabs classes={classes as never} current={cls.id} base="/teacher/cfu" />

      <section className="panel private">
        <h2 className="panel-title">Live control</h2>
        {watching ? <LivePanel key={watching} id={watching} /> : <p className="muted">Nothing is live for {String(cls.name)}. Launch a question below.</p>}
      </section>

      <section className="panel">
        <h2 className="panel-title">Curriculum bank · Grade {grade}</h2>
        <nav className="tabs row" aria-label="World group">
          {WORLD_GROUPS.map(w => <Link key={w} className={`btn sm ${w === group ? '' : 'ghost'}`} aria-current={w === group ? 'page' : undefined} href={{ pathname: '/teacher/cfu', query: { c: cls.id, g: w } }}>{w}</Link>)}
          <span className="spacer" />
          <Link className="btn sm ghost" href={href({ archived: showArchived ? '' : '1' })}>{showArchived ? 'Hide archived' : 'Show archived'}</Link>
        </nav>
        {!lessons.length ? <p className="muted">No lessons in this world group.</p> : (
          <form className="row" action="/teacher/cfu">
            <input type="hidden" name="c" value={cls.id} /><input type="hidden" name="g" value={group} />
            {showArchived && <input type="hidden" name="archived" value="1" />}
            <label>Lesson <select name="l" defaultValue={lesson?.id}>{lessons.map(l => <option key={l.id} value={l.id}>{`${l.world} · L${l.lesson_number} (Day ${l.pacing_day}) — ${l.lesson_title}${l.archived ? ' [archived]' : ''}`}</option>)}</select></label>
            <button className="btn sm">Open</button>
          </form>
        )}
        {lesson && (
          <div className="stack">
            <div><h3>{lesson.lesson_title}</h3><p><strong>Objective:</strong> {lesson.learning_objective}</p><p className="dim">{lesson.world} · Lesson {lesson.lesson_number} · Pacing day {lesson.pacing_day}</p></div>
            <LaunchSet classroomId={cls.id} lessonId={lesson.id} lessonArchived={lesson.archived} />
            {questions.map(q => (
              <BankQuestion key={q.id} classroomId={cls.id} lessonId={lesson.id} row={q}
                label={questionLabel({ kind: q.kind as BankKind, question_order: q.question_order, variant: q.variant as Variant, teacher_notes: q.teacher_notes as TeacherNotes })}
                point={teachingPoint(q.teacher_notes as TeacherNotes, q.kind as BankKind)} />
            ))}
          </div>
        )}
      </section>

      <section className="panel">
        <h2 className="panel-title">Ad-hoc Live Check / Live Poll</h2>
        <AdhocForm classroomId={cls.id} />
      </section>

      <section className="panel">
        <h2 className="panel-title">History (this class)</h2>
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
      </section>
    </div>
  )
}
