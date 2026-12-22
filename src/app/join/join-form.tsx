'use client'
import { useActionState, useState } from 'react'
import { joinAction, type JoinState } from '@/app/actions/registration'

export function JoinForm({ code, requestId }: { code: string; requestId: string }) {
  const [state, action, pending] = useActionState<JoinState, FormData>(joinAction, {})
  const [show, setShow] = useState(false)
  // Controlled fields: a refused attempt keeps what the student typed (React resets uncontrolled fields after an action).
  const [f, setF] = useState({ first: '', initial: '', code, pin: '', confirm: '' })
  const bind = (k: keyof typeof f) => ({ name: k, value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value }) })
  return (
    <form action={action} className="stack" aria-describedby={state.error ? 'join-err' : undefined}>
      <input type="hidden" name="requestId" value={requestId} />
      <div className="join-name">
        <label>First name<input {...bind('first')} autoComplete="off" required maxLength={40} placeholder="First name" autoCapitalize="words" spellCheck={false} /></label>
        <label>Last initial<input {...bind('initial')} autoComplete="off" required maxLength={1} placeholder="e.g. G" autoCapitalize="characters" spellCheck={false} /></label>
      </div>
      <label>Class code<input {...bind('code')} autoComplete="off" required minLength={6} maxLength={7} placeholder="6 letters and numbers" autoCapitalize="characters" spellCheck={false} className="join-code" /></label>
      <label>Choose a six-digit PIN<input {...bind('pin')} type={show ? 'text' : 'password'} inputMode="numeric" autoComplete="new-password" required minLength={6} maxLength={6} pattern="[0-9]{6}" title="Exactly six digits" placeholder="6 digits" /></label>
      <label>Type the PIN again<input {...bind('confirm')} type={show ? 'text' : 'password'} inputMode="numeric" autoComplete="new-password" required minLength={6} maxLength={6} pattern="[0-9]{6}" title="The same six digits" placeholder="6 digits again" /></label>
      <label className="row join-show"><input type="checkbox" checked={show} onChange={e => setShow(e.target.checked)} /> Show my PIN while I type</label>
      <p className="dim join-hint">Not 123456, 000000 or another simple pattern. Use a PIN only you know.</p>
      {state.error && <p id="join-err" className="notice err" role="alert">{state.error}</p>}
      <button className="btn portal" disabled={pending}>{pending ? 'Sending to your teacher…' : 'Create My Crawler'}</button>
    </form>
  )
}
