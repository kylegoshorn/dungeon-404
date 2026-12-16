import { formatSchoolTime, type ReportRow } from '@/lib/east-time/core'

/** One student's East Time report, collapsed to a single summary line until opened. Shared by the team portal and the teacher workspace. */
export function Report({ r, open }: { r: ReportRow; open?: boolean }) {
  return (
    <details className="et-report panel" open={open}>
      <summary><strong>{r.first_name} {r.last_initial}.</strong> · {r.subjects.join(', ')} · <em>{r.progress}</em> · <span className="dim">submitted {formatSchoolTime(r.submitted_at)}</span></summary>
      <dl className="et-review">
        <dt>Subjects</dt><dd>{r.subjects.join(', ')}</dd>
        <dt>Assignments</dt><dd className="et-pre">{r.assignments}</dd>
        <dt>Accomplishments</dt><dd className="et-pre">{r.accomplishments}</dd>
        <dt>Progress</dt><dd>{r.progress}</dd>
        <dt>Needed assistance?</dt><dd>{r.needed_assistance ? 'Yes' : 'No'}</dd>
        <dt>Requested and received?</dt><dd>{r.assistance}</dd>
        <dt>Work remaining</dt><dd className="et-pre">{r.remaining}</dd>
        <dt>Server timestamp</dt><dd>{formatSchoolTime(r.submitted_at)} (Indianapolis time)</dd>
      </dl>
    </details>
  )
}
