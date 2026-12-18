import Link from 'next/link'
import { SUBJECTS, PROGRESS, ASSISTANCE, longDate } from '@/lib/east-time/core'
import { EastTimeForm } from '../form'
import '../east-time.css'

export const metadata = { title: 'East Time Student Preview', robots: { index: false, follow: false } }

// Uses the same form as the real student portal, in local-only demonstration mode.
export default function EastTimeStudentDemo() {
  return (
    <main className="et-main stack" id="main">
      <p className="notice warn" role="note"><strong>STUDENT PREVIEW · Fictional student</strong> — Try the same report form students see. Nothing is uploaded, saved, or sent.</p>
      <header className="et-head">
        <div><p className="dim">East Time</p><h1>Adrian B. · Team Stanford</h1></div>
        <Link className="btn sm ghost" href="/east-time/demo">Teacher preview</Link>
      </header>
      <p><strong>{longDate('2026-12-18')}</strong> · Report due by 15:30 (sample)</p>
      <EastTimeForm subjects={SUBJECTS} progress={PROGRESS} assistance={ASSISTANCE} demo />
    </main>
  )
}
