// The review boards: large pictures to decide from. They show and compare; only the buttons that name a decision save anything,
// and they use the same importer commands as the rest of the Center.
import { useState, type ReactNode } from 'react'
import { CharacterStage, type StageLook } from '@/components/character-stage'
import type { ContentLike } from '@/components/art'
import { compatOf, FAMILY_NAME, type Family } from '@/lib/art/production/compat'
import { withStaged } from '@/lib/art/production/preview'
import { CHOICES, FACES, LOOKS, REVEALS, REVEAL_MS, SEASON_BOARDS, VERDICTS, type Choice, type LookRarity, type RevealBoard, type Verdict } from '@/lib/art/production/boards'
import { CORE_SETS } from '@/lib/collections/core'
import { RACES } from '@/lib/content/races'
import { sized } from '@/lib/art/sizes'
import { RARITY, type Rarity } from '@/lib/art/kit'
import type { Data, Item, Row } from './main'
import './boards.css'

type Answer = { name: string; by?: string; why?: string; accept?: boolean }
type Props = { data: Data; busy: boolean; nameOf: (portrait: string) => string; settle: (a: Answer[]) => Promise<void>; decide: (ids: string[], choice: Choice, by: string, note: string) => Promise<void> }
const PARTS = [['wait', 'Waiting for your yes'], ['helmet', 'Helmet pilot'], ['looks', 'Characters by rarity'], ['ladder', 'Rarity side by side'], ['better', 'Better item pictures'], ['seasons', 'Planned seasons'], ['loot', 'Loot moments']] as const
const LOOK_NAMES = Object.keys(LOOKS) as LookRarity[], RAR = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'] as const
const HELMET = 'item-viking-helmet-of-indoor-voice', PILOTS = ['race-human-boy', 'race-robot-boy', 'race-raccoonfolk-boy', 'race-slime-boy']
const color = (r: string) => RARITY[r as Rarity]?.color ?? '#b9aede'
const Kind = ({ k, children }: { k: 'done' | 'new' | 'idea'; children: ReactNode }) => <span className={`rb-kind is-${k}`}>{children}</span>

export function Boards(p: Props) {
  const [part, setPart] = useState<(typeof PARTS)[number][0]>('wait'), waiting = p.data.jobs.filter(j => j.state.status === 'validated' && !j.state.integrated)
  return <div className="rb"><nav className="row" aria-label="Boards">{PARTS.map(([k, n]) => <button key={k} type="button" className="btn" aria-pressed={part === k} onClick={() => setPart(k)}>{n}{k === 'wait' && ` (${waiting.length})`}</button>)}</nav>
    <p className="rb-key"><Kind k="done">In the game</Kind><Kind k="new">New painting, needs your yes</Kind><Kind k="idea">Idea only, not in the game</Kind></p>
    {part === 'wait' && <Waiting {...p} waiting={waiting} />}{part === 'helmet' && <Helmet {...p} />}{part === 'looks' && <Looks {...p} />}{part === 'ladder' && <Ladder {...p} />}{part === 'better' && <Better {...p} />}{part === 'seasons' && <Seasons {...p} />}{part === 'loot' && <Loot {...p} />}
  </div>
}
const find = (d: Data, id?: string | null) => (id ? d.items.find(i => i.id === id) : undefined) as ContentLike | undefined
const who = (portrait: string) => ({ raceArt: compatOf(portrait)!.race?.slice(5) ?? null, appearance: compatOf(portrait)!.look })

