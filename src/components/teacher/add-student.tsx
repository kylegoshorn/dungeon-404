'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { createStudentAction } from '@/app/actions/teacher'

export function AddStudent({ classroomId }: { classroomId: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [f, setF] = useState({ realName: '', crawlerName: '', code: '' })
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  return (
    <details className="panel">
      <summary><strong>Add a fictional student</strong> <span className="dim">(demo only: do not enter real student information)</span></summary>
      <form className="row" style={{ marginTop: '.6rem' }} onSubmit={e => { e.preventDefault(); start(async () => { const r = await createStudentAction({ classroomId, ...f }); setMsg(r.ok ? { t: `Added ${f.crawlerName}. They sign in with their name (or crawler name) and six-digit PIN.` } : { t: r.error, err: true }); if (r.ok) { setF({ realName: '', crawlerName: '', code: '' }); router.refresh() } }) }}>
        <input required placeholder="First name + last initial (Ana R.)" maxLength={44} value={f.realName} onChange={e => setF({ ...f, realName: e.target.value })} />
        <input required placeholder="Crawler tag" pattern="[A-Za-z0-9_-]{3,20}" value={f.crawlerName} onChange={e => setF({ ...f, crawlerName: e.target.value })} />
        <input required aria-label="Six-digit PIN" placeholder="6-digit PIN (e.g. 048213)" inputMode="numeric" pattern="\d{6}" minLength={6} maxLength={6} value={f.code} onChange={e => setF({ ...f, code: e.target.value.replace(/\D/g, '').slice(0, 6) })} />
        <button className="btn" disabled={pending}>Add</button>
      </form>
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
    </details>
  )
}
