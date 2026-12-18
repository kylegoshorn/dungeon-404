'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import type { ReportRow } from '@/lib/east-time/core'
import { DEMO_DATES, DEMO_TEAM, DEMO_MEMBERS, demoDay, demoHistory } from '@/lib/east-time/demo-data'
import { STUDENT_STATUS, studentStatus, type StudentStatus } from '@/lib/east-time/report-status'

type Filters = { date?: string; q?: string; subject?: string; progress?: string; student?: string }
type DateKey = (typeof DEMO_DATES)[number]
const SUBJECTS = ['Math','English/Language Arts','Science','Social Studies','Other']
const PROGRESS = ['Completed my work','Made progress','Attempted my work but got stuck','Did not complete work','Already caught up']
const abbreviate = (subject: string) => subject === 'English/Language Arts' ? 'ELA' : subject === 'Social Studies' ? 'Social Studies' : subject
const dateLabel = (date: string) => new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'UTC'})
const timeLabel = (time: string) => new Date(time).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/Indiana/Indianapolis'})
const statusKeys = Object.keys(STUDENT_STATUS) as StudentStatus[]

function Avatar({status}: {status: StudentStatus}) {
  return <span className="etg-avatar" data-status={status} aria-hidden="true"><span className="etg-avatar-head"/><span className="etg-avatar-body"/><span className="etg-stamp">{STUDENT_STATUS[status].glyph}</span></span>
}
function Status({status}: {status:StudentStatus}) {
  return <span className="etg-status" data-status={status}><span aria-hidden="true">{STUDENT_STATUS[status].glyph}</span>{STUDENT_STATUS[status].label}</span>
}
function ReportDetails({r}: {r:ReportRow}) {
  return <div className="etg-report-details">
    <div className="etg-submitted-line"><Status status={studentStatus(r)}/><span>Submitted {timeLabel(r.submitted_at)} ET</span></div>
    <div className="etg-report-subjects">{r.subjects.map(s=><span key={s}>{s}</span>)}</div>
    <dl className="etg-report-fields">
      <div><dt>Assignments</dt><dd>{r.assignments}</dd></div>
      <div><dt>What I accomplished</dt><dd>{r.accomplishments}</dd></div>
      <div><dt>Progress</dt><dd>{r.progress}</dd></div>
      <div><dt>Assistance</dt><dd>{r.assistance}</dd></div>
      <div className="etg-remaining"><dt>Work remaining</dt><dd>{r.remaining}</dd></div>
    </dl>
  </div>
}