/** All checked paintings, large, with one answer each and one button at the end. Nothing is chosen in advance. */
function Waiting({ data, waiting, busy, nameOf, settle }: Props & { waiting: Row[] }) {
  const [by, setBy] = useState(''), [pick, setPick] = useState<Record<string, 'yes' | 'no' | undefined>>({}), [why, setWhy] = useState<Record<string, string>>({}), [seen, setSeen] = useState<Record<string, boolean>>({})
  const chosen = waiting.filter(j => pick[j.name]), open = chosen.filter(j => pick[j.name] === 'no' ? !why[j.name]?.trim() : !!j.state.warnings?.length && !seen[j.name]), yes = chosen.filter(j => pick[j.name] === 'yes').length
  if (!waiting.length) return <p>No painting is waiting for a decision.</p>
  return <section className="stack"><p>Look at each pair and choose. Nothing is chosen in advance, and nothing goes into the game here: a yes only marks the painting as approved.</p>
    <div className="rb-wait">{waiting.map(j => <fieldset key={j.name} disabled={busy}><legend>{j.itemName}{j.type === 'equipped' && `, ${nameOf(j.portrait)}`}</legend><Pair j={j} data={data} />
      {j.state.warnings?.map(w => <p key={w}>Look at this: {w}</p>)}{!!j.state.warnings?.length && <label className="rb-check"><input type="checkbox" checked={!!seen[j.name]} onChange={e => setSeen(s => ({ ...s, [j.name]: e.target.checked }))} /> I looked at these points and they are fine</label>}
      <div className="row">{([['yes', 'Approve'], ['no', 'Needs correction'], [undefined, 'Not now']] as const).map(([v, n]) => <label key={n} className="rb-radio"><input type="radio" name={j.name} checked={pick[j.name] === v} onChange={() => setPick(s => ({ ...s, [j.name]: v }))} /> {n}</label>)}</div>
      {pick[j.name] === 'no' && <label>What has to change<input value={why[j.name] ?? ''} maxLength={300} onChange={e => setWhy(s => ({ ...s, [j.name]: e.target.value }))} /></label>}</fieldset>)}</div>
    <div className="panel rb-save"><label>Your name<input value={by} maxLength={40} onChange={e => setBy(e.target.value)} /></label>
      <button type="button" className="btn primary" disabled={busy || !chosen.length || !!open.length || (!!yes && !by.trim())} onClick={() => { void settle(chosen.map(j => pick[j.name] === 'yes' ? { name: j.name, by, accept: !!seen[j.name] } : { name: j.name, why: why[j.name] })); setPick({}) }}>Save {chosen.length} {chosen.length === 1 ? 'decision' : 'decisions'}</button>
      <span role="status">{yes} approved, {chosen.length - yes} to correct, {waiting.length - chosen.length} not now{open.length ? '. One answer still needs a word from you.' : ''}</span></div></section>
}
function Pair({ j, data }: { j: Row; data: Data }) {
  if (j.type === 'object') return <div className="rb-pair"><figure><img src={`/art/crawl/${j.design ?? j.item}.webp`} alt="" loading="lazy" /><figcaption>Before: the small design</figcaption></figure><figure><img src={`/staged/${j.name}.webp?${j.state.at}`} alt="" loading="lazy" /><figcaption>The new painting, checked</figcaption></figure></div>
  const item = find(data, j.item) as Item
  return <div className="rb-pair"><figure><CharacterStage {...who(j.portrait)} pixels={420} label="Before" /><figcaption>Before</figcaption></figure><figure><CharacterStage key={j.state.at} {...who(j.portrait)} pixels={420} label="After" equipped={withStaged(data.staged)} {...{ [item.slot!]: item }} /><figcaption>After, exactly as the game draws it</figcaption></figure></div>
}

