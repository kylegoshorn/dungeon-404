'use client'
// Grade display navigation: grade tabs, instructional-day dropdown, Previous / Next, and (in Settings) one class
// period. Navigating only changes what this screen shows. It remembers each grade's day (for today) and period on
// this device. Nothing is published, completed, awarded or opened.
import { useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

export type NavOption = { key: string; label: string }
export type NavProps = {
  grade: string; grades: string[]; today: string; selected: string | null; options: NavOption[]
  dayHref: Record<string, string>; prev: string | null; next: string | null
  periods: { id: string; label: string; href: string; note: string }[]; period: string | null; wholeHref: string
}

const setCookie = (k: string, v: string) => { document.cookie = `${k}=${encodeURIComponent(v)}; path=/; max-age=${60 * 60 * 24 * 180}; samesite=lax` }

export function DayNav(p: NavProps) {
  const router = useRouter()
  useEffect(() => {
    if (p.selected) setCookie(`d404_day_${p.grade}`, `${p.selected}|${p.today}`)
    setCookie(`d404_dp_${p.grade}`, p.period ?? 'all')
  }, [p.grade, p.selected, p.today, p.period])
  const at = p.options.findIndex(o => o.key === p.selected)
  return <nav className="gd-nav" aria-label="Grade and day">
    <div className="gd-tabs" role="tablist" aria-label="Grade">
      {p.grades.map(g => <Link key={g} role="tab" aria-selected={g === p.grade} className={g === p.grade ? 'on' : ''} href={`/display/lesson?grade=${g}`}>{g} Grade</Link>)}
    </div>
    {p.options.length > 0 && <div className="gd-day">
      {p.prev ? <Link className="gd-arrow" href={p.prev} aria-label="Previous day">‹</Link> : <span className="gd-arrow off" aria-hidden>‹</span>}
      <select aria-label="Instructional day" value={p.selected ?? ''} onChange={e => router.push(p.dayHref[e.target.value])}>
        {p.options.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
      </select>
      {p.next ? <Link className="gd-arrow" href={p.next} aria-label="Next day">›</Link> : <span className="gd-arrow off" aria-hidden>›</span>}
      <span className="gd-count">{at + 1} / {p.options.length}</span>
    </div>}
    <details className="gd-settings">
      <summary aria-label="Display settings">⚙ {p.period ? p.periods.find(x => x.id === p.period)?.label : 'Whole grade'}</summary>
      <div className="gd-settings-body">
        <p>Show this grade’s display for:</p>
        <Link className={p.period ? '' : 'on'} href={p.wholeHref}>Whole grade</Link>
        {p.periods.map(x => <Link key={x.id} className={p.period === x.id ? 'on' : ''} href={x.href}>{x.label}<small>{x.note}</small></Link>)}
        <p className="gd-hint">Browsing days here never publishes to student devices, opens Bell Work or marks anything complete.</p>
      </div>
    </details>
  </nav>
}
