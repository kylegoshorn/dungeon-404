// The page of the Artwork Production Center. Shows what exists, what is missing and what is being made; the importer decides.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { PreviewRoom, type PreviewSeason } from '@/components/preview-room'
import { CharacterStage } from '@/components/character-stage'
import { compatOf, FAMILY_NAME, FIT_SLOTS } from '@/lib/art/production/compat'
import { STATUSES, type Entry, type Job, type Status } from '@/lib/art/production/queue'
import { withStaged, type PreviewItem } from '@/lib/art/production/preview'
import type { EquippedArt } from '@/lib/art/stage/equipped'
import type { Decision, Reviewed } from '@/lib/art/production/boards'
import { RACES } from '@/lib/content/races'
import { Boards } from './boards'
import '@/app/globals.css'
import '@/app/system.css'
import './art-center.css'

export type Facts = { width: number; height: number; kb: number; transparent: boolean; file: string; thumb: boolean } | null
export type Item = PreviewItem & { facts: Facts; fitted: string[] }
export type Row = Job & { state: Entry; look: boolean }
type Result = { file: string; name: string; result: string; problems: string[]; warnings: string[]; facts: Record<string, unknown>; files?: { path: string; size: number[]; kb: number }[] }
export type Data = { items: Item[]; portraits: { id: string; facts: Facts }[]; seasons: PreviewSeason[]; jobs: Row[]; staged: EquippedArt; report: { made: string; dryRun: boolean; results: Result[] } | null; reviewed: Reviewed[]; decisions: Record<string, Decision> }
const token = document.querySelector<HTMLMetaElement>('meta[name="art-token"]')!.content
const post = async (path: string, body: BodyInit) => { const r = await fetch(path, { method: 'POST', headers: { 'x-art-token': token }, body }); return r.json() as Promise<{ ok: boolean; text: string }> }
const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'], TABS = ['Make artwork', 'Catalog', 'Characters', 'Preview gallery', 'Review boards', 'Last check'] as const
const raceOf = (p: string) => p.replace(/^race-/, '').replace(/-(boy|girl)(-[a-z]+)?$/, ''), lookOf = (p: string) => /-(boy|girl)/.exec(p)?.[1] ?? 'shared'
const CATEGORY: Record<string, string> = { headwear: 'Hats and helmets', accessory: 'Accessories and capes', tool: 'Tools', artifact: 'Artifacts', companion: 'Companions', frame: 'Frames', background: 'Backgrounds', title: 'Titles' }
const catOf = (i: { kind: string; slot: string | null }) => i.kind === 'item' ? i.slot! : i.kind
const Tag = ({ s }: { s: Status }) => <span className={`ac-tag is-${s}`}>{STATUSES[s]}</span>
const Size = ({ f }: { f: Facts }) => f ? <small>{f.width} × {f.height} · {f.kb} KB · {f.transparent ? 'transparent' : 'not transparent'}{f.thumb ? ' · small copy' : ''}</small> : <small className="ac-missing">No painting (drawn version is shown)</small>
const Pick = ({ label, value, set, options }: { label: string; value: string; set: (v: string) => void; options: readonly (readonly [string, string])[] }) => <label>{label}<select value={value} onChange={e => set(e.target.value)}><option value="">All</option>{options.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>

function App() {
  const [data, setData] = useState<Data | null>(null), [tab, setTab] = useState<(typeof TABS)[number]>('Make artwork'), [open, setOpen] = useState<string | null>(null), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null), [busy, setBusy] = useState(false)
  const [q, setQ] = useState(''), [race, setRace] = useState(''), [look, setLook] = useState(''), [cat, setCat] = useState(''), [rarity, setRarity] = useState(''), [status, setStatus] = useState(''), [batch, setBatch] = useState('')
  const load = useCallback(async () => setData(await (await fetch('/data.json')).json() as Data), [])
  useEffect(() => { void load() }, [load])
  const byId = useMemo(() => new Map(data?.items.map(i => [i.id, i])), [data])
  if (!data) return <p className="ac">Loading…</p>
  const act = async (f: () => Promise<{ ok: boolean; text: string }>) => { setBusy(true); setMsg(null); try { setMsg(await f()) } catch { setMsg({ ok: false, text: 'The Center has stopped. Start it again.' }) } await load(); setBusy(false) }
  const run = (what: string, names: string[], more: object = {}) => act(() => post('/run', JSON.stringify({ do: what, names, ...more })))
  /** One picture or many: each is saved under its queue name, then all are checked together. */
  const upload = (files: File[], dry: boolean, as?: string) => act(async () => {
    const names: string[] = []; const bad: string[] = []
    for (const f of files) { const name = as ?? f.name.replace(/\.[a-z]+$/i, ''), r = await post('/upload?name=' + encodeURIComponent(name), f); if (r.ok) names.push(name); else bad.push(r.text) }
    const r = names.length ? await post('/run', JSON.stringify({ do: dry ? 'check' : 'import', names })) : { ok: false, text: '' }
    return { ok: r.ok && !bad.length, text: [...bad, r.text].filter(Boolean).join('\n') }
  })
  const text = q.trim().toLowerCase(), hit = (...s: (string | null | undefined)[]) => !text || s.some(x => x?.toLowerCase().includes(text))
  const jobCat = (j: Row) => j.type === 'equipped' ? catOf(byId.get(j.item)!) : j.season ? 'season' : j.kind
  const jobs = data.jobs.filter(j => hit(j.name, j.itemName, j.file) && (!race || (j.type === 'equipped' && raceOf(j.portrait) === race)) && (!look || (j.type === 'equipped' && lookOf(j.portrait) === look)) && (!cat || jobCat(j) === cat) && (!rarity || j.rarity === rarity) && (!status || j.state.status === status) && (!batch || j.batch === batch))
  const items = data.items.filter(i => hit(i.name, i.id) && (!cat || catOf(i) === cat) && (!rarity || i.rarity === rarity))
  const people = data.portraits.filter(p => hit(p.id) && (!race || raceOf(p.id) === race) && (!look || lookOf(p.id) === look))
  const count = (s: Status) => data.jobs.filter(j => j.state.status === s).length, job = data.jobs.find(j => j.name === open)
  return <main className="ac">
    <header><h1>Artwork Production Center</h1><p className="dim">On this computer only. Students and the website never see this page.</p>
      <ul className="ac-counts">{(Object.keys(STATUSES) as Status[]).map(s => <li key={s}><button type="button" onClick={() => { setTab('Make artwork'); setStatus(status === s ? '' : s) }} aria-pressed={status === s}><b>{count(s)}</b> {STATUSES[s]}</button></li>)}</ul></header>
    <nav className="row" aria-label="Sections">{TABS.map(t => <button key={t} type="button" className="btn" aria-pressed={tab === t} onClick={() => { setTab(t); setMsg(null) }}>{t}</button>)}</nav>
    {msg && <pre className={`ac-msg ${msg.ok ? 'ok' : 'bad'}`} role="status">{msg.text}</pre>}
    {['Make artwork', 'Catalog', 'Characters'].includes(tab) && <div className="ac-filters"><label>Search<input type="search" value={q} onChange={e => setQ(e.target.value)} /></label>
      {tab !== 'Catalog' && <><Pick label="Race" value={race} set={setRace} options={[...RACES.map(r => [r.id.slice(5), r.name] as const), ['crawler-recruit', 'Recruit']]} /><Pick label="Appearance" value={look} set={setLook} options={[['boy', 'Boy'], ['girl', 'Girl'], ['shared', 'Shared']]} /></>}
      {tab !== 'Characters' && <><Pick label="Category" value={cat} set={setCat} options={[...Object.entries(CATEGORY), ...(tab === 'Make artwork' ? [['season', 'Planned seasons'] as const] : [])]} /><Pick label="Rarity" value={rarity} set={setRarity} options={RARITIES.map(r => [r, r])} /></>}
      {tab === 'Make artwork' && <><Pick label="Status" value={status} set={setStatus} options={Object.entries(STATUSES)} /><Pick label="Batch" value={batch} set={setBatch} options={[...new Set(data.jobs.map(j => j.batch))].map(b => [b, b])} /></>}</div>}

    {tab === 'Make artwork' && <><section className="panel ac-drop"><b>Many pictures at once:</b> choose files named exactly as in the list.
      <label className="btn">Check only<input type="file" multiple accept="image/png,image/webp,image/jpeg" disabled={busy} onChange={e => { void upload([...e.target.files ?? []], true); e.target.value = '' }} /></label>
      <label className="btn primary">Check and prepare<input type="file" multiple accept="image/png,image/webp,image/jpeg" disabled={busy} onChange={e => { void upload([...e.target.files ?? []], false); e.target.value = '' }} /></label>{busy && <span role="status">Working…</span>}</section>
      <p className="dim">{jobs.length} of {data.jobs.length} pictures</p>
      <div className="ac-split"><ul className="ac-jobs">{jobs.map(j => <li key={j.name}><button type="button" aria-pressed={open === j.name} onClick={() => { setOpen(j.name); setMsg(null) }}><img src={`/art/crawl/${j.type === 'equipped' ? j.portrait : j.design ?? j.item}.webp`} alt="" loading="lazy" width={52} height={52} /><span><b>{j.itemName}</b><small>{j.type === 'equipped' ? compatName(j.portrait) : 'For all characters'} · {j.batch}</small></span><Tag s={j.state.status} />{j.state.integrated && <span className="ac-tag is-in">In the game</span>}</button></li>)}</ul>
        {job ? <Detail key={job.name + (job.state.at ?? '')} j={job} data={data} item={byId.get(job.item)} busy={busy} run={run} upload={upload} /> : <p className="dim">Choose a picture on the left.</p>}</div></>}

    {tab === 'Catalog' && <><p className="dim">{items.length} of {data.items.length} collectibles · {data.items.filter(i => i.kind !== 'title' && !i.facts).length} without a painting · {data.items.filter(i => i.fitted.length).length} with fitted artwork in the game</p>
      <ul className="ac-grid">{items.map(i => <li key={i.id}>{i.facts ? <img src={i.facts.thumb ? `/art/crawl/t/${i.id}.webp` : `/art/crawl/${i.id}.webp`} alt="" loading="lazy" width={120} height={120} /> : <span className="ac-none">{i.kind === 'title' ? 'Text only' : 'No painting'}</span>}<b>{i.name}</b><code>{i.id}</code><small>{CATEGORY[catOf(i)]} · {i.rarity}</small>{i.kind !== 'title' && <Size f={i.facts} />}{i.facts && <code>{i.facts.file}</code>}
        {['headwear', 'accessory', 'tool'].includes(catOf(i)) && <small>Fitted: {i.fitted.length || 'none'} · ordered: {data.jobs.filter(j => j.type === 'equipped' && j.item === i.id).length} · otherwise badge</small>}</li>)}</ul></>}

    {tab === 'Characters' && <><p className="dim">{people.length} of {data.portraits.length} portraits</p><ul className="ac-grid">{people.map(p => { const c = compatOf(p.id)!; return <li key={p.id}><img src={p.facts?.thumb ? `/art/crawl/t/${p.id}.webp` : `/art/crawl/${p.id}.webp`} alt="" loading="lazy" width={120} height={120} /><b>{compatName(p.id)}</b><code>{p.facts?.file}</code><Size f={p.facts} /><small>{FAMILY_NAME[c.family]}</small>
      <small>{FIT_SLOTS.map(s => <span key={s} className={`ac-fit is-${c.fit[s]}`}>{{ headwear: 'hats', back: 'capes', neck: 'neck', face: 'glasses', hand: 'tools' }[s]}: {c.fit[s] === 'own' ? 'paint' : c.fit[s] === 'adapted' ? 'adapted' : 'badge'}</span>)}</small><small>{c.shares ? `Shares hats with ${compatName(c.shares)}. ` : ''}{c.note}</small></li> })}</ul></>}

    {tab === 'Preview gallery' && <section className="panel"><PreviewRoom items={data.items.filter(i => i.kind !== 'title')} seasons={data.seasons} queued={data.jobs.filter(j => j.type === 'equipped').map(j => j.name)} staged={data.staged} /></section>}

    {tab === 'Review boards' && <Boards data={data} busy={busy} nameOf={compatName} decide={(ids, choice, by, note) => act(() => post('/decide', JSON.stringify({ ids, choice, by, note })))}
      settle={answers => act(async () => { // one painting at a time, exactly like the buttons under "Make artwork"
        const said: string[] = []; let ok = true
        for (const { name, ...a } of answers) { const r = await post('/run', JSON.stringify({ do: a.why ? 'reject' : 'approve', names: [name], ...a })); ok &&= r.ok; said.push(r.text) }
        return { ok, text: said.join('\n') }
      })} />}

    {tab === 'Last check' && (data.report ? <section className="stack"><p className="dim">{data.report.made}{data.report.dryRun ? ' · only checked, nothing prepared' : ''}</p>{data.report.results.map(r => <Outcome key={r.file} r={r} />)}</section> : <p>No painting has been checked yet.</p>)}
  </main>
}
const compatName = (p: string) => { const c = compatOf(p); return c ? `${RACES.find(r => r.id === c.race)?.name ?? 'Recruit'}, ${c.look}${c.stage ? ', ' + c.stage : ''}` : p }
const Outcome = ({ r }: { r: Result }) => <article className="panel"><h3><span className={`ac-tag is-${r.result === 'passed' ? 'validated' : 'needs-correction'}`}>{r.result === 'passed' ? 'Passed' : 'Rejected'}</span> {r.file}</h3>{r.problems.map(p => <p key={p} className="ac-missing">{p}</p>)}{r.warnings.map(p => <p key={p}>Look at this: {p}</p>)}
  <dl>{Object.entries(r.facts).filter(([k]) => k !== 'sha256').map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{String(v)}</dd></div>)}</dl>{r.files?.map(f => <code key={f.path}>{f.path} · {f.size.join(' × ')} · {f.kb} KB</code>)}</article>

