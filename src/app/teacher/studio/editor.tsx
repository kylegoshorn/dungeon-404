'use client'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ContentArt, Avatar, RarityBadge } from '@/components/art'
import { RARITY, RARITIES, type Rarity } from '@/lib/art/kit'
import { createContentAction, updateContentAction, setContentStatusAction, deleteDraftAction } from '@/app/actions/studio'

type Data = Record<string, any>
type Init = { id: string | null; kind: string; name: string; rarity: string | null; slot: string | null; description: string; data: Data; status: string; origin: string; grades: string[]; seasonal: boolean; owners: number }
const SLOTS = ['headwear', 'accessory', 'tool', 'artifact']
const COLORS = ['#ef3e4a', '#ff8a1f', '#ffd23f', '#5ee06b', '#22c7b8', '#3fa7ff', '#8b5cf6', '#b46bff', '#ff4f8b', '#b8c1d4']
const CATS = ['Participation', 'Academic improvement', 'Assignment completion', 'Problem-solving', 'Typing practice', 'Positive classroom habits', 'Level progression', 'Collection milestones', 'Seasonal completion', 'Classroom collaboration']
const TRIGGERS = ['teacher', 'level', 'boxes', 'collection', 'objectives', 'boss', 'event', 'craft', 'race', 'class', 'companion', 'equip', 'title']
const STEPS = ['draft', 'review', 'approved', 'published']