function Helmet({ data, nameOf }: Props) {
  const item = find(data, HELMET), art = withStaged(data.staged)
  return <section className="stack"><p>The same helmet, painted again for four different heads. Top: today. Bottom: worn. Below: three evolution stages that share the slime painting.</p>
    <div className="rb-four">{PILOTS.map(id => { const done = !!data.staged[id]?.items[HELMET]; return <figure key={id}><CharacterStage {...who(id)} pixels={420} label="Without" /><CharacterStage {...who(id)} pixels={420} label="With helmet" headwear={item} equipped={art} /><figcaption><b>{nameOf(id)}</b><Kind k={done ? 'new' : 'idea'}>{done ? 'New painting, needs your yes' : 'Not painted yet: badge'}</Kind></figcaption></figure> })}</div>
    <div className="rb-four">{['adventurer', 'vanguard', 'champion'].map(s => <figure key={s}><CharacterStage {...who('race-slime-boy')} portrait={`/art/crawl/race-slime-boy-${s}.webp`} pixels={420} label={s} headwear={item} equipped={art} /><figcaption>Slime boy, {s}</figcaption></figure>)}</div></section>
}

const outfit = (data: Data, portrait: string, r: LookRarity): StageLook => {
  const o = LOOKS[r], helmet = o.headwear && data.staged[portrait]?.items[o.headwear] // a hat without a painting for this body is left out here: a showcase shows no unfinished work
  return { ...who(portrait), background: find(data, o.background), backdrop: o.room ? { key: o.room.key, image: o.room.image } : null, frame: find(data, o.frame), companion: find(data, o.companion), artifact: find(data, o.artifact), headwear: helmet ? find(data, o.headwear) : null, aura: o.aura, platform: o.platform, border: color(r) }
}
/** The open stage: the character fills the picture, the room and the companion stay behind and below. */
function Showcase({ data, portrait, r }: { data: Data; portrait: string; r: LookRarity }) {
  const o = LOOKS[r], { background: _b, backdrop: _d, frame: _f, companion: _c, ...look } = outfit(data, portrait, r)
  return <div className={`rbs plate-${r}`} data-showcase={`${portrait} ${r}`}><img className="rbs-room" src={o.room?.image ?? `/art/crawl/${o.background}.webp`} alt="" /><span className="rbl-dark" />
    <div className="rbs-stage"><CharacterStage {...look} layout="hero" pixels={420} label={`${portrait}, ${r}`} equipped={withStaged(data.staged)} /></div><img className="rbs-pet" src={`/art/crawl/${o.companion}.webp`} alt="" /><div className="rbl-plate"><b>{r}</b></div></div>
}
function Looks({ data, nameOf }: Props) {
  const [race, setRace] = useState<Partial<Record<Family, string>>>({}), [card, setCard] = useState(false), art = withStaged(data.staged)
  return <section className="stack"><p>Every body family, boy and girl, in four looks made of pieces that are in the game today. The character stays the largest and calmest shape; nothing covers a face.</p>
    <dl className="rb-ideas">{LOOK_NAMES.map(r => <div key={r}><dt style={{ color: color(r) }}>{r}</dt><dd>{LOOKS[r].idea}</dd></div>)}</dl>
    <div className="row">{([[false, 'On the stage'], [true, 'As profile card, with frame']] as const).map(([v, n]) => <button key={n} type="button" className="btn" aria-pressed={card === v} onClick={() => setCard(v)}>{n}</button>)}</div>
    {(Object.keys(FACES) as Family[]).map(f => { const all = RACES.map(r => r.id.slice(5)).filter(r => compatOf(`race-${r}-boy`)?.family === f), now = race[f] ?? FACES[f]
      return <section key={f} className="rb-family" data-family={f}><h3>{FAMILY_NAME[f]} {all.length > 1 && <select aria-label={`Race for ${FAMILY_NAME[f]}`} value={now} onChange={e => setRace(s => ({ ...s, [f]: e.target.value }))}>{all.map(r => <option key={r} value={r}>{nameOf(`race-${r}-boy`).split(',')[0]}</option>)}</select>}</h3>
        <div className={card ? 'rb-eight' : 'rb-four'}>{(['boy', 'girl'] as const).flatMap(l => LOOK_NAMES.map(r => <figure key={l + r}>{card ? <CharacterStage key={now} {...outfit(data, `race-${now}-${l}`, r)} equipped={art} pixels={300} label={`${now} ${l}, ${r}`} /> : <Showcase key={now} data={data} portrait={`race-${now}-${l}`} r={r} />}<figcaption className="rb-line">{l}, <b style={{ color: color(r) }}>{r}</b></figcaption></figure>))}</div></section> })}</section>
}

