'use client'
// Boy / girl character appearance. Static previews drawn in the browser (no image requests, no generation).
// Saving is free, repeatable, and changes art only.
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Avatar } from '@/components/art'
import { APPEARANCES, APPEARANCE_LABEL, type Appearance } from '@/lib/art/appearance'
import { appearanceArt } from '@/lib/art/painted'
import { chooseAppearanceAction } from '@/app/actions/onboarding'

type Props = { current: Appearance | null; palette: string; raceArt: string | null; raceName?: string | null; compact?: boolean }

export function AppearancePicker({ current, palette, raceArt, raceName, compact }: Props) {
  const router = useRouter()
  const [chosen, setChosen] = useState<Appearance | null>(current)
  const [err, setErr] = useState('')
  const [pending, start] = useTransition()
  const save = (a: Appearance) => {
    if (pending || a === chosen) return
    const before = chosen
    setChosen(a); setErr('')
    start(async () => {
      const r = await chooseAppearanceAction(a)
      if (!r.ok) { setChosen(before); setErr(r.error); return }
      router.refresh()
    })
  }
  // Preview the race portrait when that appearance's artwork exists; otherwise the recruit art for that appearance.
  const previewRace = (a: Appearance) => (raceArt && appearanceArt('race-' + raceArt, a) ? raceArt : null)
  const sharedRaceArt = !!raceArt && APPEARANCES.some(a => !appearanceArt('race-' + raceArt, a))
  return (
    <div className="stack appearance-picker" style={{ gap: '.6rem' }}>
      <div className="row" role="radiogroup" aria-label="Character appearance" style={{ gap: '.8rem', flexWrap: 'wrap' }}>
        {APPEARANCES.map(a => (
          <button key={a} type="button" role="radio" aria-checked={chosen === a} disabled={pending}
            className={`ccard appearance-card${chosen === a ? ' is-chosen' : ''}`} onClick={() => save(a)}
            style={{ minWidth: compact ? 130 : 160 }}>
            {chosen === a && <span className="flag">CHOSEN</span>}
            <Avatar raceArt={previewRace(a)} appearance={a} palette={palette} size={compact ? 110 : 140} label={`${APPEARANCE_LABEL[a]} character preview`} />
            <span className="nm">{APPEARANCE_LABEL[a]}</span>
          </button>
        ))}
      </div>
      <p className="dim" role="status" aria-live="polite">
        {pending ? 'Saving…' : chosen ? `Saved: ${APPEARANCE_LABEL[chosen]} character.` : 'Pick one. You can change it any time on your Character page.'}
        {' '}Free to change. It only changes your art; races, classes, XP and loot work the same for both.
      </p>
      {sharedRaceArt && <p className="dim">Your {raceName ?? 'race'} portrait uses shared artwork for now. It switches to your chosen appearance automatically when that artwork is added.</p>}
      {err && <p className="notice err" role="alert">{err}</p>}
    </div>
  )
}
