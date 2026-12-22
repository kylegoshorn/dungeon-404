import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSessionUser, homeFor } from '@/lib/auth'
import { newRequestId } from '@/lib/enrollment/registration'
import { HallAvatar } from '@/components/hall-avatar'
import { BRAND } from '@/lib/worlds'
import { JoinForm } from './join-form'
import '../landing.css'
import './join.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Create Your Crawler' }

export default async function JoinPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const user = await getSessionUser()
  if (user) redirect(homeFor(user.role))
  const { code } = await searchParams
  return (
    <main id="main" className="ld join">
      <section className="ld-gate" aria-labelledby="join-title">
        <div className="ld-backdrop" aria-hidden="true" />
        <div className="ld-lockup">
          <p className="ld-presents"><span aria-hidden="true" className="ld-rule" />{BRAND.presenter}</p>
          <h1 id="join-title" className="ld-logo">CREATE YOUR <span>CRAWLER</span><small>New crawler intake</small></h1>
          <div className="join-hall">
            <HallAvatar mood="excited" size={84} />
            <p><strong>H.A.L.L.:</strong> “A new crawler! Give me your first name, your last initial and your class code. Then pick a six-digit PIN you will remember. I will tell your teacher you are here.”</p>
          </div>
          <ul className="join-rules">
            <li>Only your <strong>first name</strong> and <strong>last initial</strong>. Never your last name.</li>
            <li>Your PIN is secret. Your teacher never sees it. Do not share it.</li>
            <li>Your teacher approves you before you can sign in.</li>
          </ul>
        </div>
        <div className="ld-entrance">
          <div className="panel join-panel">
            <JoinForm code={(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)} requestId={newRequestId()} />
          </div>
          <p className="dim join-back"><Link href="/">Already have a crawler? Sign in</Link></p>
        </div>
      </section>
    </main>
  )
}
