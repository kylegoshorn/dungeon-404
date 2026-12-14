'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { submitShowcaseAction } from '@/app/actions/recognition'

export function SubmitForm() {
  const router = useRouter()
  const [f, setF] = useState({ title: '', lesson: '', description: '', projectUrl: '', screenshotUrl: '' })
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [pending, start] = useTransition()
  const send = () => start(async () => {
    const r = await submitShowcaseAction(f)
    setMsg(r.ok ? { t: 'Sent to your teacher for review. It stays private until approved.' } : { t: r.error, err: true })
    if (r.ok) { setF({ title: '', lesson: '', description: '', projectUrl: '', screenshotUrl: '' }); router.refresh() }
  })
  return (
    <form className="stack" onSubmit={e => { e.preventDefault(); send() }}>
      <label>Project title<input required minLength={2} maxLength={80} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
      <label>Lesson or unit (optional)<input maxLength={80} value={f.lesson} onChange={e => setF({ ...f, lesson: e.target.value })} /></label>
      <label>What did you make? (optional)<textarea maxLength={600} rows={3} value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></label>
      <label>Project link (optional, https on an approved site like Scratch, Code.org, MakeCode or Replit)<input type="url" inputMode="url" maxLength={300} value={f.projectUrl} onChange={e => setF({ ...f, projectUrl: e.target.value })} /></label>
      <label>Screenshot link (optional, from Google Drive or another approved site)<input type="url" inputMode="url" maxLength={300} value={f.screenshotUrl} onChange={e => setF({ ...f, screenshotUrl: e.target.value })} /></label>
      <p className="dim">Do not include your real name, photos of people or private information. Your teacher reviews everything first.</p>
      <div className="row"><button className="btn primary" disabled={pending}>Submit for review</button></div>
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
    </form>
  )
}
