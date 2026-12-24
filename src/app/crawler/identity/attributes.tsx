'use client'
// Character Attributes: the one place where stat points are spent. Racial base values come from the race manifest;
// allocated points and the balance come from the Ascension ledger (src/lib/ascension/server.ts), which checks every request.
import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { allocateAttributesAction } from '@/app/actions/ascension'
import { ATTRIBUTE_KEYS, emptyAllocation, type Attributes } from '@/lib/ascension/attributes'
import { ATTRIBUTE_INFO } from '@/lib/ascension/race-attributes'
import { allocationInput, createRequestKeys } from '@/lib/ascension/request-keys'
import { AttributeIcon } from '@/components/attributes'

type Data = { highestLevel: number; allocated: Attributes; unspent: number; version: number }
type Props = { initial: Data; base: Attributes | null; race: string | null; klass: string | null; level: number }
const LOST = 'The connection dropped before the answer arrived. Nothing is applied twice: press the button again to retry.'

export function CharacterAttributes({ initial, base, race, klass, level }: Props) {
  const router = useRouter()
  const [data, setData] = useState(initial), [draft, setDraft] = useState<Attributes>(emptyAllocation()), [msg, setMsg] = useState(''), [pending, start] = useTransition()
  // One request id per (version, allocation): an identical retry after a lost response is applied once.
  const keys = useRef(createRequestKeys())
  // Fresh server data replaces stale local data, and a draft that no longer fits the balance is cleared.
  // Done while rendering (React's pattern for adjusting state to a changed prop), so no outdated picture is ever drawn.
  if (initial.version > data.version) setData(initial)
  const spent = ATTRIBUTE_KEYS.reduce((n, k) => n + draft[k], 0), left = data.unspent - spent
  if (left < 0 && spent > 0) setDraft(emptyAllocation())
  const step = (k: keyof Attributes, by: 1 | -1) => { setMsg(''); setDraft(d => { const total = ATTRIBUTE_KEYS.reduce((n, a) => n + d[a], 0); return d[k] + by < 0 || total + by > data.unspent ? d : { ...d, [k]: d[k] + by } }) }
  function confirm() {
    const input = allocationInput(draft), version = data.version, key = keys.current.keyFor('allocate', version, input)
    start(async () => {
      try {
        const r = await allocateAttributesAction(input, version, key)
        keys.current.settle('allocate', version, input)
        if (r.ok) { setData(r.data); setDraft(emptyAllocation()); setMsg('Attribute points saved. They are part of your crawler now.') }
        else setMsg(/^Progress changed/.test(r.error) ? 'Your progress changed in another tab or by your teacher. The latest values are loaded; review and confirm again.' : r.error)
        router.refresh()
      } catch { setMsg(LOST) }
    })
  }
  return (
    <section id="attributes" className={'ca' + (data.unspent ? ' has-points' : '')} aria-labelledby="attributes-title">
      <header>
        <h2 id="attributes-title">Character Attributes</h2>
        <p className={'ca-points' + (left ? '' : ' none')}><b>{left}</b> {left === 1 ? 'stat point' : 'stat points'} to spend</p>
      </header>
      <dl className="ca-facts">
        <div><dt>Race</dt><dd>{race ?? 'Not chosen'}</dd></div><div><dt>Class</dt><dd>{klass ?? 'Not chosen'}</dd></div>
        <div><dt>Level</dt><dd>{level}</dd></div><div><dt>Highest level ever</dt><dd>{data.highestLevel}</dd></div><div><dt>Points earned</dt><dd>{3 * (data.highestLevel - 1)}</dd></div>
      </dl>
      {!base && <p className="notice">Choose a race to get your starting attributes. Points you spend now are kept.</p>}
      <ul className="ca-grid">
        {ATTRIBUTE_KEYS.map(k => {
          const info = ATTRIBUTE_INFO[k], b = base?.[k] ?? 0
          return <li key={k} data-attribute={k} style={{ ['--at' as string]: info.color }}>
            <AttributeIcon k={k} size={36} />
            <span className="ca-name"><strong>{info.name}</strong><small>{info.text}</small></span>
            <span className={'ca-total' + (draft[k] ? ' changed' : '')} aria-label={`${info.name} total ${b + data.allocated[k] + draft[k]}`}>{b + data.allocated[k] + draft[k]}</span>
            <span className="ca-break">Race {b} + points {data.allocated[k]}{draft[k] ? ` + new ${draft[k]}` : ''}</span>
            {data.unspent > 0 && <span className="ca-step">
              <button type="button" className="btn sm" aria-label={`Remove one ${info.name} point`} disabled={pending || draft[k] === 0} onClick={() => step(k, -1)}>−</button>
              <output aria-label={`New ${info.name} points`}>{draft[k]}</output>
              <button type="button" className="btn sm" aria-label={`Add one ${info.name} point`} disabled={pending || left <= 0} onClick={() => step(k, 1)}>+</button>
            </span>}
          </li>
        })}
      </ul>
      {data.unspent > 0 ? <div className="ca-confirm">
        <p>{spent ? `${spent} of ${data.unspent} points placed.` : 'Use + to place points.'} Confirmed points are permanent, so check them first.</p>
        {spent > 0 && <button type="button" className="btn ghost" disabled={pending} onClick={() => { setDraft(emptyAllocation()); setMsg('') }}>Start over</button>}
        <button type="button" className="btn primary" disabled={pending || spent === 0 || left < 0} onClick={confirm}>{pending ? 'Saving…' : 'Confirm allocation'}</button>
      </div> : <p className="dim">You earn 3 points each time you reach a new highest level. Points and highest level stay when a new quarter starts.</p>}
      <p role="status" aria-live="polite">{msg}</p>
      <p className="dim">Just for fun: attributes never change grades, XP, Bell Work or loot chances.</p>
    </section>
  )
}
