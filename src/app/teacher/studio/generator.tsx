'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { generateDraftsAction } from '@/app/actions/studio'

export function Generator({ kinds, ai }: { kinds: [string, string][]; ai: { available: boolean; reasons: string[]; used: number; limit: number; model: string } }) {
  const router = useRouter()
  const [kind, setKind] = useState('item')
  const [theme, setTheme] = useState('')
  const [count, setCount] = useState(3)
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const go = (useAi: boolean) => start(async () => {
    const r = await generateDraftsAction(kind, theme, count, useAi)
    if (!r.ok) { setMsg({ t: r.error, err: true }); return }
    setMsg({ t: `${r.data.ids.length} draft${r.data.ids.length > 1 ? 's' : ''} created. Review each one below before publishing.` })
    router.push('/teacher/studio?status=draft')
  })
  return (
    <section className="panel">
      <div className="panel-title"><h2>Generate drafts</h2></div>
      <div className="row">
        <label>Type <select value={kind} onChange={e => setKind(e.target.value)}>{kinds.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label>Theme (optional) <input value={theme} maxLength={40} placeholder="e.g. space, winter, robots" onChange={e => setTheme(e.target.value)} /></label>
        <label>How many <select value={count} onChange={e => setCount(Number(e.target.value))}>{[1, 2, 3, 5, 10].map(n => <option key={n}>{n}</option>)}</select></label>
        <button className="btn term" disabled={pending} onClick={() => go(false)}>Template generator</button>
        <button className="btn portal" disabled={pending || !ai.available || count > 5} onClick={() => go(true)} title={ai.available ? '' : ai.reasons.join('; ')}>AI drafts</button>
      </div>
      <p className="dim" style={{ marginTop: '.5rem' }}>
        <strong>Template generator</strong> is free and works offline: it combines curated word lists with existing art. {' '}
        <strong>AI drafts</strong>: {ai.available ? `enabled (${ai.used}/${ai.limit} requests this month, ${ai.model}). Only the type and your theme are sent; never student information.` : `off: ${ai.reasons.join('; ')}.`} Every result starts as a draft.
      </p>
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
    </section>
  )
}
