// Rating distribution: one series, so horizontal bars in a single hue with direct count labels and no legend.
// Each bar carries a hover tooltip (title); the numbers are also given as text for screen readers.
type Props = { distribution: number[]; label: string }

export function RatingDistribution({ distribution, label }: Props) {
  const total = distribution.reduce((a, b) => a + b, 0)
  const max = Math.max(1, ...distribution)
  const rows = [5, 4, 3, 2, 1]
  return (
    <figure style={{ margin: 0 }}>
      <figcaption className="muted" style={{ fontSize: '.85rem', marginBottom: '.35rem' }}>{label}</figcaption>
      <div role="img" aria-label={`${label}: ${rows.map(s => `${s} stars ${distribution[s - 1]}`).join(', ')}`} style={{ display: 'grid', gridTemplateColumns: '3.2rem 1fr 4.5rem', gap: '4px .5rem', alignItems: 'center' }}>
        {rows.map(stars => {
          const n = distribution[stars - 1]
          const pct = total ? Math.round(n / total * 100) : 0
          return (
            <div key={stars} style={{ display: 'contents' }} title={`${stars} star${stars > 1 ? 's' : ''}: ${n} vote${n === 1 ? '' : 's'} (${pct}%)`}>
              <span style={{ fontSize: '.85rem' }}>{stars} ★</span>
              <span style={{ height: 14, background: 'rgba(255,255,255,.06)', borderRadius: 4 }}>
                <span style={{ display: 'block', height: '100%', width: `${n / max * 100}%`, minWidth: n ? 4 : 0, background: 'var(--sky)', borderRadius: '0 4px 4px 0' }} />
              </span>
              <span style={{ fontSize: '.85rem', fontVariantNumeric: 'tabular-nums' }}>{n} <span className="muted">({pct}%)</span></span>
            </div>
          )
        })}
      </div>
    </figure>
  )
}