function Detail({ j, data, item, busy, run, upload }: { j: Row; data: Data; item?: Item; busy: boolean; run: (d: string, n: string[], o?: object) => Promise<void>; upload: (f: File[], dry: boolean, as?: string) => Promise<void> }) {
  const [by, setBy] = useState(''), [why, setWhy] = useState(''), [ok, setOk] = useState(false), [copied, setCopied] = useState(false)
  const s = j.state, ready = s.status === 'validated' || s.status === 'approved', c = j.type === 'equipped' ? compatOf(j.portrait) : null, result = data.report?.results.find(r => r.name === j.name), warn = s.warnings ?? []
  const stage = c && { raceArt: c.race?.slice(5) ?? null, appearance: c.look, size: '100%', pixels: 340 }
  return <section className="panel ac-detail"><h2>{j.itemName}</h2><p><Tag s={s.status} /> {j.type === 'equipped' ? compatName(j.portrait) : 'One picture for all characters'}</p>{j.note && <p className="dim">{j.note}</p>}
    {stage && <div className="ac-pair"><figure><CharacterStage {...stage} label="Original" /><figcaption>Original portrait</figcaption></figure><figure><CharacterStage key={s.at} {...stage} label="Equipped" equipped={withStaged(data.staged)} {...{ [item!.slot!]: item }} /><figcaption>{s.integrated ? 'In the game' : ready ? 'New painting, not in the game yet' : 'Now: equipment badge. No painting yet.'}</figcaption></figure><figure><img src={`/art/crawl/${j.item}.webp`} alt="" /><figcaption>Inventory picture (never placed on a character)</figcaption></figure></div>}
    {j.type === 'object' && j.design && <div className="ac-pair"><figure><img src={`/art/crawl/${j.design}.webp`} alt="" /><figcaption>Approved design</figcaption></figure></div>}
    {j.look && <figure><img className="ac-look" src={`/look/${j.name}.jpg?${s.at}`} alt="Before and after the painting" /><figcaption>Before, after, delivered painting, whole character</figcaption></figure>}
    <dl><div><dt>Item ID</dt><dd><code>{j.item}</code></dd></div><div><dt>Save as</dt><dd><code>{j.file}</code></dd></div><div><dt>Size</dt><dd>{j.width} × {j.height} or larger, same shape</dd></div><div><dt>Background</dt><dd>{j.type === 'object' && j.kind === 'background' ? 'No transparency' : 'Transparent, or one flat blue (0, 60, 255)'}</dd></div><div><dt>May be repainted</dt><dd>{j.restrictions}</dd></div><div><dt>Goes to</dt><dd><code>{j.destination}</code></dd></div><div><dt>Pictures to attach</dt><dd>{j.references.filter(r => /^\d/.test(r)).join(', ') || 'none'} (in the kit folder “{j.batch}”)</dd></div><div><dt>Checked for</dt><dd>{j.criteria.join('; ')}</dd></div></dl>
    {j.prompt && <details><summary>Prompt for ChatGPT</summary><button type="button" className="btn" onClick={() => { void navigator.clipboard.writeText(j.prompt).then(() => setCopied(true)) }}>{copied ? 'Copied' : 'Copy prompt'}</button><pre>{j.prompt}</pre></details>}
    {s.problems?.map(p => <p key={p} className="ac-missing">{p}</p>)}{result && <Outcome r={result} />}
    {j.ready && !s.integrated && <div className="row">{([['Check only', true], ['Check and prepare', false]] as const).map(([t, dry]) => <label key={t} className={`btn${dry ? '' : ' primary'}`}>{t}<input type="file" accept="image/png,image/webp,image/jpeg" disabled={busy} onChange={e => { const f = e.target.files?.[0]; if (f) void upload([f], dry, j.name); e.target.value = '' }} /></label>)}</div>}
    {ready && !s.integrated && <fieldset disabled={busy}><legend>Your decision</legend>{warn.map(w => <p key={w}>Look at this: {w}</p>)}{!!warn.length && <label><input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} /> I looked at these points and they are fine</label>}
      <div className="row"><label>Approved by<input value={by} maxLength={40} onChange={e => setBy(e.target.value)} /></label><button type="button" className="btn primary" disabled={!by.trim() || (!!warn.length && !ok)} onClick={() => void run('approve', [j.name], { by, accept: ok })}>Approve for integration</button></div>
      <div className="row"><label>What has to change<input value={why} maxLength={300} onChange={e => setWhy(e.target.value)} /></label><button type="button" className="btn" disabled={!why.trim()} onClick={() => void run('reject', [j.name], { why })}>Needs correction</button></div>
      {s.status === 'approved' && (j.type === 'object' && j.season ? <p className="dim">Approved by {s.approvedBy}. Planned season: stays out of the game until that season is approved.</p> : <button type="button" className="btn" onClick={() => void run('integrate', [j.name])}>Put into the game files on this computer</button>)}</fieldset>}
  </section>
}
createRoot(document.getElementById('root')!).render(<App />)
