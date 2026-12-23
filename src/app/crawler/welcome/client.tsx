'use client'
// New crawler orientation + character creation: welcome → crawler name → race → look → preview & confirm → dashboard.
// Every choice is saved immediately (server actions on the signed-in student only), so an interrupted student resumes
// at the first unfinished step. No audio; motion follows reduced-motion and quiet mode. Built for iPad portrait/landscape.
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { HallAvatar } from '@/components/hall-avatar'
import { Avatar } from '@/components/art'
import { chooseTagAction, finishOnboardingAction, markOnboardingAction } from '@/app/actions/onboarding'
import { AppearancePicker } from '@/components/appearance-picker'
import { CharacterSelect } from '@/app/crawler/character/select'
import type { CharacterStudioProps } from '@/components/character-studio'
import { APPEARANCE_LABEL, type Appearance } from '@/lib/art/appearance'
import { NAME_RULES, checkCrawlerName } from '@/lib/intake/crawler-name'
import './welcome.css'

export type RaceCard = { id: string; name: string; description: string; art: string | null; available: boolean; requirement: string }
type Studio = Omit<CharacterStudioProps, 'appearance' | 'onConfirm' | 'onAppearanceChange' | 'onCommentary'>
type Props = {
  start: number; creating: boolean; crawlerName: string; classroom: string; teacher: string; tags: string[]; tagChosen: boolean
  level: number; raceUnlock: number; canChooseRace: boolean; races: RaceCard[]; studio: Studio
  appearance: Appearance | null; palette: string; raceArt: string | null; raceName: string | null; className: string | null
}
const STEPS = ['Welcome', 'Crawler name', 'Race', 'Your look', 'Confirm', 'How it works']

