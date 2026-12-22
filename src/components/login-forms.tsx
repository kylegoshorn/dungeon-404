'use client'
import { useActionState, useState } from 'react'
import { staffLogin, studentLogin, type LoginState } from '@/app/actions/auth'

export function StudentLogin({demo=false}:{demo?:boolean} = {}) {
  const [state, action, pending] = useActionState<LoginState, FormData>(studentLogin, {})
  const [method,setMethod]=useState<'name'|'crawler'>('name')
  return (
    <form action={action} className="stack">
      <input type="hidden" name="method" value={method}/>
      {method==='name'?<>
        <label>First name<input name="first" autoComplete="given-name" required maxLength={40} placeholder="First name" /></label>
        <label>Last initial<input name="initial" autoComplete="off" required maxLength={2} placeholder="e.g. G" autoCapitalize="characters" /></label>
      </>:<label>Crawler name <span className="dim">(East Time: your sign-in name)</span><input name="crawler" autoComplete="username" required maxLength={20} placeholder="e.g. TurboGoose42" /></label>}
      <label>PIN<input name="code" type="password" inputMode="numeric" autoComplete="current-password" required minLength={4} maxLength={10} pattern="[0-9]{4,10}" placeholder="6-digit PIN" title="Your PIN is six digits; type every digit, including any leading zero" /></label>
      {demo&&method==='name'&&<details><summary className="dim">Testing with a fictional demo student?</summary><label>Demonstration passcode<input name="demoPasscode" type="password" autoComplete="off"/></label></details>}
      {state.error && <p className="notice err" role="alert">{state.error}</p>}
      <button className="btn portal" disabled={pending}>{pending ? 'Authenticating…' : 'Enter the Dungeon'}</button>
      <a className="btn create-crawler" href="/join" aria-describedby="create-crawler-hint">Create Your Crawler</a>
      <p id="create-crawler-hint" className="dim" style={{ margin: '-.3rem 0 0', fontSize: '.85rem', textAlign: 'center' }}>New this quarter? Use the class code your teacher shows on the board.</p>
      <button className="btn ghost" type="button" disabled={pending} onClick={()=>setMethod(m=>m==='name'?'crawler':'name')}>{method==='name'?'Use crawler name / East Time sign-in instead':'Use first name and last initial instead'}</button>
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
