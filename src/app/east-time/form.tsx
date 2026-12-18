'use client'
import { useActionState, useState } from 'react'
import { submitEastTimeReport, type EtState } from '@/app/actions/east-time'

type Props = { subjects: readonly string[]; progress: readonly string[]; assistance: readonly string[]; demo?: boolean }
type Draft = { subjects: string[]; assignments: string; accomplishments: string; progress: string; neededAssistance: string; assistance: string; remaining: string }
const EMPTY: Draft = { subjects: [], assignments: '', accomplishments: '', progress: '', neededAssistance: '', assistance: '', remaining: '' }

// Local-only preview: never invokes a server action or writes report data.
async function previewSubmission(_previous: EtState, _form: FormData): Promise<EtState> {
  return { ok: 'Demo complete! In the real student portal, your report would now be final. Nothing was saved or sent.' }
}

export function EastTimeForm({ subjects, progress, assistance, demo = false }: Props) {
  const [d, setD] = useState<Draft>(EMPTY)
  const [review, setReview] = useState(false)
  const [problem, setProblem] = useState('')
  const [state, action, pending] = useActionState<EtState, FormData>(demo ? previewSubmission : submitEastTimeReport, {})
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD(x => ({ ...x, [k]: v }))
  const answered = [d.subjects.length>0,!!d.assignments.trim(),!!d.accomplishments.trim(),!!d.progress,!!d.neededAssistance,!!d.assistance,!!d.remaining.trim()].filter(Boolean).length
  if (state.ok) return demo ? <div className="stack"><p className="notice ok" role="status">{state.ok}</p><a href="/east-time/student-demo" className="btn ghost">Restart student preview</a></div> : <p className="notice ok" role="status">{state.ok}</p>

  const check = () => {
    const miss = !d.subjects.length ? 'Choose at least one subject.' : !d.assignments.trim() ? 'Write the assignments you worked on.' : !d.accomplishments.trim() ? 'Write what you accomplished.'
      : !d.progress ? 'Choose how much progress you made.' : !d.neededAssistance ? 'Answer whether you needed assistance.' : !d.assistance ? 'Choose whether you requested and received assistance.'
      : d.neededAssistance === 'no' && d.assistance !== 'No assistance needed' ? 'You said you did not need assistance: choose “No assistance needed”.'
      : d.neededAssistance === 'yes' && d.assistance === 'No assistance needed' ? 'You said you needed assistance: choose what happened.' : !d.remaining.trim() ? 'Write what work remains (or “None”).' : ''
    setProblem(miss); if (!miss) setReview(true)
  }

  if (review) return (
    <form action={action} className="ets-review-panel stack" aria-labelledby="et-review">
      <h2 id="et-review">Review your report</h2>
      <p className="ets-muted">Check your answers. After you submit, today’s report is final and cannot be changed.</p>
      <dl className="et-review ets-review">
        <dt>1. Subjects</dt><dd>{d.subjects.join(', ')}</dd>
        <dt>2. Assignments</dt><dd className="et-pre">{d.assignments}</dd>
        <dt>3. Accomplishments</dt><dd className="et-pre">{d.accomplishments}</dd>
        <dt>4. Progress</dt><dd>{d.progress}</dd>
        <dt>5. Needed assistance?</dt><dd>{d.neededAssistance === 'yes' ? 'Yes' : 'No'}</dd>
        <dt>6. Requested and received?</dt><dd>{d.assistance}</dd>
        <dt>7. Work remaining</dt><dd className="et-pre">{d.remaining}</dd>
      </dl>
      {d.subjects.map(s => <input key={s} type="hidden" name="subjects" value={s} />)}
      {(['assignments', 'accomplishments', 'progress', 'neededAssistance', 'assistance', 'remaining'] as const).map(k => <input key={k} type="hidden" name={k} value={d[k]} />)}
      {state.error && <p className="notice err" role="alert">{state.error}</p>}
      <div className="row ets-actions">
        <button type="button" className="btn ghost" onClick={() => setReview(false)} disabled={pending}>← Edit answers</button>
        <button className="btn primary" disabled={pending}>{pending ? 'Submitting…' : 'Submit final report'}</button>
      </div>
    </form>
  )

  return (
    <div className="ets-form">
      <div className="ets-progress"><div><strong>Complete your daily report</strong><span aria-live="polite">{answered} of 7 answered</span></div><div className="ets-progress-bar" role="progressbar" aria-label="Questions answered" aria-valuemin={0} aria-valuemax={7} aria-valuenow={answered}><span style={{width:(answered/7*100)+'%'}}/></div></div>
      <section className="ets-question"><fieldset><legend>1. Which subjects did you work on? <span className="dim">(choose all that apply)</span></legend>
        <div className="et-choices">{subjects.map(s => <label key={s} className="et-choice"><input type="checkbox" checked={d.subjects.includes(s)} onChange={e => set('subjects', e.target.checked ? [...d.subjects, s] : d.subjects.filter(x => x !== s))} /> {s}</label>)}</div>
      </fieldset></section>
      <label className="ets-question ets-text-side">2. What specific assignments did you work on?<textarea rows={3} maxLength={2000} value={d.assignments} onChange={e => set('assignments', e.target.value)} /></label>
      <label className="ets-question ets-text-side">3. What did you accomplish?<textarea rows={3} maxLength={2000} value={d.accomplishments} onChange={e => set('accomplishments', e.target.value)} /></label>
      <section className="ets-question"><fieldset><legend>4. How much progress did you make?</legend>
        <div className="et-choices">{progress.map(p => <label key={p} className="et-choice"><input type="radio" name="p" checked={d.progress === p} onChange={() => set('progress', p)} /> {p}</label>)}</div>
      </fieldset></section>
      <section className="ets-question"><fieldset><legend>5. Did you need assistance?</legend>
        <div className="et-choices">{[['yes', 'Yes'], ['no', 'No']].map(([v, l]) => <label key={v} className="et-choice"><input type="radio" name="n" checked={d.neededAssistance === v} onChange={() => setD(x => ({ ...x, neededAssistance: v, assistance: v === 'no' ? 'No assistance needed' : x.assistance === 'No assistance needed' ? '' : x.assistance }))} /> {l}</label>)}</div>
      </fieldset></section>
      <section className="ets-question"><fieldset><legend>6. Did you request and receive assistance?</legend>
        <div className="et-choices">{assistance.map(a => <label key={a} className="et-choice"><input type="radio" name="a" checked={d.assistance === a} onChange={() => set('assistance', a)} /> {a}</label>)}</div>
      </fieldset></section>
      <label className="ets-question">7. What work remains?<textarea rows={3} maxLength={2000} value={d.remaining} onChange={e => set('remaining', e.target.value)} /></label>
      {problem && <p className="notice err" role="alert">{problem}</p>}
      <div className="ets-submit-row"><span>Review your answers before submitting.</span><button type="button" className="btn primary" onClick={check}>Review my answers <span aria-hidden="true">→</span></button></div>
    </div>
  )
}
