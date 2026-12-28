'use client'
import { startTransition, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { TabList } from '@/components/ui/tabs'
import type { SwitchRow, TeacherClass, TeacherView } from '@/lib/achievements/view'
import { shortDay, type Grade } from '@/lib/achievements/rules'
import { approveQuarterBadgesAction, checkClassNowAction, giveBadgeAction, keepBadgeAction, setAchievementSwitchesAction, takeBadgeBackAction } from '@/app/actions/achievements'
import { controlAction } from '@/app/actions/cfu'
import { TypingWeeks } from './typing-weeks'

export type Act = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string, after?: () => void) => void
const s = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Indiana/Indianapolis' })
const TABS = [['overview', 'Overview'], ['badges', 'Badges'], ['history', 'History']] as const

function Switch({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: (on: boolean) => void }) {
  return <button type="button" className="aa-switch" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}>{on ? 'On' : 'Off'}</button>
}

export function AchievementDesk({ view: v, scope: first }: { view: TeacherView; scope: string }) {
  const router = useRouter(), [pending, start] = useTransition()
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('overview'), [all, setAll] = useState(false), scope = all ? 'all' : first
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null), [confirm, setConfirm] = useState(false)
  const act: Act = (fn, ok, after) => start(async () => {
    const r = await fn().catch(() => ({ ok: false, error: 'No connection. Nothing was changed. Try again.' }))
    // In one step with the new data, so a message never stands above old numbers.
    start(() => { setMsg(r.ok ? { t: ok } : { t: r.error ?? 'Error', err: true }); if (r.ok) after?.(); router.refresh() })
  })
  const inScope = v.classes.filter(c => scope === 'all' || c.id === scope || c.grade === scope)
  const classIds = new Set(inScope.map(c => c.id)), who = new Map(v.students.map(x => [x.id, x])), here = (student: string) => classIds.has(who.get(student)?.classId ?? '')
  const a = v.settings, chosen = v.switches.filter(x => x.on && !x.locked), chosenKeys = new Set(chosen.map(x => x.key)), wouldAll = v.pending.filter(p => chosenKeys.has(p.key)), would = wouldAll.filter(p => here(p.student))
  const nameOf = (x: string) => v.classes.find(c => c.id === x)?.name ?? `${x} Grade, all periods`, scopeName = all ? 'all classes' : nameOf(first)
  const flip = (patch: Parameters<typeof setAchievementSwitchesAction>[0], ok: string, after?: () => void) => act(() => setAchievementSwitchesAction(patch), ok, after)
  const locked = !v.canChange || pending

  const typing = v.typing.filter(t => classIds.has(t.classId)).map((t, i) => <TypingWeeks key={t.classId} data={t} anchor={i === 0} name={v.classes.find(c => c.id === t.classId)!.name} who={who} act={act} busy={pending} />)

  return (
    <div className="stack">
      <div className="aa-top">
        <div className="aa-scope" role="group" aria-label="Classes to show">{([[false, nameOf(first)], [true, `All classes (${v.classes.length})`]] as const).map(([k, label]) => <button key={label} type="button" className={`btn sm${all === k ? '' : ' ghost'}`} aria-pressed={all === k} onClick={() => setAll(k)}>{label}</button>)}</div>
        <TabList label="Automatic achievements">{TABS.map(([k, label]) => <button key={k} type="button" role="tab" id={`aa-tab-${k}`} aria-controls="aa-panel" aria-selected={tab === k} tabIndex={tab === k ? 0 : -1} className="btn sm" onClick={() => { setTab(k); setMsg(null) }}>{label}{k === 'badges' ? ` ${chosen.length}/${v.switches.filter(x => !x.locked).length}` : ''}</button>)}</TabList>
      </div>
      <div aria-live="polite">{msg && <p className={`notice ${msg.err ? 'err' : 'ok'}`}>{msg.t}</p>}</div>
      {!v.canChange && <p className="notice" role="note">These switches are the same for every class, and another teacher has active classes too. Only an administrator can change them. You can still see everything, confirm typing and correct badges of your own students.</p>}

      <div id="aa-panel" role="tabpanel" aria-labelledby={`aa-tab-${tab}`} className="stack">
        {tab === 'overview' && <>
          <section className="panel" aria-labelledby="aa-master">
            <div className="aa-row"><div><h2 id="aa-master">Award badges automatically</h2>
              <p>{a.on ? `On${a.since ? ` since ${when(a.since)}` : ''}. Each class is checked by itself after its period. You do not have to open this page for it.` : 'Off. Students see no change until you turn this on.'}</p></div>
              <Switch on={a.on} label="Award badges automatically" disabled={locked || (!a.on && !chosen.length)} onChange={on => (on ? setConfirm(true) : flip({ on: false }, 'Turned off. Badges students already have stay with them.'))} /></div>
            {!a.on && !chosen.length && <div className="aa-hint"><p>First choose which badges may be awarded. Nothing happens to students while the main switch is off.</p>
              <div className="row"><button type="button" className="btn primary" disabled={locked} onClick={() => flip({ badges: Object.fromEntries(v.switches.filter(x => x.group === 'permanent' && !x.retired).map(x => [x.key, true])) }, 'All 13 permanent badges are chosen. Look at the preview below, then turn it on.')}>Choose all 13 permanent badges</button><button type="button" className="btn" onClick={() => setTab('badges')}>Choose one by one</button></div></div>}
            {!a.on && confirm && <div className="aa-hint" role="group" aria-labelledby="aa-confirm"><p id="aa-confirm"><strong>Turn it on for {s(v.classes.length, 'class', 'classes')}?</strong> {wouldAll.length ? `${s(new Set(wouldAll.map(p => p.student)).size, 'student')} already earned ${s(wouldAll.length, 'badge')} from the records you have. Each of them gets one private message with a summary. Nothing appears on the classroom screen.` : 'Nobody has earned one of the chosen badges yet, so nothing is awarded right away.'} No XP and no loot.</p>
              <div className="row"><button type="button" className="btn primary" disabled={locked} onClick={() => flip({ on: true }, 'Turned on. The classes are checked one after another, always after their period.', () => setConfirm(false))}>Turn on</button><button type="button" className="btn ghost" onClick={() => setConfirm(false)}>Not yet</button></div></div>}
          </section>
          {a.on && typing}
          <Preview v={v} on={a.on} list={would} classes={inScope} scopeName={scopeName} who={who} busy={pending} setMsg={setMsg} refresh={() => router.refresh()} />
          {v.look.some(x => here(x.student)) && <section className="panel" aria-labelledby="aa-look"><h2 id="aa-look">Needs a look</h2><p className="muted">The records behind these badges were corrected after they were awarded. Nothing is taken away by itself.</p>
            <ul className="aa-list">{v.look.filter(x => here(x.student)).map(x => <li key={x.student + x.id}><div><strong>{who.get(x.student)?.name}</strong> <span className="dim">{who.get(x.student)?.tag}</span><p>{x.name}. {x.now}</p></div>
              <div className="row"><button type="button" className="btn sm" disabled={pending} onClick={() => act(() => keepBadgeAction(x.student, x.id), 'The student keeps the badge.')}>Keep</button><button type="button" className="btn sm danger" disabled={pending} onClick={() => act(() => takeBadgeBackAction(x.student, x.id, 'Records corrected after the award'), 'Badge taken back.')}>Take back</button></div></li>)}</ul></section>}
          {!a.on && typing}
          {v.checks.some(c => classIds.has(c.classId)) && <section className="panel" aria-labelledby="aa-checks"><h2 id="aa-checks">Lesson checks with few answers</h2><p className="muted">They count like any other check, and every student who answered keeps the credit. Leave them as they are, or cancel one that was a mistake. You can count it again later under CFU, History.</p>
            <ul className="aa-list">{v.checks.filter(c => classIds.has(c.classId)).map(c => <li key={c.check}><div><strong>{c.title}</strong><p className="dim">{nameOf(c.classId)} · {shortDay(c.date)} · {c.answered} of {s(c.here, 'student')} in class answered</p></div>
              <button type="button" className="btn sm" disabled={pending} aria-label={`Cancel the check ${c.title}, ${shortDay(c.date)}`} onClick={() => act(() => controlAction({ id: c.question, action: 'cancel' }), 'Cancelled. This check does not count for achievements. Answers and XP stay.')}>Cancel this check</button></li>)}</ul></section>}
          <section className="panel" aria-labelledby="aa-next">
            <div className="aa-row"><div><h2 id="aa-next">Quarter badges</h2><p>{v.quarter?.opened ? `The badges of ${v.quarter.name.split(':')[0]} are running. ` : ''}{a.next ? `Approved ${when(a.next.at)}. Ten new badges start when you start the quarter after ${v.quarter ? v.quarter.name.split(':')[0] : 'this one'}. You can cancel until then.` : 'Start ten new badges with the next quarter. The running quarter does not change, also when you edit its dates.'} Earlier badges and titles stay with the students.</p></div>
              <Switch on={!!a.next} label="Start new badges with the next quarter" disabled={locked} onChange={on => act(() => approveQuarterBadgesAction(on), on ? 'Approved. The badges start with the next quarter, not before.' : 'Cancelled. The next quarter starts without new badges.')} /></div>
            {a.next && !a.on && <p className="notice" role="note">Automatic badges are off. They have to be on when you start the next quarter, otherwise this approval ends unused.</p>}
            {a.next && !v.switches.some(x => x.group === 'quarter' && x.on) && <p className="notice" role="note">No quarter badge is switched on yet. Choose them under Badges.</p>}
          </section>
        </>}
        {tab === 'badges' && <BadgeSwitches v={v} classes={inScope} scopeName={scopeName} disabled={locked} flip={flip} />}
        {tab === 'history' && <History v={v} here={here} who={who} act={act} busy={pending} scopeName={scopeName} />}
      </div>
    </div>
  )
}

