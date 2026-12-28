import { ContentArt } from '@/components/art'
import { RARITY } from '@/lib/art/kit'
import { shortDay } from '@/lib/achievements/rules'
import type { Card } from '@/lib/achievements/view'

const waiting = (n: number) => (n === 1 ? '1 entry is waiting for your teacher.' : `${n} entries are waiting for your teacher.`)
/** One line that says where a badge stands. Always words, never color alone. */
export function standing(c: Card) {
  switch (c.state) {
    case 'earned': return `Earned${c.earnedOn ? ` ${shortDay(c.earnedOn)}` : ''}`
    case 'checking': return 'Done! It is added at the next check after class.'
    case 'ask': return 'Ask your teacher about this one.'
    case 'closed': return 'Opens again next quarter'
    case 'end': return c.of ? `${c.have} of ${c.of} so far. Decided at the end of the quarter.` : 'Decided at the end of the quarter.'
    default: return `${c.have} of ${c.target}`
  }
}
export function BadgeCard({ card: c, compact = false }: { card: Card; compact?: boolean }) {
  const r = RARITY[c.rarity] ?? RARITY.common, done = c.state === 'earned'
  return (
    <article className={`av-card${done ? ' done' : ''}`} style={{ ['--rc' as string]: r.color }}>
      <span className="av-art" aria-hidden="true"><ContentArt item={{ id: c.id, kind: 'achievement', name: c.name, rarity: c.rarity, data: { glyph: c.glyph, color: c.color } }} size={compact ? 48 : 64} /></span>
      <h3>{c.name}<span className="av-rar">{r.label}</span></h3>
      <div className="av-text">
        {compact ? <p>{standing(c)}</p> : <p>{c.text}</p>}
        {!compact && c.why && <p className="av-why">{c.why}</p>}
      </div>
      {!compact && (c.state === 'open'
        ? <div className="av-prog"><div className="av-bar" role="progressbar" aria-label={`${c.name}: ${c.have} of ${c.target}`} aria-valuemin={0} aria-valuemax={c.target} aria-valuenow={c.have}><i style={{ width: `${Math.round((100 * c.have) / Math.max(1, c.target))}%` }} /></div><span>{standing(c)}</span></div>
        : <p className={`av-state ${c.state}`}>{done && <span aria-hidden="true">✓ </span>}{standing(c)}</p>)}
      {!compact && !done && c.waiting > 0 && c.state !== 'closed' && <p className="av-wait">{waiting(c.waiting)}</p>}
      {!compact && (c.kind || c.title) && <p className="av-foot">{c.kind && <span className="av-kind">{c.kind}</span>}{c.title && <span className="av-title">{done ? 'You received' : 'Reward'}: the title <b>{c.title}</b></span>}</p>}
    </article>
  )
}
