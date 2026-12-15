'use client'
// New crawler orientation: five short cards, skippable at any point. No audio; motion follows reduced-motion and quiet mode.
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { HallAvatar } from '@/components/hall-avatar'
import { chooseTagAction, finishOnboardingAction } from '@/app/actions/onboarding'
import { AppearancePicker } from '@/components/appearance-picker'
import type { Appearance } from '@/lib/art/appearance'

const STEPS = ['Welcome', 'Crawler name', 'Your look', 'How it works', 'Where to go']

export function Welcome({ crawlerName, classroom, teacher, tags, identityOpen, hasRace, appearance, palette, raceArt, raceName }: { crawlerName: string; classroom: string; teacher: string; tags: string[]; identityOpen: boolean; hasRace: boolean; appearance: Appearance | null; palette: string; raceArt: string | null; raceName: string | null }) {
  const router = useRouter()
  const [step, setStep] = useState(0), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const [name, setName] = useState(crawlerName), [renamed, setRenamed] = useState(false)
  async function finish(state: 'done' | 'skipped') {
    setBusy(true)
    const r = await finishOnboardingAction(state)
    if (r.ok) router.push('/crawler'); else { setErr(r.error); setBusy(false) }
  }
  async function pick(tag: string) {
    setBusy(true); setErr('')
    const r = await chooseTagAction(tag)
    if (r.ok) { setName(r.data.tag); setRenamed(true) } else setErr(r.error)
    setBusy(false)
  }
  return (
    <section className="panel stack" aria-labelledby="ob-h" style={{ maxWidth: 760, margin: '0 auto' }}>
      <div className="row" style={{ alignItems: 'flex-start', gap: '1rem' }}>
        <HallAvatar mood={step === 0 ? 'excited' : 'neutral'} size={72} />
        <div className="grow">
          <div className="kicker">New crawler orientation · {step + 1} of {STEPS.length}</div>
          <h1 id="ob-h" style={{ margin: '.2rem 0' }}>{STEPS[step]}</h1>
        </div>
        <button type="button" className="btn sm ghost" disabled={busy} onClick={() => void finish('skipped')}>Skip orientation</button>
      </div>

      {step === 0 && <div className="stack">
        <p><strong>H.A.L.L.:</strong> “Welcome to Dungeon 404, crawler. I monitor the halls. You do the learning. The dungeon keeps score.”</p>
        <p>You are signed in to <strong>{classroom}</strong> with {teacher}.</p>
        <p className="notice">If that is not your class, stop here and tell your teacher. Only use your own crawler name and code, and sign out when you finish on a shared iPad.</p>
      </div>}

      {step === 1 && <div className="stack">
        <p>Your crawler name is <strong>{name}</strong>. It is what classmates see, and it is also how you sign in.</p>
        {tags.length > 0 && !renamed && <>
          <p>You can trade it once now for one of these names, or keep it.</p>
          <div className="row" role="group" aria-label="Suggested crawler names" style={{ flexWrap: 'wrap', gap: '.4rem' }}>
            {tags.map(t => <button key={t} type="button" className="btn sm" disabled={busy} onClick={() => void pick(t)}>{t}</button>)}
          </div>
        </>}
        {renamed && <p className="notice ok" role="status">Done. From now on, sign in as <strong>{name}</strong> with the same code. Write it on your sign-in card.</p>}
        {!tags.length && !renamed && <p className="muted">Your teacher can help if you want a different name.</p>}
      </div>}

      {step === 2 && <div className="stack">
        <p><strong>Choose your character.</strong> Pick the boy or girl character art for your crawler.</p>
        <AppearancePicker current={appearance} palette={palette} raceArt={raceArt} raceName={raceName} compact />
        <p>Your race, class and cosmetics are how your crawler looks. Nothing here costs anything, and none of it affects grades.</p>
        {identityOpen ? <p><Link className="btn primary" href="/crawler/character">Choose your {hasRace ? 'class' : 'race and class'}</Link> <span className="muted">You can come back to the orientation from your dashboard.</span></p>
          : <p className="muted">Races and classes unlock as you level up. Frames, backdrops and titles come from loot and achievements; equip them in <Link href="/crawler/inventory">Inventory</Link>.</p>}
      </div>}

      {step === 3 && <ul className="list">
        <li><strong>XP</strong> comes from classwork your teacher records. It raises your level and moves you down the floors.</li>
        <li><strong>Keycards</strong> (copper, jade, crystal) mark big milestones. Each one unlocks a loot reward once per season.</li>
        <li><strong>Achievements</strong> are permanent. They stay on your profile every quarter.</li>
        <li><strong>Objectives</strong> on your dashboard are the real assignments. Do those first; the dungeon follows the learning.</li>
      </ul>}

      {step === 4 && <ul className="list">
        <li><Link href="/crawler">Dashboard</Link> — your objectives, current floor and announcements.</li>
        <li><strong>Bell Work</strong> — when class starts, today's question appears at the top of your <Link href="/crawler">dashboard</Link>. It opens 15 minutes before the bell and is on time until 3 minutes after.</li>
        <li><Link href="/crawler/map">World map</Link> — the floors and bosses for this season.</li>
        <li><Link href="/crawler/loot">Loot</Link> and <Link href="/crawler/inventory">Inventory</Link> — open rewards and equip items.</li>
        <li><Link href="/crawler/showcase">Showcase</Link> and <Link href="/crawler/legends">Hall of Legends</Link> — class work and recognition.</li>
        <li>Live checkpoints and the Broadcast Room appear on your dashboard when your teacher opens them.</li>
      </ul>}

      {err && <p className="notice err" role="alert">{err}</p>}
      <div className="row">
        <button type="button" className="btn" disabled={busy || step === 0} onClick={() => setStep(step - 1)}>Back</button>
        <span className="grow" />
        {step < STEPS.length - 1
          ? <button type="button" className="btn primary" disabled={busy} onClick={() => setStep(step + 1)}>Next</button>
          : <button type="button" className="btn primary" disabled={busy} onClick={() => void finish('done')}>Start crawling</button>}
      </div>
    </section>
  )
}
