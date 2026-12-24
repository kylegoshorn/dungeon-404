'use client'
import { deviceNow } from '@/lib/client/school-clock'
import { clearBellDrafts } from '@/lib/bell-work/draft'
import { wakePollers, CHECKPOINT_WAKE } from '@/lib/client/use-poll'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { HALL_PORTRAIT } from '@/lib/art/painted'
import { HallAvatar } from './hall-avatar'
import { Modal } from './ui/dialog'
import { AudioControls } from './prefs'
import { loadPrefs, setClassQuiet, reducedMotion, savePrefs, type Prefs } from '@/lib/client/sfx'
import * as hall from '@/lib/client/hall'
import { buildSegment, greeting, hash, orientation, type HallItem, type Segment } from '@/lib/hall/script'
import './hall-transmission.css'
import { hallMood, transmissionLook } from '@/lib/hall/look'
import { scopeFor } from '@/lib/hall/scope'
import { markSeenAction } from '@/app/actions/crawler'
import { logout } from '@/app/actions/auth'

export function Confetti({ count = 60 }: { count?: number }) {
  const colors = ['#ffd23f', '#b46bff', '#5ee06b', '#3fa7ff', '#ff5fa2', '#ff8a1f']
  return <div className="confetti" aria-hidden="true">{Array.from({ length: count }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, background: colors[i % colors.length], animationDelay: `${(i % 12) * 0.06}s`, animationDuration: `${1.3 + (i % 5) * 0.2}s` }} />)}</div>
}

function useHall() { return useSyncExternalStore(hall.subscribe, hall.getState, hall.getServerState) }
function usePrefs() {
  const [p, setP] = useState<Prefs | null>(null)
  useEffect(() => {
    setP(loadPrefs())
    const on = (e: Event) => setP((e as CustomEvent<Prefs>).detail)
    window.addEventListener('d404-prefs', on)
    return () => window.removeEventListener('d404-prefs', on)
  }, [])
  return p
}
// Per-crawler orientation flag under a hashed id (no raw user id in storage key names). The old raw-id key
// is migrated once so nobody hears orientation twice.
const orientedKey = (u: string) => {
  const k = `d404-hall-oriented-v2:${scopeFor(u, 'orientation')}`
  try { const legacy = `d404-hall-oriented-${u}`; const v = localStorage.getItem(legacy); if (v) { localStorage.setItem(k, v); localStorage.removeItem(legacy) } } catch { /* ignore */ }
  return k
}

/**
 * H.A.L.L. Monitor, live: polls the System feed, turns each announcement into a spoken, captioned segment
 * and plays them one at a time in priority order. Also runs first-time orientation and the daily greeting.
 */
// Free tier: the feed is each student's one steady poll (15 s). While the teacher has the class in the
// "Check for understanding" phase and no checkpoint is open yet, it speeds up to 5 s so a new Live Checkpoint
// appears within seconds; once one is open, the checkpoint panel polls it directly.
const FEED_MS = 15000, FEED_CFU_MS = 5000

