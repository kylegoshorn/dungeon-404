import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms } from '@/lib/access'
import { classSecurity, lockedNetworks, pinReadiness, securityReady, teacherAccounts, NETWORK_LOCK, STUDENT_LOCK } from '@/lib/security/accounts'
import { SecurityClient } from './client'
import './security.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Sign-in Security' }

export default async function SecurityPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const user = await requireStaff(), db = await getDb(), sp = await searchParams
  if (!(await securityReady(db))) return <div className="stack"><h1>Sign-in Security</h1><p className="notice warn">Unavailable · migration 070 requires approval.</p></div>
  const classes = await staffClassrooms(db, user)
  const cls = classes.find(c => c.id === sp.c) ?? classes[0]
  const rows = cls ? await classSecurity(db, user, cls.id) : []
  const teachers = user.role === 'admin' ? await teacherAccounts(db, user) : []
  const networks = user.role === 'admin' ? await lockedNetworks(db, user) : []
  const readiness = await pinReadiness(db, user)
  return <div className="stack">
    <header className="page-head"><div><div className="kicker">Private teacher workspace</div><h1>Sign-in Security</h1>
      <p className="muted">Replace legacy 4–5 digit PINs (and PINs of unknown length) with random 6-digit PINs, and clear sign-in lockouts. Old PINs keep working until you replace them. Every change is recorded in the audit log. <a href="/account">Change your own password</a>.</p></div></header>
    {readiness ? <p className={readiness.needsReplacement ? 'notice warn' : 'notice ok'} data-testid="pin-launch-readiness">
      {readiness.needsReplacement
        ? `Launch readiness: ${readiness.needsReplacement} of ${readiness.real} real student account${readiness.real === 1 ? '' : 's'} ${user.role === 'admin' ? 'in every class' : 'in your classes'} still ${readiness.needsReplacement === 1 ? 'needs' : 'need'} a six-digit PIN (${readiness.legacyShort} legacy 4–5 digit, ${readiness.unknown} unknown length). Replace them before classroom launch.`
        : readiness.real === 1
          ? `Launch readiness: the 1 real student account ${user.role === 'admin' ? 'in every class' : 'in your classes'} has a six-digit PIN.`
          : `Launch readiness: all ${readiness.real} real student accounts ${user.role === 'admin' ? 'in every class' : 'in your classes'} have six-digit PINs.`}
    </p> : <p className="notice warn">Six-digit PIN tracking is unavailable · migration 080 requires approval.</p>}
    <form className="row"><label>Class <select name="c" defaultValue={cls?.id}>{classes.map(c => <option key={c.id} value={c.id}>{c.name} · P{c.period}</option>)}</select></label><button className="btn sm">Show</button></form>
    <SecurityClient rows={rows} lockMinutes={STUDENT_LOCK.minutes} admin={user.role === 'admin'} networks={networks} networkLock={NETWORK_LOCK} teachers={teachers.map(t => ({ id: t.id, name: t.display_name, username: t.username, mustChange: t.must_change_password }))} />
  </div>
}
