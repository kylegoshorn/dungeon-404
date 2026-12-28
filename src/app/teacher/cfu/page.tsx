import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, teacherScope } from '@/lib/teacher-data'
import { chooseClass } from '@/lib/classroom/class-choice'
import { gradeLabel, periodLabel } from '@/lib/scope'
import { WorkspaceHead, Help } from '../workspace-ui'
import { WORLD_GROUPS, TEACHER_NAME, STUDENT_NAME, teachingPoint, questionLabel, isUuid, type TeacherNotes, type BankKind, type Variant } from '@/lib/cfu/model'
import { ensureCurriculum } from '@/lib/cfu/curriculum'
import { checkNotes } from '@/lib/cfu/cancel'
import { schoolDate } from '@/lib/season/calendar'
import { lessons as listLessons, lessonQuestions, currentActivity, history } from '@/lib/cfu/server'
import { BankQuestion, LaunchSet, AdhocForm, LivePanel, CfuScopePicker, LessonPicker, OpenProjector, type BankRow } from './client'
import { TimerPresets } from './countdown'
import './cfu.css'

export const metadata = { title: TEACHER_NAME }
const GRADE_NUMBER: Record<string, number> = { '6th': 6, '7th': 7, '8th': 8 }

export default async function CfuPage({ searchParams }: { searchParams: Promise<{ c?: string; auto?: string; grade?: string; g?: string; l?: string; q?: string; archived?: string; tab?: string }> }) {
  const user = await requireStaff()
  const sp = await searchParams
  const db = await getDb()
  await ensureCurriculum(db)
  const classes = await staffClassrooms(db, user)
  // Grade-first: the question library is browsed for a whole grade; launching a live check needs one class period.
  // Phase G: with no class or grade in the URL, CFU picks the scheduled class (and its grade) automatically. The
  // choice is pinned (?auto=1) so an open CFU page never moves to another class by itself; the teacher can change
  // the grade or class at any time (manual override) and return to automatic.
  const automatic = (!sp.c && !sp.grade) || (sp.auto === '1' && !!sp.c)
  const choice = automatic ? await chooseClass(db, classes, sp, async () => null) : null
  const effective = choice?.cls && choice.mode === 'auto' ? { ...sp, c: String(choice.cls.id), grade: undefined } : sp
  const mode: 'auto' | 'manual' | 'fallback' = choice?.cls && choice.mode === 'auto' ? 'auto' : automatic && !sp.c ? 'fallback' : 'manual'
  const scope = await teacherScope(classes, effective)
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
  const notes = new Map(cls && past.length ? (await checkNotes(db, [cls.id], schoolDate(new Date(past.at(-1)!.created_at)))).map(n => [n.check, n]) : []), noteOf = (h: { id: string; objective_set_id: string | null }) => notes.get(h.objective_set_id ?? h.id)
  const watching = isUuid(sp.q) && (past.some(h => h.id === sp.q)||active.includes(sp.q!)) ? sp.q! : active[0] ?? null
  const tabs=[['bank','Question Bank'],['live','Live Control'],['quick','Quick Check / Poll'],['history','History']] as const
  const tab=tabs.some(([key])=>key===sp.tab)?sp.tab!:sp.q?'live':'bank'
  // The most recent single launch per saved question, including archived launches.
  // Recover results after refresh or switching away from a lesson; scope to this period.
  const recent = cls && lesson && tab==='bank' ? await db.query<{id:string;cfu_question_id:string;status:string}>(`
    select distinct on (cfu_question_id) id,cfu_question_id,status
    from live_questions where classroom_id=$1 and cfu_lesson_id=$2
      and cfu_question_id is not null and objective_set_id is null
    order by cfu_question_id,created_at desc,id desc`,[cls.id,lesson.id]) : []
  const [recentSet] = cls && lesson && tab==='bank' ? await db.query<{id:string;status:string}>(`
    select id,status from live_questions where classroom_id=$1 and cfu_lesson_id=$2
      and objective_set_id is not null
    order by created_at desc,coalesce(curriculum_order,0) asc,id desc limit 1`,[cls.id,lesson.id]) : []
  const latestByQuestion=new Map(recent.map(r=>[r.cfu_question_id,r]))
  const where: Record<string, string> = cls ? { c: cls.id, ...(mode === 'auto' ? { auto: '1' } : {}) } : { grade: scope.grade }
  const cid = cls?.id ?? ''
  const storageKey='d404.projector.v1:'+user.id
  const base = { ...where, g: group, ...(lesson ? { l: lesson.id } : {}), ...(showArchived ? { archived: '1' } : {}) }
  const href = (extra: Record<string, string>) => ({ pathname: '/teacher/cfu', query: { ...base, tab, ...extra } })

  return (
    <div className="stack ws cfu">
      <WorkspaceHead title="Check for Understanding" scope={cls ? `${gradeLabel(scope.grade)} · ${periodLabel(cls)}` : `${gradeLabel(scope.grade)} question library`}><OpenProjector storageKey={storageKey}/></WorkspaceHead>
      <TimerPresets/>
      <nav className="cfu-tabs" aria-label="CFU workspace">{tabs.map(([key,label])=><Link key={key} href={href({tab:key})} aria-current={tab===key?'page':undefined}><span>{label}</span>{key==='live'&&active.length>0&&<span className="cfu-live-dot" aria-label="Activity available"/>}</Link>)}</nav>
      <CfuScopePicker mode={mode} pinned={sp.auto === '1' && !!sp.c} activeCount={active.length} auto={choice?.auto.row ? { id: String(choice.auto.row.id), label: String(choice.auto.row.name), state: choice.auto.state, start: choice.auto.start, end: choice.auto.end } : { id: null, label: null, state: choice?.auto.state ?? 'none', start: null, end: null }} changed={!!choice?.changed} grade={scope.grade} grades={scope.grades} period={cid} periods={scope.gradeClasses.map(k=>({id:k.id,label:periodLabel(k)}))} tab={tab} group={group} lessonId={lesson?.id??''} showArchived={showArchived}/>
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
          <LessonPicker auto={mode === 'auto'} key={scope.grade+'-'+group+'-'+(lesson?.id??'')} value={lesson?.id??''} options={lessons.map(l=>({id:l.id,label:`L${l.lesson_number} (${String(l.pacing_day).startsWith('Day')?'':'Day '}${l.pacing_day}) — ${l.lesson_title}${l.archived?' [archived]':''}`}))} classroomId={cid} grade={scope.grade} group={group} showArchived={showArchived}/>
        )}
        <div id="question-bank"/>
        {lesson && (
          <div className="stack">
            <div className="cfu-lesson-summary"><span className="dim">{lesson.world} · Lesson {lesson.lesson_number} · {String(lesson.pacing_day).startsWith('Day')?'':'Day '}{lesson.pacing_day}</span><h3>{lesson.lesson_title}</h3><p>{lesson.learning_objective}</p><span className="chip">{questions.length} questions</span></div>
            <LaunchSet storageKey={storageKey} key={cid+':'+lesson.id} classroomId={cid} lessonId={lesson.id} lessonArchived={lesson.archived} latest={recentSet??null} />
            {questions.map(q => (
              <BankQuestion storageKey={storageKey} key={cid+':'+q.id} classroomId={cid} lessonId={lesson.id} row={q} latest={latestByQuestion.get(q.id)??null}
                label={questionLabel({ kind: q.kind as BankKind, question_order: q.question_order, variant: q.variant as Variant, teacher_notes: q.teacher_notes as TeacherNotes })}
                point={teachingPoint(q.teacher_notes as TeacherNotes, q.kind as BankKind)} />
            ))}
          </div>
        )}
      </section>}

      {tab==='quick'&&<section className="panel">
        <h2 className="panel-title">Quick Check / Poll</h2>
        {cls ? <AdhocForm storageKey={storageKey} key={cls.id} classroomId={cls.id} /> : <p className="muted">Choose a class period above to launch an ad-hoc check.</p>}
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
                <td><span className="chip">{h.status}</span>{noteOf(h as never)?.cancelled ? <span className="chip">cancelled</span> : noteOf(h as never)?.low ? <span className="chip warn">few answers</span> : null}</td>
                <td><Link className="btn xs ghost" href={href({ tab:'live',q: h.id })}>View</Link></td>
              </tr>))}
            </tbody>
          </table></div>
        )}
      </section>}
      {tab==='history'&&!cls&&<p className="panel muted">Choose a class period to view its history.</p>}
      <Help label="About CFU"><p>Students see this as “{STUDENT_NAME}”. Launch Q1–Q3 together as an objective set (90 s), a single saved question (30 s, reflection 60 s), or an ad-hoc Live Check / Live Poll. Timed saved objective checks automatically reveal when time expires. End early and reveal manually if needed. Reflections and polls retain their existing controls. Use the shared classroom projector from Display Control Center. Preview or launch switches that same screen to CFU; Return to classroom display restores the previous view. Expand a launched question to view its private data. Collapsing it does not end the checkpoint. Teaching points never leave this page.</p></Help>
    </div>
  )
}
