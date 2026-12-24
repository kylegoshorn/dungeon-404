// Read-only attribute display shared by the race preview, the welcome flow and the teacher's student page. No server code.
import { Glyph } from './art'
import { ATTRIBUTE_KEYS } from '@/lib/ascension/attributes'
import { ATTRIBUTE_INFO, RACE_ATTRIBUTE_TOTAL, attributeSum, raceBase, raceTraits } from '@/lib/ascension/race-attributes'
import './attributes.css'

const names = (keys: readonly (typeof ATTRIBUTE_KEYS)[number][]) => keys.map(k => ATTRIBUTE_INFO[k].name).join(' and ')

export function RaceAttributes({ raceId, raceName }: { raceId: string; raceName: string }) {
  const base = raceBase(raceId)!, { strengths, weaknesses } = raceTraits(raceId)
  return (
    <section className="ra" aria-label={`${raceName} attributes`}>
      <p className="ra-traits">
        {strengths.length ? <><span><b>Strong:</b> {names(strengths)}</span>{weaknesses.length > 0 && <span><b>Weak:</b> {names(weaknesses)}</span>}</> : <span><b>Balanced:</b> good at everything, best at nothing</span>}
      </p>
      <dl className="ra-list">
        {ATTRIBUTE_KEYS.map(k => <div key={k} style={{ ['--at' as string]: ATTRIBUTE_INFO[k].color }}>
          <dt>{ATTRIBUTE_INFO[k].name}</dt>
          <dd><i aria-hidden="true"><i style={{ width: `${base[k] * 10}%` }} /></i><b>{base[k]}</b></dd>
        </div>)}
      </dl>
      <p className="ra-total">Total <b>{attributeSum(base)}</b> · every race gets {RACE_ATTRIBUTE_TOTAL}</p>
    </section>
  )
}
export function AttributeIcon({ k, size = 30 }: { k: (typeof ATTRIBUTE_KEYS)[number]; size?: number }) {
  return <Glyph glyph={ATTRIBUTE_INFO[k].icon} color={ATTRIBUTE_INFO[k].color} size={size} />
}
