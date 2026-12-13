import Link from 'next/link'
import { requireStudent } from '@/lib/auth'
import { getCrawler } from '@/lib/crawler-data'
import { logout } from '@/app/actions/auth'
import { Avatar, Corp } from '@/components/art'
import { NavLink } from '@/components/nav-link'
import { PrefsMenu } from '@/components/prefs'
import { Announcer } from '@/components/announcer'

export const dynamic = 'force-dynamic'

export default async function CrawlerLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStudent()
  const c = await getCrawler(user.id)
  if (!c) return <main className="main"><p className="notice err">Crawler record not found.</p></main>
  return (
    <div className="shell">
      <header className="topbar">
        <Link href="/crawler" className="brand" aria-label="Dungeon 404 home"><Corp /><span>DUNGEON <b>404</b></span></Link>
        <nav className="nav" aria-label="Crawler navigation">
          <NavLink href="/crawler" exact>Interface</NavLink>
          <NavLink href="/crawler/character">Character</NavLink>
          <NavLink href="/crawler/loot">Loot {c.unopened > 0 && <span className="count">{c.unopened}</span>}</NavLink>
          <NavLink href="/crawler/inventory">Inventory</NavLink>
          <NavLink href="/crawler/codex">Codex</NavLink>
          <NavLink href="/crawler/map">Dungeon Map</NavLink>
          <NavLink href="/crawler/feed">System Feed</NavLink>
        </nav>
        <div className="row" style={{ gap: '.4rem' }}>
          <Link href="/crawler" aria-label="Your crawler"><Avatar raceArt={(c.race?.data?.art as string) ?? 'human'} palette={c.s.palette} frameArt={c.equipped.frame?.data?.art as string} backgroundArt={c.equipped.background?.data?.art as string} size={42} /></Link>
          <PrefsMenu />
          <form action={logout}><button className="btn sm ghost">Exit</button></form>
        </div>
      </header>
      <main id="main" className="main">{children}</main>
      <Announcer />
    </div>
  )
}