const GROUPS = [['headwear', 'Hats and helmets'], ['accessory', 'Accessories and capes'], ['tool', 'Tools'], ['artifact', 'Artifacts'], ['companion', 'Companions'], ['frame', 'Frames'], ['background', 'Backgrounds']] as const
function Ladder({ data }: Props) {
  const [g, setG] = useState<string>('headwear'), [calm, setCalm] = useState(false), slot = (i: Item) => i.kind === 'item' ? i.slot : i.kind
  return <section className="stack"><p>The same kind of item from common to mythic. Hide the colors: can you still tell which ones are rare? Where you cannot, the painting has to carry more craft.</p>
    <div className="row">{GROUPS.map(([k, n]) => <button key={k} type="button" className="btn" aria-pressed={g === k} onClick={() => setG(k)}>{n}</button>)}<label className="rb-check"><input type="checkbox" checked={calm} onChange={e => setCalm(e.target.checked)} /> Hide rarity colors</label></div>
    <div className="rb-ladder">{RAR.map(r => { const list = data.items.filter(i => i.rarity === r && slot(i) === g && i.facts); return !!list.length && <section key={r} style={{ ['--rc' as string]: calm ? '#5b4f7a' : color(r) }}><h3>{calm ? '…' : r}</h3><div>{list.map(i => <figure key={i.id}><img src={`/art/crawl/${i.id}.webp`} alt="" loading="lazy" /><figcaption>{i.name}</figcaption></figure>)}</div></section> })}</div></section>
}

function Better({ data, busy, decide }: Props) {
  const [v, setV] = useState<Verdict>('first'), [by, setBy] = useState(''), [note, setNote] = useState(''), [sel, setSel] = useState<string[]>([]), all = data.reviewed, list = all.filter(r => r.verdict === v)
  const ready = list.filter(r => r.proposal), save = (c: Choice) => { void decide(sel, c, by, note); setSel([]) }
  if (!all.length) return <p>The review has not been made yet: run scripts/premium/art-audit.py.</p>
  return <section className="stack"><p>All {all.filter(r => !['portrait', 'aura'].includes(r.kind)).length} collectibles were looked at. A yes is written down for the next step; it does not change the game.</p>
    <div className="row">{(Object.keys(VERDICTS) as Verdict[]).map(k => <button key={k} type="button" className="btn" aria-pressed={v === k} onClick={() => { setV(k); setSel([]) }}>{VERDICTS[k]} ({all.filter(r => r.verdict === k).length})</button>)}</div>
    {!!ready.length && <div className="panel rb-save"><label className="rb-check"><input type="checkbox" checked={sel.length === ready.length} onChange={e => setSel(e.target.checked ? ready.map(r => r.id) : [])} /> Choose all {ready.length}</label><label>Your name<input value={by} maxLength={40} onChange={e => setBy(e.target.value)} /></label><label>Note (optional)<input value={note} maxLength={300} onChange={e => setNote(e.target.value)} /></label>{(Object.keys(CHOICES) as Choice[]).map(c => <button key={c} type="button" className="btn" disabled={busy || !sel.length || !by.trim()} onClick={() => save(c)}>{CHOICES[c]}</button>)}<span role="status">{sel.length} chosen</span></div>}
    <div className="rb-better">{list.map(r => { const d = data.decisions[r.id]; return <article key={r.id} className="panel" style={{ ['--rc' as string]: color(r.rarity) }}><h3>{r.proposal && <input type="checkbox" aria-label={`Choose ${r.name}`} checked={sel.includes(r.id)} onChange={e => setSel(s => e.target.checked ? [...s, r.id] : s.filter(x => x !== r.id))} />} {r.name} <small>{r.rarity}</small></h3>
      {r.facts && <div className="rb-pair"><figure><img src={`/art/crawl/${r.id}.webp`} alt="" loading="lazy" /><figcaption>Now <Kind k="done">In the game</Kind></figcaption></figure>{r.proposal && <figure><img src={`/proposals/${r.proposal.file}`} alt="" loading="lazy" /><figcaption>{{ recrop: 'Same painting, closer', clean: 'Same portrait, clean edge', lighter: 'Same picture, half the size', repaint: 'Painted again' }[r.proposal.kind]} <Kind k="idea">Proposal</Kind></figcaption></figure>}</div>}
      <p>{r.why}</p>{r.craft && <p className="dim">{r.craft}</p>}{r.facts && <small>{r.facts.width} × {r.facts.height} · {r.facts.kb} KB · fills {Math.round(r.facts.fill * 100)} % · surface detail {r.facts.detail}</small>}{d && <p><b>{CHOICES[d.choice]}</b> ({d.by}){d.note ? `: ${d.note}` : ''}</p>}</article> })}</div></section>
}

