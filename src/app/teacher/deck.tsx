'use client'
import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Portrait } from '@/components/art'
import { awardXpAction, undoRequestAction, undoXpAction, keycardAction } from '@/app/actions/teacher'

type Student = { user_id: string; real_name: string; crawler_name: string; xp: number; level: number; copper_key: boolean; jade_key: boolean; crystal_key: boolean; race_art: string | null; appearance?: string | null; palette: string; race_name: string | null; class_name: string | null; unopened: number; xp_today: number; period?: string }
type Revision={xp:number;events:number;undone:number}
type Recent = { id: string; delta: number; reason: string | null; created_at: string; undone_at: string | null; reverses_id: string | null; crawler_name: string; real_name: string;current_xp:number;event_count:number;undone_count:number }
type Last = { requestId: string; ids: string[]; label: string;expected:Record<string,Revision> }

export function Deck({ view, classroomId, roster, recent, quick, bulk, maxCustom, reasons }: { view: 'Class Rosters'|'Command Deck'|'Recent Activity'; classroomId: string; roster: Student[]; recent: Recent[]; quick: number[]; bulk: number[]; maxCustom: number; reasons: string[] }) {
  const router = useRouter()
  const [rows, setRows] = useState(roster)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<'name' | 'xp' | 'crawler'>('name')
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [reason, setReason] = useState(reasons[0] ?? '')
  const [custom, setCustom] = useState('')
  const [last, setLast] = useState<Last | null>(null)
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [names, setNames] = useState<'both' | 'real' | 'crawler'>('both')
  const [pending, start] = useTransition()
  void classroomId

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    const l = rows.filter(r => !s || r.real_name.toLowerCase().includes(s) || r.crawler_name.toLowerCase().includes(s))
    return [...l].sort((a, b) => sort === 'xp' ? b.xp - a.xp : sort === 'crawler' ? a.crawler_name.localeCompare(b.crawler_name) : a.real_name.localeCompare(b.real_name))
  }, [rows, q, sort])

  const give = (ids: string[], delta: number, why = reason) => {
    if (!ids.length || !delta) return
    // A grade-wide roster: XP that reaches more than one class period is confirmed, naming each period.
    const periods = [...new Set(rows.filter(r => ids.includes(r.user_id)).map(r => r.period).filter(Boolean))]
    if (periods.length > 1 && !confirm(`${delta > 0 ? '+' : ''}${delta} XP to ${ids.length} students in ${periods.length} class periods (${periods.join(', ')}). Continue?`)) return
    const requestId = crypto.randomUUID()
    // Optimistic update so taps feel instant on an iPad; server result replaces it.
    setRows(rs => rs.map(r => ids.includes(r.user_id) ? { ...r, xp: Math.max(0, r.xp + delta), xp_today: r.xp_today + delta } : r))
    start(async () => {
      const res = await awardXpAction({ studentIds: ids, delta, reason: why, requestId })
      if (!res.ok) { setMsg({ t: res.error, err: true }); setRows(roster); return }
      setRows(rs => rs.map(r => { const x = res.data.find(d => d.studentId === r.user_id); return x ? { ...r, xp: x.xp, level: x.level || r.level } : r }))
      const lv = res.data.filter(d => d.levelsGained > 0).length
      const label = `${delta > 0 ? '+' : ''}${delta} XP → ${ids.length === 1 ? rows.find(r => r.user_id === ids[0])?.crawler_name : `${ids.length} crawlers`}${why ? ` (${why})` : ''}`
      setLast(res.data.some(x=>x.duplicate)?null:{ requestId, ids, label,expected:Object.fromEntries(res.data.map(x=>[x.studentId,x.revision])) })
      setMsg({ t: label + (lv ? ` · ${lv} level-up${lv > 1 ? 's' : ''}!` : '') })
      router.refresh()
    })
  }
  const undoLast = () => last && start(async () => {
    const r = await undoRequestAction(last.requestId, last.ids,last.expected)
    setMsg(r.ok ? { t: `Undone: ${last.label}` } : { t: r.error, err: true }); setLast(null); router.refresh()
  })
  const undoOne = (row:Recent) => start(async () => { const r = await undoXpAction(row.id,{xp:row.current_xp,events:row.event_count,undone:row.undone_count}); setMsg(r.ok ? { t: 'Award undone (correction recorded).' } : { t: r.error, err: true }); router.refresh() })
  const key = (s: Student, k: 'copper' | 'jade' | 'crystal') => start(async () => {
    const v = !s[`${k}_key`]
    if (!v && !confirm(`Remove ${k} keycard from ${s.real_name}? (The one-time XP bonus is not given again if re-awarded.)`)) return
    const r = await keycardAction(s.user_id, k, v)
    setMsg(r.ok ? { t: `${k[0].toUpperCase() + k.slice(1)} keycard ${v ? 'awarded to' : 'removed from'} ${s.crawler_name}` } : { t: r.error, err: true }); router.refresh()
  })
  const toggle = (id: string) => setSel(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const selIds = [...sel]
  const customN = Math.trunc(Number(custom))
  const nm = (s: Student) => names === 'real' ? s.real_name : names === 'crawler' ? s.crawler_name : s.real_name

  return (
    <div className="stack">
      {view!=='Recent Activity' && <><div className="row">
        <label className="sr" htmlFor="rs">Search students</label>
        <input id="rs" type="search" placeholder="Search name or crawler tag…" value={q} onChange={e => setQ(e.target.value)} style={{ flex: '1 1 220px' }} />
        <label>Sort <select value={sort} onChange={e => setSort(e.target.value as never)}><option value="name">Name</option><option value="crawler">Crawler tag</option><option value="xp">XP</option></select></label>
        <label>Show <select value={names} onChange={e => setNames(e.target.value as never)}><option value="both">Name + tag</option><option value="real">Real names</option><option value="crawler">Crawler tags only</option></select></label>
        <button className="btn sm ghost" onClick={() => setSel(new Set(list.map(r => r.user_id)))}>Select all</button>
        {sel.size > 0 && <button className="btn sm ghost" onClick={() => setSel(new Set())}>Clear</button>}
      </div>

      <div className="bulkbar" role="region" aria-label="Bulk XP">
        <strong>{sel.size ? `${sel.size} selected` : 'Select crawlers for bulk XP'}</strong>
        <label>Reason <select value={reason} onChange={e => setReason(e.target.value)}>{reasons.map(r => <option key={r}>{r}</option>)}<option value="">(none)</option></select></label>
        {bulk.map(n => <button key={n} className="btn sm term" disabled={!sel.size || pending} onClick={() => give(selIds, n)}>+{n}</button>)}
        <input aria-label="Custom XP amount" inputMode="numeric" placeholder={`±${maxCustom}`} value={custom} onChange={e => setCustom(e.target.value.replace(/[^\d-]/g, ''))} style={{ width: 80 }} />
        <button className="btn sm" disabled={!sel.size || pending || !customN || Math.abs(customN) > maxCustom} onClick={() => { give(selIds, customN); setCustom('') }}>Apply</button>
        <span className="spacer" />
        {last && <button className="btn sm danger" onClick={undoLast} disabled={pending}>Undo last</button>}
      </div>
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status" aria-live="polite">{msg.t}</p>}

      <div className="roster">
        {list.map(s => (
          <div key={s.user_id} className={`rcard ${sel.has(s.user_id) ? 'sel' : ''}`}>
            <button className="btn ghost" style={{ padding: 0, minHeight: 0, border: 0 }} onClick={() => toggle(s.user_id)} aria-pressed={sel.has(s.user_id)} aria-label={`Select ${s.real_name}`}>
              <Portrait raceArt={s.race_art} appearance={s.appearance} palette={s.palette} size={52} />
            </button>
            <div>
              <Link href={`/teacher/student/${s.user_id}`} className="nm" style={{ color: 'inherit', textDecoration: 'none' }}>{nm(s)}</Link>
              {names === 'both' && <div className="meta mono">{s.crawler_name}</div>}
              <div className="meta">{s.period && <span className="chip xs">{s.period}</span>} Lv {s.level} · <strong>{s.xp}</strong> XP{s.xp_today ? <span style={{ color: s.xp_today > 0 ? 'var(--term)' : 'var(--danger)' }}> · {s.xp_today > 0 ? '+' : ''}{s.xp_today} today</span> : null}</div>
            </div>
            <div className="acts">
              {quick.map(n => <button key={n} className="btn xs term" disabled={pending} onClick={() => give([s.user_id], n)} aria-label={`Give ${n} XP to ${s.real_name}`}>+{n}</button>)}
              <button className="btn xs" disabled={pending} onClick={() => give([s.user_id], -1, 'Correction')} aria-label={`Remove 1 XP from ${s.real_name}`}>−1</button>
              <span className="spacer" />
              {(['copper', 'jade', 'crystal'] as const).map(k => <button key={k} className={`btn xs keychip ${k}`} aria-pressed={s[`${k}_key`]} onClick={() => key(s, k)} title={`${k} keycard`} aria-label={`${k} keycard for ${s.real_name}`}>{k[0].toUpperCase()}</button>)}
            </div>
          </div>
        ))}
        {!list.length && <p className="muted">No crawlers match.</p>}
      </div>

      </>}
      {view!=='Class Rosters' && <section id="recent-xp" className="panel">
        <div className="panel-title"><h2>Recent XP</h2><span className="dim">Undo creates a correction entry; history is never erased.</span></div>
        <div className="table-wrap"><table className="tbl">
          <thead><tr><th>When</th><th>Student</th><th>XP</th><th>Reason</th><th></th></tr></thead>
          <tbody>{recent.map(r => (
            <tr key={r.id} style={{ opacity: r.undone_at ? .5 : 1 }}>
              <td className="mono dim">{new Date(r.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</td>
              <td>{r.real_name} <span className="dim mono">{r.crawler_name}</span></td>
              <td className="mono" style={{ color: r.delta > 0 ? 'var(--term)' : 'var(--danger)' }}>{r.delta > 0 ? '+' : ''}{r.delta}</td>
              <td>{r.reason ?? '—'}{r.undone_at ? ' (undone)' : ''}</td>
              <td>{!r.undone_at && !r.reverses_id && <button className="btn xs ghost" disabled={pending} onClick={() => undoOne(r)}>Undo</button>}</td>
            </tr>))}</tbody>
        </table></div>
      </section>}
    </div>
  )
}