export function Announcer({ crawlerName, userKey, seasonKey, hold = false }: { crawlerName: string; userKey: string; seasonKey: string | null; hold?: boolean }) {
  const s = useHall()
  const prefs = usePrefs()
  const cursor = useRef('0')
  const router = useRouter()
  const pathname = usePathname()
  const [party, setParty] = useState(false)

  // A self-registered crawler's character creator is its own guided orientation (hold, from the server): H.A.L.L.'s
  // orientation and greeting wait until it is finished or set aside, then play once on the next page.
  const inCreator = hold
  useEffect(() => {
    hall.install()
    // Load only this crawler's (and this season's) history; a different crawler on this device is cleared first.
    hall.setIdentity(userKey, seasonKey)
    if (inCreator) return
    try {
      // Orientation repeats on each visit until it has actually played (or been skipped) once.
      if (!localStorage.getItem(orientedKey(userKey))) { hall.daysAwayAndTouch(); hall.enqueue([orientation(crawlerName)]) }
      else hall.enqueue([greeting(crawlerName, new Date(deviceNow()), { daysAway: hall.daysAwayAndTouch() })])
    } catch { /* storage blocked: skip greetings */ }
  }, [crawlerName, userKey, seasonKey, inCreator])
  useEffect(() => {
    if (!s.history.some(h => h.key === orientation(crawlerName).key)) return
    try {
      if (localStorage.getItem(orientedKey(userKey))) return
      localStorage.setItem(orientedKey(userKey), new Date().toISOString())
      hall.markPlayed(greeting(crawlerName, new Date(deviceNow())).key) // orientation replaces today's greeting
    } catch { /* ignore */ }
  }, [s.history, crawlerName, userKey])

  useEffect(() => {
    let alive = true, timer: ReturnType<typeof setTimeout>, busy = false, checkpointSeen = '|', fast = false
    const tick = async () => {
      if (busy) return
      if (document.hidden) return // free tier: no requests from background tabs; resumes on visibilitychange
      busy = true; clearTimeout(timer)
      try {
        const r = await fetch(`/api/feed?after=${cursor.current}`, { cache: 'no-store' })
        if (r.ok) {
          const data = await r.json() as { items: HallItem[]; cursor: string; cfuActive?: boolean; checkpoint?: boolean; checkpointKey?: string; phase?: string; classroomQuiet?: boolean }
          if (data.checkpointKey && data.checkpointKey !== checkpointSeen) wakePollers(CHECKPOINT_WAKE)
          checkpointSeen = data.checkpointKey ?? '|'
          fast = data.phase === 'cfu' && !data.checkpoint
          setClassQuiet(Boolean(data.classroomQuiet))
          if(data.classroomQuiet) hall.archiveQuiet([])
          // A timed Live Checkpoint is open for this class: hold narration until it closes.
          hall.hold('cfu-feed', Boolean(data.cfuActive))
          const first = cursor.current === '0'
          cursor.current = data.cursor
          if (alive && data.items.length) {
            if(data.classroomQuiet) hall.archiveQuiet(data.items.map(buildSegment))
            else hall.enqueue(data.items.map(buildSegment))
            markSeenAction().catch(() => {}) // page closed or offline: the messages were shown; the marker is sent again next time
            if (!first) router.refresh()
          }
        }
      } catch { /* offline: try again later */ }
      busy = false
      if (alive && !document.hidden) timer = setTimeout(tick, fast ? FEED_CFU_MS : FEED_MS)
    }
    void tick()
    const onVisible = () => { if (!document.hidden) void tick() }
    document.addEventListener('visibilitychange', onVisible)
    const off = hall.onNudge(() => { setTimeout(() => void tick(), 250) })
    return () => { alive = false; clearTimeout(timer); off(); document.removeEventListener('visibilitychange', onVisible); setClassQuiet(true); hall.hold('cfu-feed', false) }
  }, [router])

  const cur = s.current
  const showParty = Boolean(cur?.celebrate && s.revealed && prefs && !prefs.quiet && !reducedMotion())
  useEffect(() => {
    if (!showParty) return
    setParty(true)
    const t = setTimeout(() => setParty(false), 2400)
    return () => clearTimeout(t)
  }, [showParty, cur?.key])

  if (!cur || hall.isHeld()) return null
  const subtitles = prefs?.subtitles !== false
  const title = s.revealed ? cur.headline : cur.kind === 'achievement' ? 'NEW ACHIEVEMENT: ???' : cur.headline
  const big = cur.tier !== 'toast'
  const long = cur.body.length > 240 && cur.lines.length > 3
  const look = transmissionLook(cur)
  // Roughly one transmission in seven arrives with a harmless "signal glitch" on the header. Deterministic per
  // announcement, so a replay looks the same. Purely visual and disabled with reduced motion.
  const glitch = hash(cur.key) % 7 === 3
  // The glitch face shows only before the line starts; then H.A.L.L. "recovers" into the real mood.
  const mood = hallMood(cur, { revealed: s.revealed, glitch: glitch && s.line < 0 })
  const faceSize = cur.tier === 'spotlight' ? 96 : cur.tier === 'stage' ? 80 : 60
  return (
    <>
      {party && !prefs?.quiet && <Confetti />}
      <div className={`toasts${pathname === '/crawler/inventory' ? ' inventory-announcement' : ''}`} data-hall-tier={cur.tier}>
        <section key={cur.key} className={`toast hall tx ${cur.tier} tx-${look.style}${cur.rarity ? ` r-${cur.rarity}` : ''}${s.revealed ? ' is-revealed' : ''}${s.speaking ? ' is-speaking' : ''}${prefs?.quiet ? ' tx-quiet' : ''}`}
          aria-label="H.A.L.L. Monitor announcement">
          <div className="tx-bar">
            <span className={`tx-label mono${glitch ? ' tx-glitch' : ''}`} data-text={look.label}>{look.label}</span>
            <span className="tx-air mono">
              <span className="tx-wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>
              {s.speaking ? 'On air' : prefs?.quiet ? 'Quiet mode' : s.needsTap ? 'Sound paused' : 'Live'}{s.waiting ? ` · ${s.waiting} waiting` : ''}
            </span>
          </div>
          <div className={`hall-face${s.speaking ? ' talking' : ''}`}>
            <span className="tx-halo" aria-hidden="true" />
            {HALL_PORTRAIT ? <img className="tx-portrait" src={HALL_PORTRAIT} alt="" width={faceSize} height={faceSize} /> : <HallAvatar mood={mood} speaking={s.speaking} size={faceSize} decorative />}
          </div>
          <div className="hall-copy">
            <div className={`h${s.revealed ? ' revealed' : ' pending'}`}>{title}</div>
            {long ? (
              // Long segments (orientation) show one part at a time so the card never covers a phone screen.
              <><div className="b">{cur.lines[Math.min(Math.max(s.line, 0), cur.lines.length - 1)]?.text}</div>
                <div className="tx-part mono">Part {Math.min(Math.max(s.line, 0) + 1, cur.lines.length)} of {cur.lines.length}</div></>
            ) : s.revealed && cur.body ? <div className="b">{cur.body}</div> : null}
            {!long && subtitles && s.speaking && s.caption ? <p className="hall-caption" aria-hidden="true">{s.caption}</p> : null}
            <p className="sr-only" role="status" aria-live="polite">{s.revealed ? `${cur.headline}. ${cur.body}` : 'Incoming announcement.'}</p>
            {s.needsTap ? <button className="btn xs primary hall-tap" onClick={() => hall.unlock()}>Tap anywhere to hear H.A.L.L.</button> : null}
          </div>
          <div className="hall-actions">
            <button className="btn xs ghost" aria-label="Skip announcement" onClick={() => hall.skip()}>Skip</button>
            {s.waiting > 1 ? <button className="btn xs ghost" aria-label="Skip all waiting announcements" onClick={() => hall.skipAll()}>Skip all</button> : null}
            {prefs ? <button className="btn xs ghost" aria-pressed={!prefs.voice} aria-label={prefs.voice ? 'Turn H.A.L.L. voice off' : 'Turn H.A.L.L. voice on'}
              onClick={() => { const v = !prefs.voice; savePrefs({ ...prefs, voice: v }); if (v) hall.unlock() }}>{prefs.voice ? 'Voice on' : 'Voice off'}</button> : null}
          </div>
        </section>
      </div>
    </>
  )
}

