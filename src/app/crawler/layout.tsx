import Link from 'next/link'
import { requireStudent } from '@/lib/auth'
import { getCrawler } from '@/lib/crawler-data'
import { logout } from '@/app/actions/auth'
import { Avatar } from '@/components/art'
import { WorkspaceShell } from '@/components/navigation/shell'
import { Announcer, HallButton } from '@/components/announcer'

export const dynamic = 'force-dynamic'

export default async function CrawlerLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await requireStudent()
  const c = await getCrawler(user.id)
  if (!c)
    return (
      <main className="main">
        <p className="notice err">Crawler record not found.</p>
      </main>
    )
  return (
    <WorkspaceShell
      identity={c.s.crawler_name}
      controls={
        <>
          <HallButton crawlerName={c.s.crawler_name} />
          <Link href="/crawler/loot" className="btn sm ghost">
            Loot · {c.unopened}
          </Link>
          <Link href="/crawler" aria-label="Your crawler">
            <Avatar
              raceArt={(c.race?.data?.art as string) ?? 'human'}
              palette={c.s.palette}
              frameArt={c.equipped.frame?.data?.art as string}
              backgroundArt={c.equipped.background?.data?.art as string}
              size={42}
            />
          </Link>
          <form action={logout}>
            <button className="btn sm ghost">Exit</button>
          </form>
        </>
      }
    >
      {children}
      <Announcer crawlerName={c.s.crawler_name} userKey={user.id} />
    </WorkspaceShell>
  )
}