function Seasons({ data }: Props) {
  const fresh = (id: string) => data.jobs.some(j => j.name === id && ['validated', 'approved'].includes(j.state.status))
  const [key, setKey] = useState(data.seasons[0].key), s = data.seasons.find(x => x.key === key)!, b = SEASON_BOARDS[key], job = (art: string) => data.jobs.find(j => j.name === art), of = (kind: string) => s.concepts.find(c => c.kind === kind)
  const pet = of('companion'), look: StageLook = { raceArt: b.race, appearance: b.look, aura: b.aura, platform: b.platform }
  return <section className="stack"><div className="row">{data.seasons.map(x => <button key={x.key} type="button" className="btn" aria-pressed={x.key === key} onClick={() => setKey(x.key)}>{x.name}</button>)}</div>
    <p><Kind k="idea">Hidden season. Nothing here is in the game, and nothing here switches it on.</Kind></p>
    <div className="rb-season" data-season={key} style={{ backgroundImage: `linear-gradient(90deg, rgba(10,7,18,.94) 30%, rgba(10,7,18,.55)), url(${s.image})` }}>
      <div className="rb-hero"><CharacterStage key={key} {...look} layout="hero" pixels={460} label={s.name} />{pet && <img src={`/art/crawl/${pet.art}.webp`} alt={pet.name} />}</div>
      <div className="rb-about"><h2>{s.name}</h2><ul className="rb-palette">{b.palette.map(([n, c]) => <li key={c}><i style={{ background: c }} /><small>{n}<br />{c}</small></li>)}</ul>
        <dl><div><dt>Materials</dt><dd>{b.materials}</dd></div><div><dt>Light</dt><dd>{b.light}</dd></div><div><dt>Signature piece</dt><dd>{s.concepts.find(c => c.art === b.signature)?.name}</dd></div><div><dt>Aura and platform</dt><dd>{b.aura.replaceAll('-', ' ')}, {b.platform.replaceAll('-', ' ')} (both exist today)</dd></div><div><dt>On a character</dt><dd>{b.fitted}</dd></div></dl></div>
      <ul className="rb-concepts">{s.concepts.map(c => <li key={c.art} style={{ ['--rc' as string]: color(c.rarity) }}><img src={fresh(c.art) ? `/staged/${c.art}.webp` : `/art/crawl/${c.art}.webp`} alt="" loading="lazy" /><b>{c.name}</b><small>{c.kind}, {c.rarity}</small>{fresh(c.art) && <Kind k="new">New painting</Kind>}</li>)}</ul></div>
    <h3>Prompts for the final paintings</h3>{[...s.concepts.map(c => c.art), `season-${key}`].map(a => { const j = job(a); return j?.prompt && <details key={a}><summary>{j.itemName} <small>({j.width} × {j.height}, {j.state.status === 'validated' ? 'painted and checked, needs your yes' : 'not painted'})</small></summary><pre>{j.prompt}</pre></details> })}</section>
}

