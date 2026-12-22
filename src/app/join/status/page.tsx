import Link from 'next/link'
import { cookies } from 'next/headers'
import { getDb } from '@/lib/db'
import { registrationByTicket, registrationReady, REG_COOKIE } from '@/lib/enrollment/registration'
import { HallAvatar } from '@/components/hall-avatar'
import { forgetTicketAction } from '@/app/actions/registration'
import { AutoRefresh } from './refresh'
import '../../landing.css'
import '../join.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Waiting for your teacher' }

// Shows only this device's own request: the student's name, the class they asked to join and the decision.
export default async function JoinStatus() {
  const ticket = (await cookies()).get(REG_COOKIE)?.value ?? ''
  const db = await getDb()
  const s = ticket && (await registrationReady(db)) ? await registrationByTicket(db, ticket) : null
  return (
    <main id="main" className="ld join">
      <section className="ld-gate" aria-labelledby="st-title">
        <div className="ld-backdrop" aria-hidden="true" />
        <div className="ld-entrance" style={{ gridColumn: '1 / -1', maxWidth: 560, margin: '0 auto', width: '100%' }}>
          <div className="panel join-status" role="status" aria-live="polite">
            <HallAvatar mood={s?.status === 'approved' ? 'excited' : s?.status === 'pending' ? 'neutral' : 'disappointed'} size={96} />
            {!s && <><h1 id="st-title" className="big">No request on this iPad</h1><p>Start again from <Link href="/join">Create Your Crawler</Link>, or sign in if your teacher already approved you.</p></>}
            {s?.status === 'pending' && <>
              <h1 id="st-title" className="big">Waiting for approval</h1>
              <div className="join-pulse" aria-hidden="true" />
              <p><strong>{s.name}</strong>, your request to join <strong>{s.classroom}</strong> was sent. Your teacher will approve it soon.</p>
              <p className="dim">This page checks again by itself. You do not need to fill anything in again.</p>
              <AutoRefresh seconds={8} />
            </>}
            {s?.status === 'approved' && <>
              <h1 id="st-title" className="big">You are in, crawler!</h1>
              <p><strong>{s.name}</strong> has been approved for <strong>{s.classroom}</strong>.</p>
              <p>Sign in with your <strong>first name</strong>, <strong>last initial</strong> and the <strong>PIN you chose</strong>. Then you will create your character.</p>
              {s.crawlerName && <p className="dim">Your starting crawler name is <strong>{s.crawlerName}</strong>. You can trade it once while you create your character.</p>}
              <form action={forgetTicketAction}><button className="btn portal">Go to sign in</button></form>
            </>}
            {s?.status === 'rejected' && <><h1 id="st-title" className="big">Not approved</h1><p>Your teacher did not approve this request. Ask your teacher what to do next. You may need to register again with a different PIN.</p><form action={forgetTicketAction}><button className="btn">Back to the start</button></form></>}
            {s?.status === 'expired' && <><h1 id="st-title" className="big">Request expired</h1><p>Your teacher did not review it in time. Ask your teacher to open registration and try again.</p><form action={forgetTicketAction}><button className="btn">Back to the start</button></form></>}
          </div>
        </div>
      </section>
    </main>
  )
}
