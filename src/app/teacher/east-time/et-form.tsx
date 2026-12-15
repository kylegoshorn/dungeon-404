'use client'
import { useActionState } from 'react'
import { eastTimeAction, type EtState } from '@/app/actions/east-time'

/** A form posting to the East Time server action; shows the result and any one-time credentials. */
export function EtForm({ kind, team, children, className, confirm }: { kind: string; team?: string; children: React.ReactNode; className?: string; confirm?: string }) {
  const [state, action, pending] = useActionState<EtState, FormData>(eastTimeAction, {})
  return (
    <form action={action} className={className ?? 'stack'} onSubmit={e => { if (confirm && !window.confirm(confirm)) e.preventDefault() }}>
      <input type="hidden" name="kind" value={kind} />
      {team && <input type="hidden" name="team" value={team} />}
      <fieldset disabled={pending} style={{ border: 0, padding: 0, margin: 0, display: 'contents' }}>{children}</fieldset>
      {state.error && <p className="notice err" role="alert">{state.error}</p>}
      {state.ok && <div className="notice ok" role="status"><p>{state.ok}</p>
        {state.secrets?.map(s => <p key={s.label}><strong>{s.label}:</strong> <span className="et-secret">{s.value}</span></p>)}</div>}
    </form>
  )
}
