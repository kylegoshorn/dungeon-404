'use client'
import { useActionState } from 'react'
import { staffLogin, studentLogin, type LoginState } from '@/app/actions/auth'

export function StudentLogin() {
  const [state, action, pending] = useActionState<LoginState, FormData>(studentLogin, {})
  return (
    <form action={action} className="stack">
      <label>Crawler name <span className="dim">(East Time: your sign-in name)</span><input name="crawler" autoComplete="username" required maxLength={20} placeholder="e.g. TurboGoose42" /></label>
      <label>Access code<input name="code" type="password" inputMode="numeric" autoComplete="current-password" required maxLength={10} /></label>
      {state.error && <p className="notice err" role="alert">{state.error}</p>}
      <button className="btn portal" disabled={pending}>{pending ? 'Authenticating…' : 'Enter the Dungeon'}</button>
    </form>
  )
}

export function StaffLogin({ next, eastTime }: { next?: string; eastTime?: boolean } = {}) {
  const [state, action, pending] = useActionState<LoginState, FormData>(staffLogin, {})
  return (
    <form action={action} className="stack">
      {next && <input type="hidden" name="next" value={next} />}
      <label>Username<input name="username" autoComplete="username" required maxLength={32} /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
      {!eastTime && <label>Administrator passcode <span className="dim">(administrators only)</span><input name="adminPasscode" type="password" autoComplete="off" /></label>}
      {state.error && <p className="notice err" role="alert">{state.error}</p>}
      <button className="btn" disabled={pending}>{pending ? 'Checking…' : eastTime ? 'Sign in to East Time' : 'Dungeon Management Login'}</button>
    </form>
  )
}
