import Link from 'next/link'
import { after } from 'next/server'
import { appearanceFromPrefs } from '@/lib/art/appearance'
import { borderOf } from '@/lib/art/customize'
import { requireStudent } from '@/lib/auth'
import { getCrawler } from '@/lib/crawler-data'
import { Avatar } from '@/components/art'
import { WorkspaceShell } from '@/components/navigation/shell'
import { Announcer, HallButton, SignOutButton } from '@/components/announcer'
import { CheckpointOverlay } from '@/components/checkpoint-overlay'
import { RehearsalBanner } from '@/components/rehearsal-banner'
import { getDb } from '@/lib/db'
import { peekProgress } from '@/lib/ascension/server'
import { activeSeasonId } from '@/lib/game/engine'
import { redirect } from 'next/navigation'
import { eastTimeReady, studentMembership } from '@/lib/east-time/core'
import { catchUpAfterVisit } from '@/lib/achievements/catch-up'
import './premium.css'

export const dynamic = 'force-dynamic'

export default async function CrawlerLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await requireStudent()
  const c = await getCrawler(user.id)
  const db = await getDb()
  const eastTime = (await eastTimeReady(db)) && !!(await studentMembership(db, user.id))
  // East Time-only students have no crawler: they go straight to their daily form.
  if (!c && eastTime) redirect('/east-time')
  const season = await activeSeasonId(db)
  const points = c ? (await peekProgress(db, user.id, c.s.level))?.unspent ?? 0 : 0
  if (!c)
    return (
      <main className="main">
        <p className="notice err">Crawler record not found.</p>
      </main>
    )
  // Automatic achievements catch up after this page is on its way. Off: nothing is scheduled and the menu stays as it was.
  const automatic = c.cfg.achievements.on
  if (automatic) after(() => catchUpAfterVisit(db))
  return (
    <WorkspaceShell
      identity={c.s.crawler_name}
      hide={[...(c.premium.gallery ? [] : ['/crawler/collection']), automatic ? '/crawler/codex?tab=achievement' : '/crawler/achievements']}
      badges={points ? { '/crawler/identity': { count: points, label: points === 1 ? 'stat point to spend' : 'stat points to spend' } } : undefined}
      controls={
        <>
          <HallButton crawlerName={c.s.crawler_name} />
          {eastTime && <Link href="/east-time" className="btn sm ghost">East Time</Link>}
          <Link href="/crawler/loot" className="btn sm ghost">
            Loot · {c.unopened}
          </Link>
          <Link href="/crawler" aria-label="Your crawler">
            <Avatar
              raceArt={(c.race?.data?.art as string) ?? null}
              appearance={appearanceFromPrefs(c.s.prefs)}
              palette={c.s.palette}
              border={borderOf(c.s.prefs).color}
              backdrop={c.backdrop}
              frameArt={c.equipped.frame?.data?.art as string}
              backgroundArt={c.equipped.background?.data?.art as string}
              size={42}
            />
          </Link>
          <SignOutButton />
        </>
      }
    >
      {children}
      <RehearsalBanner />
      <CheckpointOverlay />
      <Announcer crawlerName={c.s.crawler_name} userKey={user.id} seasonKey={season} hold={(c.s.prefs as Record<string, unknown> | null)?.createCharacter === true && (c.s.prefs as Record<string, unknown>)?.onboarding === 'pending'} />
    </WorkspaceShell>
  )
}
