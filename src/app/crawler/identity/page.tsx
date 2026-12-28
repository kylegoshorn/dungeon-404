import Link from 'next/link'
import { redirect } from 'next/navigation'
import '../cinematic.css'
import '../inventory/looks.css'
import { requireStudent } from '@/lib/auth'
import { getCrawler, getDashboard } from '@/lib/crawler-data'
import { Avatar, ContentArt, Glyph, type ContentLike } from '@/components/art'
import { CharacterStage, type StageLook } from '@/components/character-stage'
import { CharacterAttributes } from './attributes'
import { getDb } from '@/lib/db'
import { ascensionReady, ownProgress } from '@/lib/ascension/server'
import { raceBase } from '@/lib/ascension/race-attributes'
import { Keycard, LootCrate, type KeycardKind } from '@/components/game-art'
import { CompanionQuip } from '@/components/ticker'
import { paintedArt, crawlerPortraitPath } from '@/lib/art/painted'
import { appearanceFromPrefs } from '@/lib/art/appearance'
import { borderOf, sceneOf } from '@/lib/art/customize'
import { BRAND, weekForFloor, worldForFloor } from '@/lib/worlds'

export const metadata = { title: 'My Crawler' }

const SLOTS: [string, string][] = [['headwear', 'Headwear'], ['accessory', 'Accessory'], ['tool', 'Tool'], ['artifact', 'Artifact'], ['frame', 'Collected frame'], ['background', 'Portrait backdrop'], ['companion', 'Familiar'], ['title', 'Title']]
const KEYS: [string, string, KeycardKind][] = [['copper_key', 'Copper', 'copper'], ['jade_key', 'Jade', 'jade'], ['crystal_key', 'Crystal', 'crystal']]
const CACHE_BOX = { id: 'box-slightly-better', tier: 2, color: '#4fd18b', label: 'STD-02+', name: 'Loot cache' }

