'use client'
// Client pieces of the public landing page. Authentication itself is unchanged: every form posts to the
// existing server actions (studentLogin, staffLogin, demoLogin), which still enforce DEMO_PASSCODE,
// ADMIN_PASSCODE, rate limits and the deployed-demo password block.
import { useEffect, useState, type ReactNode } from 'react'
import { demoLogin } from '@/app/actions/auth'

const SEEN = 'd404-entry-seen-v1'

/** A short (about 3.5 s), skippable entry sequence. Plays once per browser session; never with reduced motion. */
export function EntrySequence() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    try {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduce'
      if (reduce || sessionStorage.getItem(SEEN)) return
      sessionStorage.setItem(SEEN, '1')
    } catch { return }
    setOn(true)
    const t = setTimeout(() => setOn(false), 3600)
    const skip = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') setOn(false) }
    window.addEventListener('keydown', skip)
    return () => { clearTimeout(t); window.removeEventListener('keydown', skip) }
  }, [])
  if (!on) return null
  return (
    <div className="ld-entry" onClick={() => setOn(false)} aria-hidden="true">
      <div className="ld-entry-lines">
        <span className="l1">THE OASIS PRESENTS</span>
        <span className="l2">A Glimmerdyne Interstellar Edutainment Holdings acquisition</span>
        <span className="l3">DUNGEON <b>404</b></span>
        <span className="l4">THE CLASSROOM CRAWL</span>
      </div>
      <button className="btn sm ghost ld-skip" onClick={() => setOn(false)} tabIndex={-1}>Skip intro</button>
    </div>
  )
}

/** Crawler / Staff entrance switcher. Both forms stay in the page; only one is shown. */
export function EntranceTabs({ crawler, staff }: { crawler: ReactNode; staff: ReactNode }) {
  const [tab, setTab] = useState<'crawler' | 'staff'>('crawler')
  return (
    <div className="ld-console">
      <div className="ld-tabs" role="tablist" aria-label="Sign in as">
        <button role="tab" id="t-crawler" aria-controls="p-crawler" aria-selected={tab === 'crawler'} onClick={() => setTab('crawler')}>Crawler login<small>Students</small></button>
        <button role="tab" id="t-staff" aria-controls="p-staff" aria-selected={tab === 'staff'} onClick={() => setTab('staff')}>Staff login<small>Teachers &amp; administrators</small></button>
      </div>
      <div role="tabpanel" id="p-crawler" aria-labelledby="t-crawler" hidden={tab !== 'crawler'}>{crawler}</div>
      <div role="tabpanel" id="p-staff" aria-labelledby="t-staff" hidden={tab !== 'staff'}>{staff}</div>
    </div>
  )
}

export type DemoStaff = { id: string; role: string; display_name: string; needsAdminPass: boolean }
export type DemoCrawler = { id: string; crawler_name: string; level: number; xp: number; classroom: string; portrait: string; emblem: string | null; label?: string }

/**
 * Demonstration access with one shared passcode field. The typed passcode is copied into each card's
 * form at submit time; the server still checks it (or the 7-day remembered cookie) on every switch.
 */
export function DemoAccess({ staff, featured, all, needsPass }: { staff: DemoStaff[]; featured: DemoCrawler[]; all: DemoCrawler[]; needsPass: boolean }) {
  const [pass, setPass] = useState('')
  const hidden = needsPass ? <input type="hidden" name="passcode" value={pass} /> : null
  return (
    <div className="ld-demo-body">
      {needsPass && (
        <label className="ld-pass">Demonstration passcode
          <input type="password" value={pass} onChange={e => setPass(e.target.value)} autoComplete="off" aria-describedby="ld-pass-hint" />
          <small id="ld-pass-hint">Asked once and remembered on this device for 7 days. Leave blank if you entered it recently.</small>
        </label>
      )}
      <div className="ld-demo-groups">
        <div>
          <h3 className="ld-k">Staff perspective</h3>
          <div className="ld-cards">
            {staff.map(s => (
              <form key={s.id} action={demoLogin} className="ld-card staff">
                <input type="hidden" name="userId" value={s.id} />{hidden}
                <strong>{s.role === 'admin' ? 'Dungeon Overseer' : s.role === 'team_teacher' ? 'East Time Team' : 'Dungeon Master'}</strong>
                <span>{s.role === 'admin' ? 'Administrator' : s.role === 'team_teacher' ? 'Core team teacher (read-only)' : 'Teacher'} · {s.display_name}</span>
                {s.needsAdminPass && <input name="adminPasscode" type="password" required placeholder="Administrator passcode" aria-label="Administrator passcode" autoComplete="off" />}
                <button className="btn sm primary">Enter as {s.role === 'admin' ? 'Admin' : s.role === 'team_teacher' ? 'Team teacher' : 'Teacher'}</button>
              </form>
            ))}
          </div>
        </div>
        <div>
          <h3 className="ld-k">Featured crawlers</h3>
          <div className="ld-cards">
            {featured.map(s => (
              <form key={s.id} action={demoLogin} className="ld-card crawler">
                <input type="hidden" name="userId" value={s.id} />{hidden}
                <span className="ld-face"><img src={s.portrait} alt="" width={64} height={64} />{s.emblem ? <img className="em" src={s.emblem} alt="" width={26} height={26} /> : null}</span>
                <span className="ld-who"><strong>{s.crawler_name}</strong><small>Lv {s.level} · {s.classroom}</small><small className="tag">{s.label}</small></span>
                <button className="btn sm portal">Crawl as {s.crawler_name}</button>
              </form>
            ))}
          </div>
        </div>
      </div>
      <details className="ld-all">
        <summary className="btn sm ghost">Choose any of the {all.length} demonstration crawlers</summary>
        <form action={demoLogin} className="row" style={{ marginTop: '.6rem' }}>
          {hidden}
          <select name="userId" aria-label="Demonstration crawler">{all.map(s => <option key={s.id} value={s.id}>{s.classroom} — {s.crawler_name} (Lv {s.level}, {s.xp} XP)</option>)}</select>
          <button className="btn">Enter</button>
        </form>
      </details>
    </div>
  )
}

/** H.A.L.L.'s welcome lines, rotating slowly. Static with reduced motion is fine: it only swaps text. */
export function HallWelcome({ lines }: { lines: string[] }) {
  const [i, setI] = useState(0)
  useEffect(() => { const t = setInterval(() => setI(n => (n + 1) % lines.length), 9000); return () => clearInterval(t) }, [lines.length])
  // Every line is laid out in the same grid cell, so the panel keeps the height of the longest line and
  // the page below never shifts when the line changes.
  return (
    <p className="ld-hall-line">
      {lines.map((l, n) => <span key={n} aria-hidden={n !== i} data-on={n === i ? '' : undefined}>{l}</span>)}
    </p>
  )
}