export function StudentOverview({initial}: {initial:Filters}) {
  const [date,setDate] = useState<DateKey>(DEMO_DATES.find(d=>d===initial.date)??DEMO_DATES[0])
  const [q,setQ] = useState(initial.q?.slice(0,40)??'')
  const [subject,setSubject] = useState(SUBJECTS.includes(initial.subject??'')?initial.subject!:'')
  const [progress,setProgress] = useState(PROGRESS.includes(initial.progress??'')?initial.progress!:'')
  const [status,setStatus] = useState<StudentStatus|'all'|'attention'>('all')
  const [selected,setSelected] = useState<string|null>(DEMO_MEMBERS.some(m=>m.user_id===initial.student)?initial.student!:null)
  const [history,setHistory] = useState(!!initial.student)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const day = demoDay(date)
  const byStudent = new Map(day.reports.map(r=>[r.user_id,r]))
  const students = DEMO_MEMBERS.map(m=>({...m,report:byStudent.get(m.user_id),status:studentStatus(byStudent.get(m.user_id))}))
  const attention = students.filter(s=>s.status==='help'||s.status==='incomplete').length
  const matches = students.filter(s=>(!q.trim()||(s.first_name+' '+s.last_initial).toLowerCase().includes(q.trim().toLowerCase()))&&
    (!subject||s.report?.subjects.includes(subject))&&(!progress||s.report?.progress===progress)&&
    (status==='all'||status===s.status||(status==='attention'&&(s.status==='help'||s.status==='incomplete'))))
  const current = students.find(s=>s.user_id===selected)
  const historyRows = current?demoHistory(current.user_id):[]
  useEffect(()=>{
    const dialog=dialogRef.current
    if (selected && dialog && !dialog.open) dialog.showModal()
    if (!selected && dialog?.open) dialog.close()
  },[selected])
  const clear = ()=>{setQ('');setSubject('');setProgress('');setStatus('all')}
  function openStudent(id:string){setHistory(false);setSelected(id)}
  function closeStudent(){dialogRef.current?.close();setSelected(null)}

  return <main id="main" className="etg-shell">
    <div className="etg-header">
      <div className="etg-header-inner">
        <div className="etg-brand"><img src="/images/east-time/team-stanford.webp" alt="" width="46" height="60"/><div><div className="etg-kicker">East Time · Staff portal</div><h1>{DEMO_TEAM}</h1></div></div>
        <div className="etg-header-right"><span className="etg-demo">Demo · fictional students</span><Link href="/east-time/student-demo" className="etg-signin">Student preview</Link><Link href="/east-time/portal" className="etg-signin">Staff sign-in</Link></div>
      </div>
    </div>
    <div className="etg-content">
      <div className="etg-heading"><div><h2>Class overview</h2><p>{dateLabel(date)} · Select a student to view their report.</p></div><label className="etg-date-label">Report date<select value={date} onChange={e=>{setDate(e.target.value as DateKey)}}>{DEMO_DATES.map(d=><option key={d} value={d}>{dateLabel(d)}</option>)}</select></label></div>
      <div className="etg-metrics">
        <button className="etg-metric" data-variant="roster" onClick={clear} aria-pressed={status==='all'&&!q&&!subject&&!progress}><span>Class roster</span><strong>{day.enrolled}</strong><small>All students</small></button>
        <div className="etg-metric" data-variant="submitted"><span>Submitted</span><strong>{day.submitted}<small> / {day.enrolled}</small></strong><div className="etg-meter" role="progressbar" aria-label="Reports submitted" aria-valuenow={day.submitted} aria-valuemax={day.enrolled}><span style={{width:(100*day.submitted/day.enrolled)+'%'}}/></div></div>
        <button className="etg-metric" data-variant="missing" aria-pressed={status==='missing'} onClick={()=>{clear();setStatus(status==='missing'?'all':'missing')}}><span>No report</span><strong>{day.missing.length}</strong><small>View missing</small></button>
        <button className="etg-metric" data-variant="attention" aria-pressed={status==='attention'} onClick={()=>{clear();setStatus(status==='attention'?'all':'attention')}}><span>Needs attention</span><strong>{attention}</strong><small>View submitted concerns</small></button>
      </div>
      <div className="etg-filter">
        <label>Search students<input type="search" value={q} onChange={e=>setQ(e.target.value.slice(0,40))} placeholder="Name…"/></label>
        <label>Subject<select value={subject} onChange={e=>setSubject(e.target.value)}><option value="">All subjects</option>{SUBJECTS.map(s=><option key={s} value={s}>{s}</option>)}</select></label>
        <label>Progress<select value={progress} onChange={e=>setProgress(e.target.value)}><option value="">All progress</option>{PROGRESS.map(p=><option key={p} value={p}>{p}</option>)}</select></label>
        <label>Status<select value={status} onChange={e=>setStatus(e.target.value as StudentStatus|'all'|'attention')}><option value="all">All statuses</option>{statusKeys.map(k=><option key={k} value={k}>{STUDENT_STATUS[k].label}</option>)}<option value="attention">Needs attention</option></select></label>
        <button className="etg-clear" onClick={clear}>Reset</button>
      </div>
      <div className="etg-grid-top"><div className="etg-grid-count" aria-live="polite"><strong>{matches.length}</strong> of {day.enrolled} students</div><div className="etg-legend">{statusKeys.map(k=><button type="button" key={k} className="etg-legend-btn" onClick={()=>{clear();setStatus(status===k?'all':k)}} aria-pressed={status===k}><span data-status={k}/>{STUDENT_STATUS[k].label}</button>)}</div></div>
      {matches.length?<div className="etg-student-grid" aria-label="Student report overview">
        {matches.map(s=><button key={s.user_id} type="button" className="etg-student" data-status={s.status} onClick={()=>openStudent(s.user_id)} aria-label={s.first_name+' '+s.last_initial+'. — '+STUDENT_STATUS[s.status].label+'; open report'}>
          <Avatar status={s.status}/>
          <strong className="etg-name">{s.first_name} {s.last_initial}.</strong>
          <span className="etg-subject">{s.report?s.report.subjects.map(abbreviate).join(' · '):'Awaiting report'}</span>
          <Status status={s.status}/>
        </button>)}
      </div>:<div className="etg-empty">No students match these filters. <button onClick={clear}>Reset filters</button></div>}
      <p className="etg-footer">Student reports are self-reported. A missing report is not an attendance record or a grade.</p>
    </div>
    <dialog className="etg-dialog" ref={dialogRef} onClose={()=>setSelected(null)} onClick={e=>{if(e.target===e.currentTarget)closeStudent()}} aria-labelledby="etg-dialog-title">
      {current&&<div className="etg-dialog-inner">
        <div className="etg-dialog-top"><Avatar status={current.status}/><div><p>East Time · {history?'Previous reports':dateLabel(date)}</p><h2 id="etg-dialog-title">{current.first_name} {current.last_initial}.</h2></div><button autoFocus onClick={closeStudent} className="etg-close" aria-label="Close report">✕</button></div>
        <div className="etg-tabs"><button type="button" aria-pressed={!history} onClick={()=>setHistory(false)}>Today's report</button><button type="button" aria-pressed={history} onClick={()=>setHistory(true)}>Previous reports ({historyRows.length})</button></div>
        {history?<div className="etg-history">{historyRows.length?historyRows.map(r=><details key={r.id} open={r.report_date===date}><summary>{dateLabel(r.report_date)} <Status status={studentStatus(r)}/></summary><ReportDetails r={r}/></details>):<p>No previous reports.</p>}</div>:current.report?<ReportDetails r={current.report}/>:<div className="etg-missing-detail"><span className="etg-missing-icon" aria-hidden="true">—</span><h3>No report submitted</h3><p>{current.first_name} has not submitted an East Time report for this date. This does not mean they were absent or did no work.</p><button className="etg-clear" onClick={()=>setHistory(true)}>View previous reports</button></div>}
      </div>}
    </dialog>
  </main>
}
