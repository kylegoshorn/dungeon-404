import Link from 'next/link'
import type { PacingSetup } from '@/lib/curriculum/setup'

/** "Upload your pacing guide to get started": the five setup steps, each linking to the existing tool. */
export function PacingOnboarding({ setup, c }: { setup: PacingSetup; c?: string }) {
  const q = c ? `?c=${c}` : ''
  const steps: [string, string, boolean][] = [
    ['Upload your pacing workbook', '/teacher/curriculum', setup.uploaded],
    ['Review the detected curriculum', '/teacher/curriculum', setup.applied],
    ['Apply the grades you teach', '/teacher/curriculum', setup.applied],
    ['Create a pacing plan for each class period', '/teacher/pacing' + q, setup.planned > 0],
    ['Open Today’s Classroom', '/teacher' + q, setup.complete],
  ]
  const next = steps.findIndex(([, , done]) => !done)
  return (
    <section className="panel stack onboard" aria-label="Pacing guide setup">
      <h2>{setup.applied ? 'Finish setting up class pacing' : 'Upload your pacing guide to get started'}</h2>
      <p className="muted">Today’s Classroom suggests the right lesson for each class and day once your pacing guide is applied. Each class period keeps its own pace.</p>
      <ol className="onboard-steps">
        {steps.map(([label, href, done], i) => (
          <li key={label}>{done ? <>✓ {label}</> : i === next ? <Link href={href}><strong>{label}</strong></Link> : label}</li>
        ))}
      </ol>
      {next >= 0 && <div className="row"><Link className="btn primary" href={steps[next][1]}>{steps[next][0]}</Link></div>}
      {setup.planned > 0 && setup.planned < setup.classes && <p className="small muted">{setup.planned} of {setup.classes} class periods have a pacing plan.</p>}
    </section>
  )
}
