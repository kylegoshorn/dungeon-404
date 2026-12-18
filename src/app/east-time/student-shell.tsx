import type { ReactNode } from 'react'
import { defaultEastLogo } from '@/lib/east-time/display-model'
import './demo/overview.css'
import './east-time.css'
import './student-theme.css'

export function StudentShell({teamName,studentName,controls,children,demo=false}:{
  teamName?:string;studentName?:string;controls:ReactNode;children:ReactNode;demo?:boolean
}) {
  const logo=defaultEastLogo(teamName)
  return <main className="etg-shell ets-shell" id="main">
    <header className="etg-header">
      <div className="etg-header-inner">
        <div className="etg-brand">
          {logo?<img src={logo} alt="" width="46" height="60"/>:<span className="ets-et-mark" aria-hidden="true">ET</span>}
          <div><div className="etg-kicker">East Time · Student portal</div><h1>{teamName??'East Time'}</h1></div>
        </div>
        <div className="etg-header-right">{demo&&<span className="etg-demo">Demo · fictional student</span>}{controls}</div>
      </div>
    </header>
    <div className="etg-content ets-content">
      <div className="ets-student-heading">
        <div><p>Daily reflection</p><h2>{studentName?studentName+' · East Time report':'East Time report'}</h2></div>
      </div>
      {children}
    </div>
  </main>
}

export function ReportDate({date,deadline,demo=false}:{date:string;deadline:string;demo?:boolean}) {
  const [hours,minutes] = deadline.split(':').map(Number)
  const time = Number.isFinite(hours)&&Number.isFinite(minutes)?`${hours%12||12}:${String(minutes).padStart(2,'0')} ${hours>=12?'PM':'AM'}`:deadline
  return <div className="ets-date-bar"><div><span>Report date</span><strong>{date}</strong></div><div><span>Due by {demo?'(sample)':''}</span><strong>{time}</strong></div></div>
}