function Loot({ data }: Props) {
  const [run, setRun] = useState<Record<string, number>>({})
  return <section className="stack"><p><Kind k="idea">Pictures of an idea.</Kind> The real opening is not changed: same reward, same skip button, same Reduced Motion. Each one lasts no longer than today ({(REVEAL_MS.opening / 1000).toFixed(1)} seconds, plus the signal that epic and legendary already have).</p>
    <div className="rb-loot">{REVEALS.map(r => <article key={r.key} data-reveal={r.key}><Reveal key={run[r.key] ?? 0} r={r} data={data} play={!!run[r.key]} /><h3>{r.name}</h3><p>{r.idea}</p><button type="button" className="btn" onClick={() => setRun(s => ({ ...s, [r.key]: (s[r.key] ?? 0) + 1 }))}>Play the movement</button></article>)}</div></section>
}
function Reveal({ r, data, play }: { r: RevealBoard; data: Data; play: boolean }) {
  const item = find(data, r.item), set = CORE_SETS[0], plate = r.rarity === 'set' ? 'legendary' : r.rarity === 'worn' ? 'rare' : r.rarity
  return <div className={`rbl is-${r.key} plate-${plate}${play ? ' is-live' : ''}`} style={{ ['--rc' as string]: color(plate) }}>
    <img className="rbl-room" src={r.room} alt="" loading="lazy" /><span className="rbl-dark" />
    {r.open && <span className="rbl-beam" />}{r.aura && <img className="rbl-aura" src={`/art/crawl/${r.aura}.webp`} alt="" loading="lazy" />}
    {r.platform && <img className="rbl-platform" src={`/art/crawl/${r.platform}.webp`} alt="" loading="lazy" />}
    {r.chest && <img className="rbl-chest" src={`/art/crawl/${r.chest}${r.open ? '-open' : ''}.webp`} alt="" loading="lazy" />}
    {item && <span className="rbl-item"><img src={`/art/crawl/${item.id}.webp`} alt="" loading="lazy" /></span>}
    {r.key === 'set' && <div className="rbl-set">{set.ids.map((id, i) => <img key={id} src={sized(`/art/crawl/${id}.webp`, 60)} alt="" loading="lazy" style={arc(i, set.ids.length)} />)}<img className="rbl-best" src="/art/crawl/item-propeller-crown-of-ascension.webp" alt="" loading="lazy" /></div>}
    {r.key === 'worn' && <div className="rbl-worn"><CharacterStage raceArt="human" appearance="boy" layout="hero" pixels={420} label="Newly equipped" headwear={find(data, HELMET)} equipped={withStaged(data.staged)} platform="server-dais" /></div>}
    <div className="rbl-plate"><small>{r.key === 'opening' ? 'Unsealing' : r.key === 'set' ? 'Collection complete' : r.key === 'worn' ? 'Now wearing' : r.rarity}</small><b>{r.key === 'opening' ? 'Compensation Box' : r.key === 'set' ? `${set.name}, ${set.ids.length} of ${set.ids.length}` : r.key === 'worn' ? find(data, HELMET)?.name : item?.name}</b></div>
    {r.key === 'opening' && <span className="rbl-skip">Skip animation</span>}
  </div>
}
/** Two half circles around the best piece. */
function arc(i: number, n: number) {
  const inner = i >= Math.ceil(n * .58), k = inner ? i - Math.ceil(n * .58) : i, m = inner ? n - Math.ceil(n * .58) : Math.ceil(n * .58), a = Math.PI * (1.06 - 1.12 * k / (m - 1)), rx = inner ? 27 : 41, ry = inner ? 34 : 56
  return { left: `${50 + Math.cos(a) * rx}%`, top: `${66 - Math.sin(a) * ry}%` }
}