/** The character's own page: portrait, level, equipment, familiar, achievements and what unlocks next. No classwork here. */
export default async function MyCrawler() {
  const user = await requireStudent()
  const c = (await getCrawler(user.id))!
  const startPrefs = (c.s.prefs ?? {}) as Record<string, unknown>
  if (startPrefs.createCharacter === true && startPrefs.onboarding === 'pending') redirect('/crawler/welcome')
  const d = await getDashboard(c)
  const db = await getDb()
  const progress = (await ascensionReady(db)) ? await db.tx(q => ownProgress(q, user)) : null
  const s = c.s
  const week = weekForFloor(c.floor), world = worldForFloor(c.floor)
  const raceArt = (c.race?.data?.art as string) ?? null
  const appearance = appearanceFromPrefs(s.prefs)
  const border = borderOf(s.prefs), scene = sceneOf(s.prefs)
  const portrait = crawlerPortraitPath(raceArt, appearance) ?? (c.race ? paintedArt(c.race.id as string) : undefined)
  const companion = c.equipped.companion
  const keys = KEYS.filter(([k]) => s[k]).length
  const pct = c.progress.pct
  const chooser = (c.canChooseRace && !s.race_id) || (c.canChooseClass && !s.class_id)
  const worn = (slot: string) => c.equipped[slot] as ContentLike | undefined
  const look: StageLook = { raceArt, appearance, palette: s.palette, border: border.color, backdrop: c.backdrop, frame: worn('frame'), background: worn('background'), headwear: worn('headwear'), accessory: worn('accessory'), tool: worn('tool'), artifact: worn('artifact'), companion: worn('companion'), aura: c.aura, platform: c.platform }
  // Without a portrait painting there is nothing to fit equipment to, so the approved picture stays.
  const fitted = c.premium.fitted && !!portrait
  const quips = c.cfg.companionQuips ? ((companion?.data?.quips as string[]) ?? []) : []

  return (
    <div className="cx" style={{ ['--world' as string]: world.accent, ['--world-glow' as string]: world.glow }}>
      {/* ------------------------------------------------------------ stage */}
      <section className="cx-stage" aria-labelledby="cx-name">
        <div className={'cx-backdrop scene-' + scene.key} aria-hidden="true" style={scene.key === 'the-void' ? undefined : { backgroundImage: `url(${scene.image ?? c.worldImage})`, backgroundPosition: scene.position }} />
        <div className="cx-haze" aria-hidden="true" />

        <div className="cx-identity">
          <p className="cx-presents">{BRAND.presenter} · {BRAND.title}</p>
          <p className="cx-location"><span>World {world.number}</span> {world.name} <span>Week {week}</span></p>
          <h1 id="cx-name" className="cx-name">{s.crawler_name}</h1>
          <p className="cx-title">{c.title}</p>
          <p className="cx-build"><strong>{c.race?.name ?? 'Unregistered Crawler'}</strong><i aria-hidden="true">/</i><strong>{c.klass?.name ?? 'Unemployed'}</strong></p>
          {c.combo ? <p className="cx-combo">{c.combo}</p> : null}

          <div className="cx-xp" role="group" aria-label="Level and experience">
            <div className="cx-level" aria-hidden="true"><small>LVL</small>{c.progress.level}</div>
            <div className="cx-xp-track">
              <div className="cx-xp-meta"><span>Level {c.progress.level}{c.progress.max ? ' · Max' : ''}</span><span>{c.progress.max ? 'Maximum level reached' : `${c.progress.needed} XP to level ${c.progress.level + 1}`}</span></div>
              <div className="cx-xp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Progress to next level">
                <span style={{ ['--pct' as string]: `${pct}%` }} />
                {Array.from({ length: 9 }, (_, i) => <i key={i} style={{ left: `${(i + 1) * 10}%` }} />)}
              </div>
              <div className="cx-xp-meta dim"><span>{s.xp} total XP</span><span>{s.salvage} salvage</span></div>
            </div>
          </div>
          <div className="cx-actions">
            {progress && <Link className={'btn sm' + (progress.unspent ? ' primary' : '')} href="#attributes">{progress.unspent ? `Allocate Stat Points · ${progress.unspent}` : 'Attributes'}</Link>}
            <Link className={'btn sm' + (progress?.unspent ? '' : ' primary')} href="/crawler/character">Race, class and look</Link>
            <Link className="btn sm" href="/crawler/inventory#equipment">Customize</Link>
          </div>
        </div>

        <figure className="cx-hero" style={{ ['--border' as string]: border.color }} aria-label={`${s.crawler_name}, ${c.race?.name ?? 'crawler'}`}>
          <div className="cx-pedestal" aria-hidden="true"><i /><i /><i /></div>
          {c.backdrop && <span className={'cx-window scene-' + c.backdrop.key} data-backdrop={c.backdrop.key} aria-hidden="true" style={c.backdrop.image ? { backgroundImage: `url(${c.backdrop.image})`, backgroundPosition: scene.position } : undefined} />}
          {fitted
            ? <span className="cx-portrait"><CharacterStage {...look} layout="hero" pixels={430} label="" /></span>
            : portrait
            ? <img className="cx-portrait" src={portrait} alt="" width={208} height={208} />
            : <span className="cx-portrait"><Avatar size={260} raceArt={raceArt} appearance={appearance} palette={s.palette} label="" /></span>}
          {c.klass ? <span className="cx-emblem"><ContentArt item={c.klass as ContentLike} size={64} /></span> : null}
          {companion ? (
            <div className="cx-companion">
              <ContentArt item={companion as ContentLike} size={76} />
              <CompanionQuip name={companion.name as string} quips={quips} />
            </div>
          ) : null}
        </figure>

        <aside className="cx-instruments" aria-label="Crawler status">
          <div className="cx-inst">
            <span className="cx-k">Keycards · {keys}/3</span>
            <div className="cx-keys">
              {KEYS.map(([k, n, kind]) => <span key={k} className={s[k] ? 'on' : ''} title={`${n} keycard${s[k] ? '' : ' (not yet earned)'}`}><Keycard kind={kind} earned={Boolean(s[k])} size={64} label={false} /></span>)}
            </div>
          </div>
          <Link href="/crawler/loot" className={`cx-inst cx-loot ${c.unopened ? 'ready' : ''}`}>
            <span className="cx-k">Loot cache</span>
            <span className="cx-crate" aria-hidden="true"><LootCrate box={CACHE_BOX} size={58} state="closed" /></span>
            <span className="cx-v">{c.unopened}<small>{c.unopened === 1 ? 'box ready' : 'boxes ready'}</small></span>
          </Link>
        </aside>
      </section>

      {chooser ? (
        <Link href="/crawler/character" className="cx-callout">
          <Glyph glyph="sparkle" color="#ffc177" accent="#b46bff" size={40} />
          <span><strong>{!s.race_id && c.canChooseRace ? 'Choose your race' : 'Choose your class'}</strong> The Office of Questionable Qualifications is ready for you.</span>
          <span className="btn sm primary">Begin</span>
        </Link>
      ) : !c.raceConfirmed && c.season ? (
        <Link href="/crawler/character" className="cx-callout">
          <Glyph glyph="sparkle" color="#ffc177" accent="#b46bff" size={40} />
          <span><strong>Your race is open for {c.season.name as string}</strong> Keep {c.race?.name ?? 'your race'} or pick a new one. Once confirmed, it stays for the quarter.</span>
          <span className="btn sm primary">Decide</span>
        </Link>
      ) : null}

      {progress && <CharacterAttributes initial={progress} base={raceBase(s.race_id)} race={(c.race?.name as string) ?? null} klass={(c.klass?.name as string) ?? null} level={s.level} />}

      <section className="me-gear" aria-labelledby="gear-h">
        <header className="cx-head"><h2 id="gear-h">Equipment and cosmetics</h2><Link className="btn xs" href="/crawler/inventory#equipment">Change</Link></header>
        <div className="me-gear-row"><div className="me-card">{fitted ? <CharacterStage {...look} size={208} pixels={208} label="Your portrait" /> : <Avatar size={150} raceArt={raceArt} appearance={appearance} palette={s.palette} border={border.color} backdrop={c.backdrop} headwear={c.equipped.headwear as ContentLike | undefined} accessory={c.equipped.accessory as ContentLike | undefined} frameArt={c.equipped.frame?.data?.art as string} backgroundArt={c.equipped.background?.data?.art as string} label="Your portrait" />}<small>{border.name} border{c.backdrop ? ` · ${scene.name}` : ''}</small></div>
        <ul>{SLOTS.map(([slot, label]) => { const it = c.equipped[slot]; return <li key={slot}><span className="me-gear-art">{it ? <ContentArt item={it as ContentLike} size={56} /> : <em aria-hidden="true">+</em>}</span><span><small>{label}</small><strong>{(it?.name as string) ?? 'None equipped'}</strong></span></li> })}</ul></div>
      </section>

      <div className="cx-ops">
        <div className="cx-plane">
          <section aria-labelledby="ach-h">
            <header className="cx-head"><h2 id="ach-h">Recent Achievements</h2>{c.cfg.achievements.on ? <Link className="btn xs" href="/crawler/achievements">All</Link> : <Link className="btn xs" href="/crawler/codex?tab=achievement">Codex</Link>}</header>
            {d.achievements.length ? <ul className="cx-medals">{d.achievements.map(a => <li key={a.id as string}><ContentArt item={a as ContentLike} size={52} /><span><strong>{a.name as string}</strong><small>{a.description as string}</small></span></li>)}</ul>
              : <p className="muted">None yet. The System is watching (supportively).</p>}
          </section>
        </div>
        <div className="cx-side">
          <section aria-labelledby="next-h">
            <header className="cx-head"><h2 id="next-h">Upcoming unlocks</h2></header>
            <ol className="cx-track">
              {d.upcoming.map(u => <li key={u.label}><b>Lv {u.at}</b><span>{u.label}</span></li>)}
              {!d.upcoming.length && <li><span>Everything unlocked. Show-off.</span></li>}
            </ol>
          </section>
          {d.ranking && (
            <section className="cx-rank" aria-labelledby="rank-h">
              <header className="cx-head"><h2 id="rank-h">Class Rankings</h2></header>
              <ol>{d.ranking.map((r, i) => <li key={`${r.tag}-${i}`} className={r.you ? 'me' : ''}><b>#{r.rank}</b><span>{r.tag}</span><em>Lv {r.level} · {r.xp} XP</em></li>)}</ol>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