export function Welcome(p: Props) {
  const router = useRouter()
  const [step, setStep] = useState(Math.min(p.start, STEPS.length - 1)), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const [name, setName] = useState(p.crawlerName), [renamed, setRenamed] = useState(false), [typed, setTyped] = useState('')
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
  async function next() {
    setErr('')
    if (step === 0) await markOnboardingAction('welcomed')
    if (step === 1 && !renamed && !p.tagChosen && p.tags.length) await markOnboardingAction('keep')
    setStep(s => Math.min(s + 1, STEPS.length - 1))
    router.refresh()
  }
  const own = checkCrawlerName(typed.trim())
  const unlockedRaces = p.races.filter(r => r.available)
  return (
    <section className={`panel stack cc ${p.creating ? 'cc-create' : ''}`} aria-labelledby="ob-h">
      <div className="cc-head">
        <HallAvatar mood={step === 0 || step === 4 ? 'excited' : 'neutral'} size={72} />
        <div className="grow">
          <div className="kicker">{p.creating ? 'Create your crawler' : 'New crawler orientation'} · {step + 1} of {STEPS.length}</div>
          <h1 id="ob-h" style={{ margin: '.2rem 0' }}>{STEPS[step]}</h1>
          <ol className="cc-progress" aria-label="Progress">{STEPS.map((s, i) => <li key={s} className={i < step ? 'done' : i === step ? 'now' : ''} aria-current={i === step ? 'step' : undefined}><span className="sr-only">{s}</span></li>)}</ol>
        </div>
        <button type="button" className="btn sm ghost" disabled={busy} onClick={() => void finish('skipped')}>{p.creating ? 'Finish later' : 'Skip orientation'}</button>
      </div>

      {step === 0 && <div className="stack">
        <p><strong>H.A.L.L.:</strong> “Welcome to Dungeon 404, crawler. I monitor the halls. You do the learning. The dungeon keeps score.”</p>
        <p>You are signed in to <strong>{p.classroom}</strong> with {p.teacher}.</p>
        <p className="notice">If that is not your class, stop here and tell your teacher. Only use your own name and PIN, and sign out when you finish on a shared iPad.</p>
      </div>}

      {step === 1 && <div className="stack">
        <p>Your crawler name is <strong className="cc-name">{name}</strong>. Classmates see this name on leaderboards instead of your real name.</p>
        {p.tags.length > 0 && !renamed && <>
          <form className="cc-own" onSubmit={e => { e.preventDefault(); void pick(typed.trim()) }}>
            <label htmlFor="cc-own">Type your own crawler name</label>
            <div className="row"><input id="cc-own" value={typed} maxLength={20} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-describedby="cc-own-h" onChange={e => { setTyped(e.target.value); setErr('') }} />
              <button className="btn primary" disabled={busy || typed.trim().length < 3}>Use this name</button></div>
            <small id="cc-own-h">{NAME_RULES}{typed.trim().length >= 3 && !own.ok ? <strong> {own.reason}</strong> : null}</small>
          </form>
          <p>Or take one of these, or keep the one you have. You choose once; after that your teacher can change it.</p>
          <div className="cc-tags" role="group" aria-label="Suggested crawler names">
            {p.tags.map(t => <button key={t} type="button" className="btn" disabled={busy} onClick={() => void pick(t)}>{t}</button>)}
          </div>
        </>}
        {renamed && <p className="notice ok" role="status">Done. Your crawler name is now <strong>{name}</strong>. You still sign in with your first name, last initial and PIN.</p>}
        {!p.tags.length && !renamed && <p className="muted">Your teacher can help if you want a different name.</p>}
      </div>}

      {step === 2 && <div className="stack">
        {p.canChooseRace ? <>
          <p><strong>Choose your race.</strong> Pick from the races open to you, preview them, then confirm. You can come back to change it later (a short cooldown applies).</p>
          <CharacterSelect {...p.studio} appearance={p.appearance} />
        </> : <>
          <p><strong>Races unlock at level {p.raceUnlock}.</strong> You are level {p.level}. Here is who you could become. Earn XP in class and H.A.L.L. will tell you when the race gate opens.</p>
          <ul className="cc-races" aria-label="Races">
            {p.races.map(r => <li key={r.id} className={r.available ? '' : 'locked'}>
              <Avatar raceArt={r.art} appearance={p.appearance} palette={p.palette} size={96} label={`${r.name} preview`} />
              <strong>{r.name}</strong><span className="dim">{r.available ? 'Available' : `Unlocks: ${r.requirement}`}</span>
            </li>)}
          </ul>
          {unlockedRaces.length === 0 && <p className="muted">Your race, class and cosmetics never affect grades.</p>}
        </>}
      </div>}

      {step === 3 && <div className="stack">
        <p><strong>Choose your look.</strong> Pick the character art for your crawler. Free, and you can change it any time.</p>
        <AppearancePicker current={p.appearance} palette={p.palette} raceArt={p.raceArt} raceName={p.raceName} />
      </div>}

      {step === 4 && <div className="cc-confirm">
        <Avatar raceArt={p.raceArt} appearance={p.appearance} palette={p.palette} size={220} label={`${name} character preview`} />
        <dl className="cc-sheet">
          <dt>Crawler</dt><dd>{name}</dd>
          <dt>Class</dt><dd>{p.classroom}</dd>
          <dt>Race</dt><dd>{p.raceName ?? (p.canChooseRace ? 'Not chosen yet' : `Unlocks at level ${p.raceUnlock}`)}</dd>
          <dt>Look</dt><dd>{p.appearance ? APPEARANCE_LABEL[p.appearance] : 'Not chosen yet'}</dd>
          {p.className && <><dt>Specialization</dt><dd>{p.className}</dd></>}
          <dt>Level</dt><dd>{p.level}</dd>
        </dl>
        {!p.appearance && <p className="notice warn">Go back one step to choose your look, or confirm now and choose later in Character.</p>}
      </div>}

      {step === 5 && <ul className="list">
        <li><strong>XP</strong> comes from classwork your teacher records. It raises your level and moves you down the floors.</li>
        <li><strong>Bell Work</strong> appears at the top of <Link href="/crawler">Today</Link> when class starts. Your character is under <Link href="/crawler/identity">Crawler</Link>.</li>
        <li><strong>Keycards</strong> mark big milestones and unlock loot once per season. <strong>Achievements</strong> are permanent.</li>
        <li>Your <Link href="/crawler/character">Character</Link> page is where you change your race, class and look later.</li>
      </ul>}

      {err && <p className="notice err" role="alert">{err}</p>}
      <div className="row cc-nav">
        <button type="button" className="btn" disabled={busy || step === 0} onClick={() => setStep(step - 1)}>Back</button>
        <span className="grow" />
        {step === 4 ? <button type="button" className="btn primary" disabled={busy} onClick={() => void next()}>Confirm my crawler</button>
          : step < STEPS.length - 1 ? <button type="button" className="btn primary" disabled={busy} onClick={() => void next()}>Next</button>
          : <button type="button" className="btn primary" disabled={busy} onClick={() => void finish('done')}>Enter the dungeon</button>}
      </div>
    </section>
  )
}
