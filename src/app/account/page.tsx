import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { mustChangePassword } from '@/lib/security/accounts'
import { PasswordForm } from './form'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Account security' }

export default async function AccountPage() {
  const user = await requireStaff()
  const forced = await mustChangePassword(await getDb(), user.id)
  return <main className="stack" style={{ maxWidth: 520, margin: '3rem auto', padding: '0 1rem' }}>
    <h1>Account security</h1>
    <p className="muted">Signed in as <strong>{user.displayName}</strong>.</p>
    {forced && <p className="notice warn" role="alert">An administrator reset this account. Choose a new password to continue.</p>}
    <PasswordForm />
    {!forced && <a href="/teacher" className="dim">← Back to the Command Center</a>}
  </main>
}
