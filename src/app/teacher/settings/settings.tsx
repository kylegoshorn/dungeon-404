'use client'
import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { GameConfig } from '@/lib/game/config'
import { classroomSettingAction, saveConfigAction } from '@/app/actions/teacher'

const nums = (s: string) => s.split(/[,\s]+/).filter(Boolean).map(Number)

export function Settings({ isAdmin, cfg, classes, ai }: { isAdmin: boolean; cfg: GameConfig; classes: { id: string; name: string; rankings: boolean; celebrations: boolean }[]; ai: { used: number; limit: number; hasKey: boolean; model: string } }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [f, setF] = useState({
    quickXp: cfg.quickXp.join(', '), bulkXp: cfg.bulkXp.join(', '), maxCustomXp: cfg.maxCustomXp, keyXp: cfg.keycards.copper.xp,
    classUnlockLevel: cfg.classUnlockLevel, identityChangeCooldownDays: cfg.identityChangeCooldownDays,
    freeHelps: cfg.freeHelps, deductionPerExtraHelp: cfg.deductionPerExtraHelp, xpReasons: cfg.xpReasons.join('\n'),
    aiEnabled: cfg.ai.enabled, aiLimit: cfg.ai.monthlyRequestLimit, aiModel: cfg.ai.model,
  })
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) => start(async () => { const r = await fn(); setMsg(r.ok ? { t: ok } : { t: r.error ?? 'Error', err: true }); router.refresh() })
  const save = () => run(() => saveConfigAction({
    quickXp: nums(f.quickXp), bulkXp: nums(f.bulkXp), maxCustomXp: Number(f.maxCustomXp),
    keycards: Object.fromEntries((['copper', 'jade', 'crystal'] as const).map(k => [k, { ...cfg.keycards[k], xp: Number(f.keyXp) }])),
    classUnlockLevel: Number(f.classUnlockLevel), identityChangeCooldownDays: Number(f.identityChangeCooldownDays),
    freeHelps: Number(f.freeHelps), deductionPerExtraHelp: Number(f.deductionPerExtraHelp),
    xpReasons: f.xpReasons.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 20),
    ai: { enabled: f.aiEnabled, monthlyRequestLimit: Number(f.aiLimit), model: f.aiModel.trim() },
  }), 'Settings saved')
  const n = (label: string, key: keyof typeof f, min: number, max: number, help?: string) => (
    <label style={{ display: 'grid', gap: '.2rem' }}>{label}<input type="number" min={min} max={max} disabled={!isAdmin} value={f[key] as number} onChange={e => setF({ ...f, [key]: e.target.value })} style={{ width: 120 }} />{help && <span className="dim">{help}</span>}</label>)
  return (
    <div className="stack">
      {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
      <section className="panel">
        <div className="panel-title"><h2>Class options</h2></div>
        <table><thead><tr><th>Class</th><th>Rankings / leaderboard</th><th>Public celebrations</th></tr></thead>
          <tbody>{classes.map(c => <tr key={c.id}><td>{c.name}</td>
            <td><button className="btn sm" aria-pressed={c.rankings} disabled={pending} onClick={() => run(() => classroomSettingAction(c.id, 'rankings_enabled', !c.rankings), 'Updated')}>{c.rankings ? 'On' : 'Off'}</button></td>
            <td><button className="btn sm" aria-pressed={c.celebrations} disabled={pending} onClick={() => run(() => classroomSettingAction(c.id, 'celebrations_enabled', !c.celebrations), 'Updated')}>{c.celebrations ? 'On' : 'Off'}</button></td></tr>)}</tbody></table>
        <p className="dim">Rankings are off by default and show only crawler tags. Celebrations announce level-ups, achievements and rare drops to the class feed and projector using crawler tags only.</p>
      </section>
      <section className="panel stack">
        <div className="panel-title"><h2>Game rules</h2>{!isAdmin && <span className="dim">Only an administrator can change these</span>}</div>
        <div className="kv"><dt>Level thresholds</dt><dd className="mono">{cfg.levelThresholds.join(' · ')} <span className="dim">(OASIS rules, unchanged)</span></dd></div>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <label style={{ display: 'grid', gap: '.2rem' }}>Quick XP buttons<input disabled={!isAdmin} value={f.quickXp} onChange={e => setF({ ...f, quickXp: e.target.value })} /></label>
          <label style={{ display: 'grid', gap: '.2rem' }}>Bulk XP buttons<input disabled={!isAdmin} value={f.bulkXp} onChange={e => setF({ ...f, bulkXp: e.target.value })} /></label>
          {n('Max custom XP', 'maxCustomXp', 1, 500)}
          {n('Keycard bonus XP', 'keyXp', 0, 500, 'One-time, per keycard, per season')}
        </div>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          {n('Class unlock level', 'classUnlockLevel', 1, 20)}{n('Class change cooldown (days)', 'identityChangeCooldownDays', 0, 365, '0 = change any time')}
          {n('Free project helps', 'freeHelps', 0, 50)}{n('Deduction per extra help', 'deductionPerExtraHelp', 0, 100)}
        </div>
        <label style={{ display: 'grid', gap: '.2rem' }}>XP reasons (one per line)<textarea rows={5} disabled={!isAdmin} value={f.xpReasons} onChange={e => setF({ ...f, xpReasons: e.target.value })} /></label>
      </section>
      <section className="panel stack">
        <div className="panel-title"><h2>Optional AI drafting</h2><span className={`chip ${f.aiEnabled && ai.hasKey && Number(f.aiLimit) > 0 ? 'on' : ''}`}>{f.aiEnabled && ai.hasKey && Number(f.aiLimit) > 0 ? 'Enabled' : 'Off'}</span></div>
        <p className="muted" style={{ margin: 0 }}>Off by default. When on, teachers can request draft names and descriptions in the Content Studio. Only the content type and the teacher's theme are sent; never student information. Students can never send prompts. Requires a server-side <code>ANTHROPIC_API_KEY</code> ({ai.hasKey ? 'configured' : 'not configured'}), which may incur API charges on your Anthropic account.</p>
        <label className="row"><input type="checkbox" style={{ minHeight: 0 }} disabled={!isAdmin} checked={f.aiEnabled} onChange={e => setF({ ...f, aiEnabled: e.target.checked })} /> Allow AI drafts</label>
        <div className="row">{n('Monthly request limit', 'aiLimit', 0, 10000, `${ai.used} used this month`)}
          <label style={{ display: 'grid', gap: '.2rem' }}>Model<input disabled={!isAdmin} value={f.aiModel} onChange={e => setF({ ...f, aiModel: e.target.value })} /></label></div>
      </section>
      <section className="panel"><div className="panel-title"><h2>Collections and premium look</h2></div><p className="muted">The character scene, painted loot, the collection gallery, auras, platforms and themed expansions.</p><Link className="btn" href="/teacher/collections">Open</Link></section>
      {isAdmin && <div className="row"><button className="btn primary" disabled={pending} onClick={save}>Save settings</button></div>}
    </div>
  )
}
