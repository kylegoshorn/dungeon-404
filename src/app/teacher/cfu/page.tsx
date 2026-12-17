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
import './cfu.css'

export const metadata = { title: TEACHER_NAME }
const GRADE_NUMBER: Record<string, number> = { '6th': 6, '7th': 7, '8th': 8 }

export default async function CfuPage({ searchParams }: { searchParams: Promise<{ c?: string; grade?: string; g?: string; l?: string; q?: string; archived?: string; tab?: string }> }) {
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
  const watching = isUuid(sp.q) && (past.some(h => h.id === sp.q)||active.includes(sp.q!)) ? sp.q! : active[0] ?? null
  const tabs=[['bank','Question Bank'],['live','Live Control'],['quick','Quick Check / Poll'],['history','History']] as const
  const tab=tabs.some(([key])=>key===sp.tab)?sp.tab!:sp.q?'live':active.length?'live':'bank'
  const where: Record<string, string> = cls ? { c: cls.id } : { grade: scope.grade }
  const cid = cls?.id ?? ''
  const base = { ...where, g: group, ...(lesson ? { l: lesson.id } : {}), ...(showArchived ? { archived: '1' } : {}) }
  const href = (extra: Record<string, string>) => ({ pathname: '/teacher/cfu', query: { ...base, tab, ...extra } })

  return (
    <div className="stack ws cfu">
      <WorkspaceHead title="Check for Understanding" scope={cls ? `${gradeLabel(scope.grade)} · ${periodLabel(cls)}` : `${gradeLabel(scope.grade)} question library`}>{cls&&<Link className="btn sm ghost" href={'/display/checkpoint?c='+cls.id} target="_blank" rel="noopener">Open projector ↗</Link>}</WorkspaceHead>
      <nav className="cfu-tabs" aria-label="CFU workspace">{tabs.map(([key,label])=><Link key={key} href={href({tab:key})} aria-current={tab===key?'page':undefined}><span>{label}</span>{key==='live'&&active.length>0&&<span className="cfu-live-dot" aria-label="Activity available"/>}</Link>)}</nav>
      {!cls && <section className="panel row wrap cfu-launch-in" aria-label="Choose a class period to launch">
        <span>Browse below. To launch a live check, choose a period:</span>
        {scope.gradeClasses.map(k => <Link key={k.id} className="btn sm primary" href={{ pathname: '/teacher/cfu', query: { c: k.id, g: group, tab, ...(lesson ? { l: lesson.id } : {}) } }}>{periodLabel(k)}</Link>)}
      </section>}
      {tab==='live' && (cls ? <section className="panel cfu-live-panel">
        <div className="row wrap"><h2 className="panel-title">Live control</h2><span className="spacer"/>{sp.q&&active.length>0&&<Link className="btn sm ghost" href={href({tab:'live',q:''})}>Return to current check</Link>}<Link className="btn sm ghost" href={href({tab:'bank'})}>Choose another question</Link></div>
        {watching ? <LivePanel key={watching} id={watching} /> : <div className="cfu-empty"><h3>Ready when you are.</h3><p>No check is running for {periodLabel(cls)}.</p><Link className="btn primary" href={href({tab:'bank'})}>Open question bank</Link></div>}
      </section>:<p className="panel muted">Choose a class period to view live responses.</p>)}
      {tab==='bank'&&<section className="panel cfu-bank">
        <h2 id="curriculum" className="panel-title">Curriculum bank · Grade {grade}</h2>
        <nav className="tabs row" aria-label="World group">
          {WORLD_GROUPS.map(w => <Link key={w} className={`btn sm ${w === group ? '' : 'ghost'}`} aria-current={w === group ? 'page' : undefined} href={{ pathname: '/teacher/cfu', query: { ...where, g: w, tab:'bank' } }}>{w}</Link>)}
          <span className="spacer" />
          <Link className="btn sm ghost" href={href({ archived: showArchived ? '' : '1' })}>{showArchived ? 'Hide archived' : 'Show archived'}</Link>
        </nav>
        {!lessons.length ? <p className="muted">No lessons in this world group.</p> : (
          <form className="row wrap cfu-lesson-picker" action="/teacher/cfu">
            {Object.entries(where).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}<input type="hidden" name="g" value={group} /><input type="hidden" name="tab" value="bank" />
            {showArchived && <input type="hidden" name="archived" value="1" />}
            <label>Lesson <select name="l" defaultValue={lesson?.id}>{lessons.map(l => <option key={l.id} value={l.id}>{`${l.world} · L${l.lesson_number} (Day ${l.pacing_day}) — ${l.lesson_title}${l.archived ? ' [archived]' : ''}`}</option>)}</select></label>
            <button className="btn sm">Open</button>
          </form>
        )}
        <div id="question-bank"/>
        {lesson && (
          <div className="stack">
            <div className="cfu-lesson-summary"><span className="dim">{lesson.world} · Lesson {lesson.lesson_number} · Day {lesson.pacing_day}</span><h3>{lesson.lesson_title}</h3><p>{lesson.learning_objective}</p><span className="chip">{questions.length} questions</span></div>
            <LaunchSet classroomId={cid} lessonId={lesson.id} lessonArchived={lesson.archived} />
            {questions.map(q => (
              <BankQuestion key={q.id} classroomId={cid} lessonId={lesson.id} row={q}
                label={questionLabel({ kind: q.kind as BankKind, question_order: q.question_order, variant: q.variant as Variant, teacher_notes: q.teacher_notes as TeacherNotes })}
                point={teachingPoint(q.teacher_notes as TeacherNotes, q.kind as BankKind)} />
            ))}
          </div>
        )}
      </section>}

      {tab==='quick'&&<section className="panel">
        <h2 className="panel-title">Quick Check / Poll</h2>
        {cls ? <AdhocForm classroomId={cls.id} /> : <p className="muted">Choose a class period above to launch an ad-hoc check.</p>}
      </section>}

      {tab==='history'&&cls && <section className="panel">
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
                <td><Link className="btn xs ghost" href={href({ tab:'live',q: h.id })}>View</Link></td>
              </tr>))}
            </tbody>
          </table></div>
        )}
      </section>}
      {tab==='history'&&!cls&&<p className="panel muted">Choose a class period to view its history.</p>}
      <Help label="About CFU"><p>Students see this as “{STUDENT_NAME}”. Launch Q1–Q3 together as an objective set (90 s), a single saved question (30 s, reflection 60 s), or an ad-hoc Live Check / Live Poll. Results are private until you end responses and reveal them. Teaching points never leave this page.</p></Help>
    </div>
  )
}