/** Exit button that also clears this crawler's H.A.L.L. data from a shared device before signing out. */
export function SignOutButton({ className = 'btn sm ghost', label = 'Exit' }: { className?: string; label?: string }) {
  return <form action={logout} onSubmit={() => { hall.signOut(); try { clearBellDrafts(sessionStorage) } catch {} }}><button className={className}>{label}</button></form>
}

/** Top-bar button: H.A.L.L.'s sound controls, recent announcements with replay, and orientation. */
export function HallButton({ crawlerName }: { crawlerName: string }) {
  const [open, setOpen] = useState(false)
  const s = useHall()
  return (
    <>
      <button className="btn sm ghost" onClick={() => { hall.unlock(); setOpen(true) }} aria-label="H.A.L.L. Monitor: sound, subtitles and replays">
        H.A.L.L.{s.waiting ? ` · ${s.waiting}` : ''}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="H.A.L.L. Monitor">
        <div className="stack">
          <AudioControls test />
          <div>
            <div className="kicker">Recent announcements</div>
            {s.history.length ? (
              <ul className="plain hall-history" aria-label="Recent announcements">
                {s.history.slice(0, 8).map(h => <HistoryRow key={h.key} seg={h} />)}
              </ul>
            ) : <p className="dim">Nothing yet. H.A.L.L. is warming up its voice.</p>}
          </div>
          <div className="row">
            <button className="btn sm" onClick={() => hall.replay(orientation(crawlerName))}>Replay orientation</button>
            <Link className="btn sm ghost" href="/crawler/feed" onClick={() => setOpen(false)}>Full System Feed</Link>
          </div>
        </div>
      </Modal>
    </>
  )
}
function HistoryRow({ seg }: { seg: Segment }) {
  return (
    <li className="row" style={{ justifyContent: 'space-between', gap: '.6rem' }}>
      <span style={{ minWidth: 0 }}><strong style={{ fontSize: '.9rem' }}>{seg.headline}</strong></span>
      <button className="btn xs" aria-label={`Replay: ${seg.headline}`} onClick={() => hall.replay(seg)}>Replay</button>
    </li>
  )
}

/** Replay button for any stored announcement (System Feed). */
export function ReplayButton({ item }: { item: HallItem }) {
  return <button className="btn xs" aria-label={`Replay: ${item.headline}`} onClick={() => hall.replay(buildSegment(item))}>Replay</button>
}
