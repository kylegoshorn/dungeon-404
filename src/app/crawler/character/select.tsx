'use client'
import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Avatar, ClassEmblem, ContentArt, RarityBadge, SystemFace, type ContentLike } from '@/components/art'
import { Confetti } from '@/components/announcer'
import { RARITY, type Rarity } from '@/lib/art/kit'
import { COMBO_TEMPLATES, fill } from '@/lib/content/announcer'
import { chooseIdentityAction } from '@/app/actions/crawler'
import { play, reducedMotion } from '@/lib/client/sfx'
import { nudge } from '@/lib/client/hall'

type Opt = ContentLike & { rarity: string; description: string; available: boolean; requirement: string; data: Record<string, unknown> }
type Props = { appearance?: string | null; crawler: { name: string; level: number; palette: string; raceId: string | null; classId: string | null }; races: Opt[]; classes: Opt[]; raceUnlock: number; classUnlock: number; cooldownUntil: string | null; cooldownDays: number }

export function CharacterSelect({ appearance, crawler, races, classes, raceUnlock, classUnlock, cooldownUntil, cooldownDays }: Props) {
  const router = useRouter()
  const firstTime = (!crawler.raceId && crawler.level >= raceUnlock) || (!crawler.classId && crawler.level >= classUnlock)
  const [intro, setIntro] = useState(firstTime)
  const [tab, setTab] = useState<'race' | 'class'>(!crawler.raceId || crawler.level < classUnlock ? 'race' : 'class')
  const [raceId, setRaceId] = useState<string | null>(crawler.raceId)
  const [classId, setClassId] = useState<string | null>(crawler.classId)
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState<null | { race?: Opt; klass?: Opt }>(null)
  const [pending, start] = useTransition()
  const race = races.find(r => r.id === raceId)
  const klass = classes.find(k => k.id === classId)
  const [seed, setSeed] = useState(0)
  const combo = useMemo(() => race && klass ? fill(COMBO_TEMPLATES[(seed + race.name.length + klass.name.length) % COMBO_TEMPLATES.length], { race: race.name, class: klass.name, raceAbility: String(race.data.ability), classAbility: String(klass.data.ability) }) : null, [race, klass, seed])
  const list = (tab === 'race' ? races : classes).filter(o => o.name.toLowerCase().includes(query.toLowerCase()))
  const changed = raceId !== crawler.raceId || classId !== crawler.classId
  const locked = crawler.level < raceUnlock

  const randomize = () => {
    const rs = races.filter(r => r.available), ks = classes.filter(k => k.available)
    if (rs.length) setRaceId(rs[Math.floor(Math.random() * rs.length)].id)
    if (ks.length) setClassId(ks[Math.floor(Math.random() * ks.length)].id)
    setSeed(s => s + 1); play('select')
  }
  const confirm = () => start(async () => {
    setError('')
    const r = await chooseIdentityAction(raceId !== crawler.raceId ? raceId : null, classId !== crawler.classId ? classId : null)
    if (!r.ok) { setError(r.error); play('error'); return }
    play('achievement')
    setDone({ race: raceId !== crawler.raceId ? race : undefined, klass: classId !== crawler.classId ? klass : undefined })
    nudge() // H.A.L.L. picks up the stored announcement right away (one voice, no duplicates)
    router.refresh()
  })

  if (locked) return (
    <section className="panel system-panel"><SystemFace expression="suspicious" size={130} /><div><div className="headline">IDENTITY PAPERWORK NOT YET AVAILABLE</div><p className="body">Race selection unlocks at level {raceUnlock}. Class selection unlocks at level {classUnlock}. You are level {crawler.level}. Keep crawling — the Office of Questionable Qualifications is very excited to meet you.</p><Link className="btn" href="/crawler">Back to Interface</Link></div></section>
  )

  if (intro) return (
    <section className="panel system-panel" style={{ minHeight: '50vh' }}>
      <SystemFace expression="excited" size={170} />
      <div className="stack">
        <div className="headline" style={{ fontSize: '1.5rem' }}>MILESTONE REACHED: {!crawler.raceId ? 'THE IDENTITY CRISIS' : 'GAINFUL EMPLOYMENT'}</div>
        <p className="body">Attention, {crawler.name}. You have reached level {crawler.level}. By order of the Office of Questionable Qualifications, you are now eligible to choose {!crawler.raceId ? 'a fictional race' : 'a character class'}. All options are cosmetic. None of them affect your grades. Several of them are a potato.</p>
        <p className="body">You can preview every option before deciding, and you can change your mind later (after a short {cooldownDays}-day cooldown, at no cost).</p>
        <div className="row"><button className="btn primary" onClick={() => { setIntro(false); play('select') }}>Open the selection chamber</button></div>
      </div>
    </section>
  )

  return (
    <div className="stack">
      {done && !reducedMotion() && <Confetti count={90} />}
      {done && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Selection confirmed">
          <div className="reveal panel">
            <SystemFace expression="excited" size={110} />
            <div className="spotlight pop"><Avatar raceArt={(race?.data.art as string) ?? null} appearance={appearance} palette={crawler.palette} size={200} /></div>
            <div className="headline mono" style={{ color: 'var(--term)', fontWeight: 800 }}>IDENTITY CONFIRMED</div>
            <h2 style={{ margin: 0 }}>{crawler.name}: {race?.name ?? 'Crawler'} {klass?.name ?? ''}</h2>
            {done.klass && <p className="muted">{String(done.klass.data.intro)}</p>}
            {combo && <p className="muted">{combo}</p>}
            <div className="row" style={{ justifyContent: 'center' }}><Link className="btn primary" href="/crawler">Return to Crawler Interface</Link><button className="btn ghost" onClick={() => setDone(null)}>Keep browsing</button></div>
          </div>
        </div>
      )}
      <div className="page-head"><div><div className="kicker">Selection Chamber</div><h1>Choose Your Fictional Identity</h1></div><div className="row"><button className="btn" onClick={randomize}>Randomize suggestion</button></div></div>
      {cooldownUntil && <p className="notice warn">You changed your identity recently. You can preview anything, and changes unlock again on {new Date(cooldownUntil).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}. No cost — ever.</p>}
      <div className="select-stage">
        <aside className="panel preview" aria-label="Preview">
          <div className="spotlight"><Avatar raceArt={(race?.data.art as string) ?? null} appearance={appearance} palette={crawler.palette} size={210} label="Preview portrait" /></div>
          <div className="row" style={{ justifyContent: 'center' }}><ClassEmblem klass={klass} size={64} /><div style={{ textAlign: 'left' }}><div className="display-font" style={{ fontSize: '1.1rem' }}>{race?.name ?? 'No race yet'}</div><div className="mono" style={{ color: 'var(--gold)' }}>{klass?.name ?? (crawler.level >= classUnlock ? 'Choose a class' : `Class unlocks at level ${classUnlock}`)}</div></div></div>
          {race && <p className="muted" style={{ marginTop: '.6rem' }}><strong>{String(race.data.ability)}:</strong> {String(race.data.abilityText)}</p>}
          {klass && <p className="muted"><strong>{String(klass.data.ability)}:</strong> {String(klass.data.abilityText)}</p>}
          {combo && <p className="notice">{combo}</p>}
          {error && <p className="notice err" role="alert">{error}</p>}
          <button className="btn primary" style={{ width: '100%' }} disabled={!changed || pending || (!!cooldownUntil && ((!!crawler.raceId && raceId !== crawler.raceId) || (!!crawler.classId && classId !== crawler.classId)))} onClick={confirm}>{pending ? 'Filing paperwork…' : changed ? 'Confirm selection' : 'Select a card to change'}</button>
          <p className="dim" style={{ marginTop: '.5rem' }}>Races and classes are fictional and cosmetic. They never affect grades or access to lessons.</p>
        </aside>
        <section className="panel">
          <div className="row" style={{ marginBottom: '.8rem' }}>
            <div className="tabs" role="tablist" style={{ margin: 0 }}>
              <button role="tab" aria-selected={tab === 'race'} className="btn sm" onClick={() => setTab('race')}>Races ({races.filter(r => r.available).length}/{races.length})</button>
              <button role="tab" aria-selected={tab === 'class'} className="btn sm" disabled={crawler.level < classUnlock} onClick={() => setTab('class')}>Classes {crawler.level < classUnlock ? `(Lv ${classUnlock})` : `(${classes.filter(k => k.available).length}/${classes.length})`}</button>
            </div>
            <span className="spacer" />
            <input aria-label="Search" placeholder="Search…" value={query} onChange={e => setQuery(e.target.value)} style={{ maxWidth: 200 }} />
          </div>
          <div className="card-grid">
            {list.map(o => {
              const r = RARITY[o.rarity as Rarity] ?? RARITY.common
              const selected = tab === 'race' ? o.id === raceId : o.id === classId
              return (
                <button key={o.id} className={`ccard ${o.available ? '' : 'locked'}`} aria-pressed={selected} disabled={!o.available} style={{ ['--rc' as string]: r.color, ['--rg' as string]: r.glow }}
                  onClick={() => { if (tab === 'race') setRaceId(o.id); else setClassId(o.id); play('select') }}>
                  {(tab === 'race' ? o.id === crawler.raceId : o.id === crawler.classId) && <span className="flag">CURRENT</span>}
                  <ContentArt item={o} size={92} appearance={appearance} />
                  <span className="nm">{o.name}</span>
                  <RarityBadge rarity={o.rarity} />
                  <span className="sub">{o.available ? String(o.data.ability) : `Unlocks: ${o.requirement}`}</span>
                </button>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
