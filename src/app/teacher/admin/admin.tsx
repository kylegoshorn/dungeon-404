'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { resetDemoAction, createClassroomAction } from '@/app/actions/teacher'

export function Admin({ teachers, realAccounts }: { teachers: { id: string; name: string }[]; realAccounts: number }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [confirmText, setConfirm] = useState('')
  const [c, setC] = useState({ name: '', grade: '6th', period: '', teacherId: teachers[0]?.id ?? '' })
  return (
    <>
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
      <section className="panel stack">
        <div className="panel-title"><h2>Add a class</h2></div>
        <form className="row" onSubmit={e => { e.preventDefault(); start(async () => { const r = await createClassroomAction(c); setMsg(r.ok ? { t: 'Class created. Add fictional students from a student file or the roster tools.' } : { t: r.error, err: true }); router.refresh() }) }}>
          <input required placeholder="Class name" value={c.name} onChange={e => setC({ ...c, name: e.target.value })} />
          <select value={c.grade} onChange={e => setC({ ...c, grade: e.target.value })} aria-label="Grade">{['6th', '7th', '8th'].map(g => <option key={g}>{g}</option>)}</select>
          <input required placeholder="Period" value={c.period} maxLength={4} onChange={e => setC({ ...c, period: e.target.value })} style={{ width: 90 }} />
          <select value={c.teacherId} onChange={e => setC({ ...c, teacherId: e.target.value })} aria-label="Teacher">{teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          <button className="btn" disabled={pending}>Create</button>
        </form>
      </section>
      <section className="panel stack" style={{ borderColor: 'var(--danger)' }}>
        <div className="panel-title"><h2>Reset demo data</h2></div>
        <p className="muted" style={{ margin: 0 }}>Erases everything in <strong>this Dungeon 404 database only</strong> and rebuilds the fictional demo (3 classes, 75 students, content library). It never touches OASIS. The reset refuses to run if any non-demo account exists{realAccounts ? ` (there are ${realAccounts} now, so reset is blocked)` : ''}.</p>
        <div className="row"><input aria-label="Type RESET DEMO to confirm" placeholder="Type RESET DEMO" value={confirmText} onChange={e => setConfirm(e.target.value)} />
          <button className="btn danger" disabled={pending || confirmText !== 'RESET DEMO'} onClick={() => start(async () => { const r = await resetDemoAction(confirmText); if (r.ok) { window.location.href = '/' } else setMsg({ t: r.error, err: true }) })}>Reset demo</button></div>
      </section>
    </>
  )
}