export function Editor({ initial, art, rewards }: { initial: Init; art: Record<string, string[]>; rewards: { id: string; kind: string; name: string }[] }) {
  const router = useRouter()
  const [f, setF] = useState(initial)
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const [checks, setChecks] = useState({ artReviewed: false, unlocksReviewed: false })
  const [dirty, setDirty] = useState(false)
  const set = (p: Partial<Init>) => { setF(x => ({ ...x, ...p })); setDirty(true) }
  const setD = (p: Data) => { setF(x => ({ ...x, data: { ...x.data, ...p } })); setDirty(true) }
  const d = f.data
  const input = () => ({ kind: f.kind, name: f.name, rarity: f.rarity, slot: f.slot, description: f.description, data: f.data })
  const extra = () => ({ grades: f.grades, seasonal: f.seasonal })
  const save = () => start(async () => {
    const r = f.id ? await updateContentAction(f.id, input(), extra()) : await createContentAction(input(), extra())
    if (!r.ok) { setMsg({ t: r.error, err: true }); return }
    setDirty(false); setMsg({ t: 'Saved.' })
    if (!f.id) router.push(`/teacher/studio/${r.data.id}`); else router.refresh()
  })
  const move = (status: string) => start(async () => {
    if (!f.id) return
    const r = await setContentStatusAction(f.id, status, checks)
    if (!r.ok) { setMsg({ t: r.error, err: true }); return }
    setF(x => ({ ...x, status })); setMsg({ t: `Status: ${status}` }); router.refresh()
  })
  const sel = (label: string, key: string, list: string[]) => (
    <label>{label} <select value={d[key] ?? ''} onChange={e => setD({ [key]: e.target.value })}>{list.map(k => <option key={k}>{k}</option>)}</select></label>)
  const txt = (label: string, key: string, max: number, area = false) => (
    <label style={{ display: 'grid', gap: '.2rem' }}>{label}{area ? <textarea rows={2} maxLength={max} value={d[key] ?? ''} onChange={e => setD({ [key]: e.target.value })} /> : <input maxLength={max} value={d[key] ?? ''} onChange={e => setD({ [key]: e.target.value })} />}</label>)
  const color = (key = 'color') => (
    <div className="row" role="radiogroup" aria-label="Color">{COLORS.map(c => <button key={c} type="button" className="btn xs" role="radio" aria-checked={d[key] === c} aria-pressed={d[key] === c} onClick={() => setD({ [key]: c })} style={{ background: c, width: 34 }} aria-label={c} />)}</div>)
  const preview = { id: f.id ?? 'preview', kind: f.kind, name: f.name || 'Untitled', rarity: f.rarity, slot: f.slot, data: f.data }
  const stepIx = STEPS.indexOf(f.status)
  const lootable = ['item', 'companion', 'title', 'frame', 'background'].includes(f.kind)

  return (
    <div className="select-stage">
      <aside className="panel preview stack" aria-label="Preview">
        <div className="kicker mono dim">LIVE PREVIEW</div>
        <span className="tile" style={{ ['--rc' as string]: RARITY[(f.rarity ?? 'common') as Rarity]?.color, padding: 16, justifySelf: 'center' }}><ContentArt item={preview} size={150} /></span>
        <div className="row" style={{ justifyContent: 'center' }}>
          <ContentArt item={preview} size={64} /><ContentArt item={preview} size={32} /><span style={{ opacity: .9 }}><ContentArt item={preview} size={64} silhouette /></span>
        </div>
        {f.kind === 'race' && <div className="row" style={{ justifyContent: 'center' }}>{['violet', 'hazard', 'teal'].map(p => <Avatar key={p} raceArt={d.art} palette={p} size={72} />)}</div>}
        {f.kind === 'item' && f.slot === 'headwear' && <Avatar raceArt="human" palette="violet" headwear={preview} size={110} />}
        {f.kind === 'frame' && <Avatar raceArt="slime" palette="mint" frameArt={d.art} size={110} />}
        {f.kind === 'background' && <Avatar raceArt="robot" palette="sky" backgroundArt={d.art} size={110} />}
        <h2 style={{ margin: 0 }}>{f.name || 'Untitled'}</h2>
        <RarityBadge rarity={f.rarity} />
        <p className="muted">{f.description}</p>
        <p className="dim">Shown at large, card, inventory and silhouette (undiscovered) sizes. Check it reads clearly at every size and on the projector.</p>
      </aside>
      <div className="stack">
        <section className="panel">
          <ol className="row" style={{ listStyle: 'none', padding: 0, margin: 0 }} aria-label="Workflow">{STEPS.map((s, i) => <li key={s} className={`chip ${i <= stepIx ? 'on' : ''}`}>{i + 1}. {s}</li>)}{f.status === 'retired' && <li className="chip warn">retired</li>}</ol>
          <p className="dim" style={{ margin: '.5rem 0 0' }}>Origin: {f.origin}{f.owners ? ` · already owned/earned by ${f.owners} students (they keep it if you retire it)` : ''}</p>
        </section>
        {msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`} role="status">{msg.t}</p>}
        <section className="panel stack">
          <div className="panel-title"><h2>1. Details</h2></div>
          <label style={{ display: 'grid', gap: '.2rem' }}>Name<input required maxLength={90} value={f.name} onChange={e => set({ name: e.target.value })} /></label>
          <label style={{ display: 'grid', gap: '.2rem' }}>Description<textarea rows={3} maxLength={600} value={f.description} onChange={e => set({ description: e.target.value })} /></label>
          <div className="row">
            {f.rarity !== null && !['event', 'boss', 'ad'].includes(f.kind) && <label>Rarity <select value={f.rarity ?? 'common'} onChange={e => set({ rarity: e.target.value })}>{RARITIES.map(r => <option key={r} value={r}>{RARITY[r].label}</option>)}</select></label>}
            {f.kind === 'item' && <label>Slot <select value={f.slot ?? 'accessory'} onChange={e => set({ slot: e.target.value })}>{SLOTS.map(s => <option key={s}>{s}</option>)}</select></label>}
          </div>
          {f.kind === 'race' && <>{txt('Lore', 'lore', 600, true)}{txt('Ability name', 'ability', 60)}{txt('Ability text (cosmetic only)', 'abilityText', 240)}</>}
          {f.kind === 'class' && <>{txt('Ability name', 'ability', 60)}{txt('Ability text (cosmetic only)', 'abilityText', 240)}{txt('Class title', 'title', 60)}{txt('Announcement when chosen', 'intro', 300)}</>}
          {f.kind === 'item' && txt('Fictional effect', 'effect', 200)}
          {f.kind === 'companion' && <label style={{ display: 'grid', gap: '.2rem' }}>Quips (one per line)<textarea rows={3} value={(d.quips ?? []).join('\n')} onChange={e => setD({ quips: e.target.value.split('\n') })} /></label>}
          {f.kind === 'achievement' && <>{txt('Unlock condition (shown in Codex)', 'condition', 200)}{txt('System announcement', 'announce', 300)}<label>Category <select value={d.category} onChange={e => setD({ category: e.target.value })}>{CATS.map(c => <option key={c}>{c}</option>)}</select></label></>}
          {f.kind === 'event' && <>{txt('Objective', 'objective', 300)}<div className="row"><label>Mode <select value={d.mode} onChange={e => setD({ mode: e.target.value })}><option value="collective">Collective</option><option value="individual">Individual</option></select></label><label>Goal <input type="number" min={1} max={10000} value={d.goal ?? 20} onChange={e => setD({ goal: Number(e.target.value) })} style={{ width: 100 }} /></label></div></>}
          {f.kind === 'boss' && <>{txt('Concept (what it represents)', 'concept', 120)}{txt('Intro line', 'intro', 300)}{txt('Defeat line', 'defeat', 300)}</>}
        </section>
        <section className="panel stack">
          <div className="panel-title"><h2>2. Art</h2></div>
          <p className="dim" style={{ margin: 0 }}>Art comes from the shared, style-consistent art kit (ink outlines, flat color, chunky shapes).</p>
          <div className="row">
            {f.kind === 'race' && sel('Portrait', 'art', art.portrait)}
            {['class', 'item', 'achievement', 'event'].includes(f.kind) && sel('Icon', 'glyph', art.glyph)}
            {f.kind === 'companion' && sel('Companion art', 'art', art.companion)}
            {f.kind === 'frame' && sel('Frame style', 'art', art.frame)}
            {f.kind === 'background' && sel('Scene', 'art', art.background)}
            {f.kind === 'boss' && sel('Boss art', 'art', art.boss)}
            {f.kind === 'race' && <label className="row"><input type="checkbox" style={{ minHeight: 0 }} checked={!!d.colorable} onChange={e => setD({ colorable: e.target.checked })} /> Uses the student's uniform color</label>}
          </div>
          {['class', 'item', 'achievement', 'event'].includes(f.kind) && color()}
          {['class', 'item', 'achievement', 'event'].includes(f.kind) && <div className="row" style={{ gap: '.3rem', maxHeight: 180, overflowY: 'auto' }}>{art.glyph.map(g => <button key={g} type="button" className="btn xs ghost" aria-pressed={d.glyph === g} onClick={() => setD({ glyph: g })} title={g}><ContentArt item={{ id: g, kind: 'item', name: g, data: { glyph: g, color: d.color } }} size={26} /></button>)}</div>}
        </section>
        <section className="panel stack">
          <div className="panel-title"><h2>3. Unlocks & availability</h2></div>
          {f.kind === 'race' && <div className="row"><label>Unlock <select value={d.unlock?.type ?? 'starter'} onChange={e => setD({ unlock: e.target.value === 'level' ? { type: 'level', level: d.unlock?.level ?? 8 } : { type: 'starter' } })}><option value="starter">Available at race selection</option><option value="level">Requires a level</option></select></label>
            {d.unlock?.type === 'level' && <label>Level <input type="number" min={2} max={20} value={d.unlock.level} onChange={e => setD({ unlock: { type: 'level', level: Number(e.target.value) } })} style={{ width: 80 }} /></label>}</div>}
          {f.kind === 'class' && <label>Extra level requirement <input type="number" min={0} max={20} value={d.unlockLevel ?? 0} onChange={e => setD({ unlockLevel: Number(e.target.value) || null })} style={{ width: 80 }} /> <span className="dim">(0 = available at class selection)</span></label>}
          {lootable && <label className="row"><input type="checkbox" style={{ minHeight: 0 }} checked={d.lootable !== false} onChange={e => setD({ lootable: e.target.checked })} /> Can drop from Compensation Boxes and be crafted (otherwise: event/achievement reward only)</label>}
          {f.kind === 'achievement' && <div className="row"><label>Trigger <select value={d.trigger?.type ?? 'teacher'} onChange={e => setD({ trigger: { type: e.target.value } })}>{TRIGGERS.map(t => <option key={t} value={t}>{t === 'teacher' ? 'Teacher-confirmed' : `Automatic: ${t}`}</option>)}</select></label>
            {d.trigger?.type === 'level' && <label>Level <input type="number" min={2} max={100} value={d.trigger.level ?? 5} onChange={e => setD({ trigger: { type: 'level', level: Number(e.target.value) } })} style={{ width: 80 }} /></label>}
            {['boxes', 'collection', 'objectives'].includes(d.trigger?.type) && <label>Count <input type="number" min={1} max={500} value={d.trigger.count ?? 5} onChange={e => setD({ trigger: { type: d.trigger.type, count: Number(e.target.value) } })} style={{ width: 80 }} /></label>}
            <label>Reward <select value={d.reward ?? ''} onChange={e => setD({ reward: e.target.value || null })}><option value="">None</option>{rewards.map(r => <option key={r.id} value={r.id}>{r.kind}: {r.name}</option>)}</select></label></div>}
          {f.kind === 'event' && <label>Reward <select value={d.reward ?? ''} onChange={e => setD({ reward: e.target.value || null })}><option value="">Announcement only</option>{rewards.map(r => <option key={r.id} value={r.id}>{r.kind}: {r.name}</option>)}</select></label>}
          <fieldset className="row" style={{ border: 0, padding: 0 }}><legend className="dim">Grades</legend>{['6th', '7th', '8th'].map(g => <label key={g} className="row" style={{ gap: '.25rem' }}><input type="checkbox" style={{ minHeight: 0 }} checked={f.grades.includes(g)} onChange={e => set({ grades: e.target.checked ? [...f.grades, g] : f.grades.filter(x => x !== g) })} />{g}</label>)}</fieldset>
          <label className="row"><input type="checkbox" style={{ minHeight: 0 }} checked={f.seasonal} onChange={e => set({ seasonal: e.target.checked })} /> Seasonal (belongs to the current season; shown in the Codex “Seasonal” tab)</label>
          <div className="row"><button className="btn primary" disabled={pending || !dirty} onClick={save}>{f.id ? 'Save changes' : 'Create draft'}</button>{f.id && dirty && <span className="dim">Unsaved changes</span>}</div>
        </section>
        {f.id && <section className="panel stack">
          <div className="panel-title"><h2>4. Review & publish</h2></div>
          {f.status === 'draft' && <button className="btn" disabled={pending || dirty} onClick={() => move('review')}>Submit for review</button>}
          {f.status === 'review' && <>
            <label className="row"><input type="checkbox" style={{ minHeight: 0 }} checked={checks.artReviewed} onChange={e => setChecks({ ...checks, artReviewed: e.target.checked })} /> I checked the art at every size and it is school-appropriate.</label>
            <label className="row"><input type="checkbox" style={{ minHeight: 0 }} checked={checks.unlocksReviewed} onChange={e => setChecks({ ...checks, unlocksReviewed: e.target.checked })} /> I checked the wording and the unlock rules.</label>
            <div className="row"><button className="btn term" disabled={pending || dirty || !checks.artReviewed || !checks.unlocksReviewed} onClick={() => move('approved')}>Approve</button><button className="btn ghost" disabled={pending} onClick={() => move('draft')}>Back to draft</button></div></>}
          {f.status === 'approved' && <div className="row"><button className="btn primary" disabled={pending || dirty} onClick={() => move('published')}>Publish to students</button><button className="btn ghost" disabled={pending} onClick={() => move('draft')}>Back to draft</button></div>}
          {f.status === 'published' && <div className="row"><span className="chip on">Live for students</span><button className="btn danger" disabled={pending} onClick={() => confirm('Retire this content? It stops appearing in new loot and selections; students keep what they own.') && move('retired')}>Retire</button></div>}
          {f.status === 'retired' && <div className="row"><button className="btn" disabled={pending} onClick={() => move('published')}>Re-publish</button><button className="btn ghost" disabled={pending} onClick={() => move('draft')}>Move to draft</button></div>}
          {['draft', 'review'].includes(f.status) && f.origin !== 'library' && <button className="btn sm ghost" disabled={pending} onClick={() => confirm('Delete this draft permanently?') && start(async () => { const r = await deleteDraftAction(f.id!); if (r.ok) router.push('/teacher/studio'); else setMsg({ t: r.error, err: true }) })}>Delete draft</button>}
        </section>}
      </div>
    </div>
  )
}
