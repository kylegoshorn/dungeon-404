import Link from 'next/link'
/** Server-rendered class tabs (?c=). Kept local to recognition pages to avoid touching shared components. */
export function ClassSwitch({ classes, current, path }: { classes: { id: string; name: string }[]; current: string; path: string }) {
  if (classes.length < 2) return null
  return (
    <nav className="row" aria-label="Choose class">
      {classes.map(c => <Link key={c.id} href={`${path}?c=${c.id}`} className={`btn sm${c.id === current ? ' primary' : ''}`} aria-current={c.id === current ? 'page' : undefined}>{c.name}</Link>)}
    </nav>
  )
}