function Preview({ v, on, list, classes, scopeName, who, busy, setMsg, refresh }: { v: TeacherView; on: boolean; list: TeacherView['pending']; classes: TeacherClass[]; scopeName: string; who: Map<string, TeacherView['students'][number]>; busy: boolean; setMsg: (m: { t: string; err?: boolean }) => void; refresh: () => void }) {
  const [all, setAll] = useState(false), [running, setRunning] = useState<string | null>(null)
  const names = new Map(v.switches.map(x => [x.key, x.name])), byStudent = [...list.reduce((m, p) => m.set(p.student, [...(m.get(p.student) ?? []), p]), new Map<string, TeacherView['pending']>())], shown = all ? byStudent : byStudent.slice(0, 8)
  const last = classes.flatMap(c => c.lastRun ?? []).sort((x, y) => (x.at < y.at ? 1 : -1))[0]
  const check = async () => {
    let awarded = 0, left = 0
    for (const c of classes) {
      setRunning(c.name)
      // One look takes a few seconds at most. A large class goes on where it stopped.
      for (let look = 0, more = true; more; look++) {
        const r = await checkClassNowAction(c.id).catch(() => ({ ok: false as const, error: 'No connection. Finished classes stay finished. Try again.' }))
        if (!r.ok || r.data.paused) { setRunning(null); setMsg({ t: r.ok ? 'Stopped, because Bell Work can be handed in now. What is done stays done. The rest follows by itself later.' : r.error, err: !r.ok }); return refresh() }
        awarded += r.data.awarded; more = r.data.left > 0 && r.data.awarded > 0 && look < 9
        if (!more) left += r.data.left
      }
    }
    setRunning(null); startTransition(() => { setMsg({ t: `${awarded ? `${s(awarded, 'badge')} awarded.` : left ? 'Checked.' : 'Checked. Nothing new.'}${left ? ' Some students were busy. They follow by themselves later.' : ''}` }); refresh() })
  }
  return (
    <section className="panel" aria-labelledby="aa-preview">
      <div className="panel-title"><h2 id="aa-preview">{on ? 'Next check' : 'If you turned it on now'}</h2><span className="chip">{scopeName} · {s(list.length, 'badge')}</span></div>
      {on && <div className="aa-row plain"><p>{last ? `Last check ${when(last.at)}, records up to ${shortDay(last.through)}.` : 'Not checked yet. The first check happens after the next class.'}</p><button type="button" className="btn sm" disabled={busy || !!running || !classes.length} onClick={check}>{running ? `Checking ${running}…` : 'Check now'}</button></div>}
      {!list.length ? <p className="empty-state">{on ? 'Everybody has what they earned.' : v.switches.some(x => x.on) ? 'Nobody here has earned one of the chosen badges yet.' : 'Choose badges first, then this list shows who would get them and why.'}</p> : <>
        <ul className="aa-names">{shown.map(([student, got], i) => { const w = who.get(student); return <li key={student}><details open={i === 0}><summary><span><strong>{w?.name}</strong> <span className="dim">{w?.tag}</span><small>{got.map(p => names.get(p.key)).join(', ')}</small></span><em>{got.length}</em></summary><ul>{got.map(p => <li key={p.id}><b>{names.get(p.key)}</b><span>{p.why}</span></li>)}</ul></details></li> })}</ul>
        {byStudent.length > 8 && <button type="button" className="btn sm ghost" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${byStudent.length} students`}</button>}
      </>}
    </section>
  )
}

function BadgeSwitches({ v, classes, scopeName, disabled, flip }: { v: TeacherView; classes: TeacherClass[]; scopeName: string; disabled: boolean; flip: (patch: { badges: Record<string, boolean> }, ok: string) => void }) {
  const inGrades = new Set<Grade>(classes.map(c => c.grade)), students = (x: SwitchRow) => classes.filter(c => !x.grades || x.grades.includes(c.grade)).reduce((n, c) => n + c.students, 0)
  return <>{(['permanent', 'quarter'] as const).map(group => {
    const rows = v.switches.filter(x => x.group === group), free = rows.filter(x => !x.locked && !x.retired), allOn = free.every(x => x.on)
    return (
      <section key={group} className="panel" aria-labelledby={`aa-${group}`}>
        <div className="panel-title"><h2 id={`aa-${group}`}>{group === 'permanent' ? 'Permanent badges' : 'Quarter badges'}</h2><button type="button" className="btn sm" disabled={disabled} onClick={() => flip({ badges: Object.fromEntries(free.map(x => [x.key, !allOn])) }, allOn ? 'Switched off. Badges students already have stay with them.' : 'Switched on.')}>{allOn ? 'Switch all off' : 'Switch all on'}</button></div>
        <p className="muted">{group === 'permanent' ? 'Earned once and kept for good.' : v.quarter?.opened ? 'Running this quarter. Goals follow the lesson checks you really hold; there is no number to plan or to reach.' : 'They start with the next quarter once you approve it in the overview. Goals follow the lesson checks you really hold.'}</p>
        {group === 'permanent' && <details className="aa-done"><summary>World Log Complete counts calendar weeks for now</summary><p>A week goes from Monday to Friday here, and the weeks of the quarter are split into three worlds. The adventure map can show the next world a few days earlier or later. From Quarter 4 on, both are planned to use the same weeks.</p></details>}
        {group === 'permanent' && <details className="aa-done"><summary>What changes when you use a Bell Work switch for the first time</summary><p>The six Bell Work badges are First Signal Received, Before the Bell, Full Week Uplink, World Log Complete, Quarter Archive Sealed and Signal Recovered. Until you use a badge’s switch here, it keeps following the grades you approve, as before.</p>
          <p>The first use, on or off, changes that badge for good. From then on only the rule on this page decides, and off means nobody gets it. Approved grades no longer award it.</p>
          <p>The first check after that also looks back. First Signal Received and Before the Bell count the work of all quarters. The others count the running quarter. A student who earned the badge before keeps it and does not get it twice.</p></details>}
        <ul className="aa-badges">{rows.map(x => { const n = classes.reduce((sum, c) => sum + (x.counts[c.id] ?? 0), 0), of = students(x); return (
          <li key={x.key} className="aa-row"><div><h3>{x.name} <span className="aa-tag">{x.rarity}</span> <span className="aa-tag">{x.kind}</span></h3>
            <p>{x.text}</p><p className="dim">Counted from: {x.source}.{x.title ? ` Comes with the title “${x.title}”.` : ''}{x.grades && ![...inGrades].some(g => x.grades!.includes(g)) ? ' Grade 6 only.' : !x.locked && of ? ` ${n} of ${of} students in ${scopeName} have it.` : ''}</p></div>
            {x.locked ? <span className="aa-tag wait">Not available yet</span> : x.retired ? <span className="aa-tag wait">Retired in the Content Studio</span> : <Switch on={x.on} label={x.name} disabled={disabled} onChange={on => flip({ badges: { [x.key]: on } }, `${x.name} switched ${on ? 'on' : 'off'}.`)} />}</li>) })}</ul>
      </section>)
  })}</>
}

function History({ v, here, who, act, busy, scopeName }: { v: TeacherView; here: (student: string) => boolean; who: Map<string, TeacherView['students'][number]>; act: Act; busy: boolean; scopeName: string }) {
  const [find, setFind] = useState(''), [open, setOpen] = useState<string | null>(null), [why, setWhy] = useState(''), [give, setGive] = useState({ student: '', badge: '', note: '' }), [most, setMost] = useState(25)
  const students = v.students.filter(x => here(x.id)), text = find.trim().toLowerCase()
  const rows = v.history.filter(x => here(x.student) && (!text || `${who.get(x.student)?.name} ${who.get(x.student)?.tag} ${x.name}`.toLowerCase().includes(text)))
  const owned = new Set(v.history.filter(x => !x.back).map(x => `${x.student} ${x.id}`))
  return <>
    <section className="panel" aria-labelledby="aa-hist">
      <div className="panel-title"><h2 id="aa-hist">Award history</h2><span className="chip">{scopeName} · {rows.length}</span></div>
      <label className="aa-find">Find a student or badge<input type="search" value={find} onChange={e => { setFind(e.target.value); setMost(25) }} /></label>
      {!rows.length ? <p className="empty-state">{text ? 'Nothing matches.' : 'No automatic achievements yet.'}</p> : <ul className="aa-list">{rows.slice(0, most).map(x => { const key = `${x.student} ${x.id} ${x.at}`, w = who.get(x.student); return (
        <li key={key + x.back}><div><strong>{w?.name}</strong> <span className="dim">{w?.tag}</span><p>{x.back ? 'Taken back: ' : ''}<b>{x.name}</b></p><p className="dim">{when(x.at)} · {x.by ? `by ${x.by}` : 'automatic'}{x.note ? ` · ${x.note}` : ''}</p>
          {open === key && <form className="aa-why" onSubmit={e => { e.preventDefault(); act(() => takeBadgeBackAction(x.student, x.id, why), 'Badge taken back. It is not awarded automatically again.', () => { setOpen(null); setWhy('') }) }}><label>Why? It is kept in the history, the student does not see it.<input autoFocus maxLength={200} value={why} onChange={e => setWhy(e.target.value)} /></label><div className="row"><button className="btn sm danger" disabled={busy || why.trim().length < 3}>Take back</button><button type="button" className="btn sm ghost" onClick={() => setOpen(null)}>Cancel</button></div></form>}</div>
          {!x.back && open !== key && <button type="button" className="btn sm" disabled={busy} aria-label={`Take back ${x.name} from ${w?.name}`} onClick={() => { setOpen(key); setWhy('') }}>Take back…</button>}</li>) })}</ul>}
      {rows.length > most && <button type="button" className="btn sm ghost" onClick={() => setMost(most + 50)}>Show more</button>}
    </section>
    <section className="panel" aria-labelledby="aa-give">
      <h2 id="aa-give">Award by hand</h2>
      <p className="muted">For a correction, or for something the records cannot show.</p>
      <form className="aa-give" onSubmit={e => { e.preventDefault(); act(() => giveBadgeAction(give.student, give.badge, give.note), 'Badge awarded.', () => setGive({ student: '', badge: '', note: '' })) }}>
        <label>Student<select value={give.student} onChange={e => setGive({ ...give, student: e.target.value })}><option value="">Choose…</option>{students.map(x => <option key={x.id} value={x.id}>{x.name} ({x.tag})</option>)}</select></label>
        <label>Badge<select value={give.badge} onChange={e => setGive({ ...give, badge: e.target.value })}><option value="">Choose…</option>{v.byHand.filter(b => !owned.has(`${give.student} ${b.id}`)).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        <label>Why? Kept in the history<input maxLength={200} value={give.note} onChange={e => setGive({ ...give, note: e.target.value })} /></label>
        <button className="btn primary" disabled={busy || !give.student || !give.badge || give.note.trim().length < 3}>Award</button>
      </form>
    </section>
    {v.changes.length > 0 && <section className="panel" aria-labelledby="aa-changes"><h2 id="aa-changes">Changes to the switches</h2><ul className="aa-list">{v.changes.map((c, i) => <li key={i}><div><p>{c.text}</p><p className="dim">{when(c.at)}{c.by ? ` · by ${c.by}` : ''}</p></div></li>)}</ul></section>}
  </>
}
