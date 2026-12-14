'use client'
import { useActionState } from 'react'
import { changePasswordAction, type PasswordState } from '@/app/actions/security'

export function PasswordForm() {
  const [state, action, pending] = useActionState<PasswordState, FormData>(changePasswordAction, {})
  return <form action={action} className="panel stack">
    <label>Current or temporary password<input type="password" name="current" autoComplete="current-password" required /></label>
    <label>New password (at least 12 characters)<input type="password" name="next" autoComplete="new-password" minLength={12} required /></label>
    <label>Confirm new password<input type="password" name="confirm" autoComplete="new-password" minLength={12} required /></label>
    {state.error && <p className="notice err" role="alert">{state.error}</p>}
    <button className="btn primary" disabled={pending}>Change password</button>
    <p className="dim">Changing your password signs out your other sessions.</p>
  </form>
}
