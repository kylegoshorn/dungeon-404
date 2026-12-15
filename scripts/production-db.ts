// Production database tool (Option A and empty-database initialization). Run by the teacher on their Mac.
// Never prints or stores the connection string. Temporary passwords are printed ONCE to this terminal.
//
//   DATABASE_URL=... npm run prod:check                      read-only report (safe at any time)
//   DATABASE_URL=... npm run prod:plan                       read-only: what a conversion would remove
//   DATABASE_URL=... INIT_ADMIN_USERNAME=... INIT_ADMIN_NAME=... INIT_TEACHER_USERNAME=... INIT_TEACHER_NAME=... \
//     npm run prod:init                                     empty database -> production (refuses if not empty)
//   DATABASE_URL=... INIT_...=... CONFIRM="CONVERT <ref>" npm run prod:convert
//                                                           demo database -> production (backup FIRST; see docs)
//
// Requires DEMO_MODE=false and AUTO_MIGRATE unset/false in this shell, so the operator states intent.
import { openDb } from '../src/lib/db.ts'
import { conversionPlan, convertDemoToProduction, forbiddenDatabase, initProduction, productionReport, projectRef, ProductionGuardError, type InitResult } from '../src/lib/production.ts'

const cmd = process.argv[2] ?? 'check'
const url = process.env.DATABASE_URL || undefined
const fail = (m: string): never => { console.error(m); process.exit(1) }

if (!['check', 'plan', 'init', 'convert'].includes(cmd)) fail(`Unknown command "${cmd}". Use check, plan, init or convert.`)
if (!url) fail('DATABASE_URL is required (the production tool never uses the local embedded database).')
if (forbiddenDatabase(url)) fail('Refusing to run: this DATABASE_URL points at the OASIS production project.')
const ref = projectRef(url)
const label = ref ?? new URL(url!).pathname.slice(1)
console.log(`Target: ${ref ? `Supabase project ${ref}` : `database "${label}" on ${new URL(url!).hostname}`}`)

if (cmd === 'init' || cmd === 'convert') {
  if (process.env.DEMO_MODE !== 'false') fail('Set DEMO_MODE=false in this shell to confirm a production (non-demo) setup.')
  if (process.env.AUTO_MIGRATE === 'true') fail('AUTO_MIGRATE must not be true for a production setup.')
}

const staff = () => ({
  admin: { username: process.env.INIT_ADMIN_USERNAME ?? '', displayName: process.env.INIT_ADMIN_NAME ?? '' },
  teacher: { username: process.env.INIT_TEACHER_USERNAME ?? '', displayName: process.env.INIT_TEACHER_NAME ?? '' },
})

function printResult(r: InitResult) {
  if (r.migrations.length) console.log('Applied migrations:', r.migrations.join(', '))
  if (r.alreadyInitialized) console.log('Already initialized for production: only missing library entries were added. No accounts created.')
  console.log('Report:', JSON.stringify(r.report, null, 2))
  if (r.accounts.length) {
    console.log('\nTemporary passwords (shown ONCE; each must be changed at first sign-in). Store them in your password manager now:')
    for (const a of r.accounts) console.log(`  ${a.role.padEnd(7)} ${a.username}  ${a.temporaryPassword}`)
    console.log('\nThe administrator also needs ADMIN_PASSCODE (12+ characters) set on the Production environment only.')
  }
}

const db = await openDb({ url })
try {
  if (cmd === 'check') console.log(JSON.stringify(await db.tx(productionReport), null, 2))
  if (cmd === 'plan') {
    const p = await db.tx(conversionPlan)
    console.log(JSON.stringify({ ...p, tables: p.tables.length }, null, 2))
    console.log(`To convert (after a VERIFIED backup), run prod:convert with CONFIRM="CONVERT ${label}".`)
  }
  if (cmd === 'init') printResult(await initProduction(db, staff()))
  if (cmd === 'convert') {
    const r = await convertDemoToProduction(db, { ...staff(), confirm: process.env.CONFIRM ?? '', label })
    console.log('Removed fictional records:', JSON.stringify(r.removed))
    printResult(r)
  }
} catch (e) {
  if (e instanceof ProductionGuardError) fail(e.message)
  throw e
} finally {
  await db.close()
}
