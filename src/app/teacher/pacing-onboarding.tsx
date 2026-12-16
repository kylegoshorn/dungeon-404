import Link from 'next/link'
import type { PacingSetup } from '@/lib/curriculum/setup'

/** "Upload your pacing guide to get started": the five setup steps, each linking to the existing tool. */
export function PacingOnboarding({ setup, c }: { setup: PacingSetup; c?: string }) {
  const q = c ? `?c=${c}` : ''
  const steps: [string, string, boolean][] = [
    ['Upload your pacing workbook', '/teacher/curriculum', setup.uploaded],
    ['Review the detected curriculum', '/teacher/curriculum', setup.applied],
    ['Apply the grades you teach', '/teacher/curriculum', setup.applied],
    ['Create a pacing plan for each class period', '/teacher/pacing' + (setup.missing[0] ? `?c=${setup.missing[0].id}` : q.slice(0)), setup.applied && setup.missing.length === 0],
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
      {setup.applied && <div className="stack" aria-label="Class pacing plans">
        <p><strong>{setup.planned} of {setup.classes}</strong> class periods configured · <strong>{setup.missing.length}</strong> still need a pacing plan.</p>
        {setup.missing.length > 0 && <ul className="onboard-missing">{setup.missing.map(m => <li key={m.id}><Link href={`/teacher/pacing?c=${m.id}`}>Create {m.name}’s pacing plan →</Link></li>)}</ul>}
      </div>}
    </section>
  )
}

/** Shown on a class that already has its plan while other class periods still need one: setup is not finished yet. */
export function PacingSetupReminder({ setup }: { setup: PacingSetup }) {
  if (!setup.applied || setup.complete || !setup.missing.length) return null
  return <aside className="notice onboard-reminder" aria-label="Pacing setup not finished">
    <strong>Pacing setup: {setup.planned} of {setup.classes} class periods configured.</strong>{' '}
    Still needs a plan: {setup.missing.map((m, i) => <span key={m.id}>{i ? ', ' : ''}<Link href={`/teacher/pacing?c=${m.id}`}>{m.name}</Link></span>)}.
  </aside>
}
