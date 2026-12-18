import Link from 'next/link'
import { SUBJECTS, PROGRESS, ASSISTANCE, longDate } from '@/lib/east-time/core'
import { EastTimeForm } from '../form'
import { StudentShell, ReportDate } from '../student-shell'

export const metadata = { title: 'East Time Student Preview', robots: { index: false, follow: false } }

// Uses the same form and theme as the real student portal, in local-only demonstration mode.
export default function EastTimeStudentDemo() {
  return (
    <StudentShell teamName="Team Stanford" studentName="Adrian B." demo controls={<Link className="etg-signin" href="/east-time/demo">Teacher preview</Link>}>
      <p className="notice warn" role="note"><strong>Preview only.</strong> Try the same report form students see. Nothing is uploaded, saved, or sent.</p>
      <ReportDate date={longDate('2026-12-18')} deadline="15:30" demo/>
      <EastTimeForm subjects={SUBJECTS} progress={PROGRESS} assistance={ASSISTANCE} demo />
    </StudentShell>
  )
}
