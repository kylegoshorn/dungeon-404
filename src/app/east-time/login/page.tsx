import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSessionUser, homeFor } from '@/lib/auth'
import { StaffLogin } from '@/components/login-forms'
import { safeNext } from '@/lib/east-time/core'
import '../east-time.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'East Time sign-in', robots: { index: false } }

export default async function EastTimeLogin({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next) ?? '/east-time/portal'
  const user = await getSessionUser()
  if (user) redirect(user.role === 'student' ? homeFor('student') : next)
  return (
    <main className="et-main stack" style={{ maxWidth: 460 }}>
      <h1>East Time Team Portal</h1>
      <p className="dim">Core team teachers: sign in with the username and password Mr. Goshorn gave you. A temporary password must be changed the first time.</p>
      <StaffLogin next={next} eastTime />
      <Link href="/east-time/demo" className="btn ghost">Preview with fictional student reports</Link>
    </main>
  )
}
