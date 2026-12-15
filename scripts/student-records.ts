// Student-record deletion for district retention requests. ADMINISTRATOR ONLY, run on the administrator's Mac.
// Never prints the connection string. See docs/STUDENT_DATA_RETENTION.md for the full procedure.
//
//   DATABASE_URL=... node --experimental-strip-types scripts/student-records.ts target
//   DATABASE_URL=... ADMIN_USERNAME=... STUDENT_IDS="NEMS-1234 NEMS-5678" ... preview        read-only
//   ... STUDENT_IDS=... CONFIRM="DELETE 2 STUDENTS ab12cd34" BACKUP_RECEIPT=/Volumes/D404-Backups/<file>.verified.json ... delete
//   ... BACKUP_RECEIPT=... reapply          after restoring an older backup: deletes ledger students again
//   ... ledger-check                        read-only: are any deleted students present in this database?
//
// D404_VAULT (default /Volumes/D404-Backups) holds the deletion ledger: deletions/*.json (hashes, no names).
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync, appendFileSync, unlinkSync } from 'node:fs'
import path from 'node:path'
import { openDb, type Queryable } from '../src/lib/db.ts'
import { forbiddenDatabase, targetId } from '../src/lib/production.ts'
import type { SessionUser } from '../src/lib/auth.ts'
import { deleteStudentRecords, ledgerMatches, previewStudentDeletion, reapplyDeletions, type BackupProof, type DeletionReceipt } from '../src/lib/retention.ts'

const cmd = process.argv[2] ?? ''
const fail = (m: string): never => { console.error(`STOP: ${m}`); process.exit(1) }
if (!['target', 'preview', 'delete', 'reapply', 'ledger-check'].includes(cmd)) fail('Use one of: target, preview, delete, reapply, ledger-check.')
const url = process.env.DATABASE_URL || fail('DATABASE_URL is required.')
if (forbiddenDatabase(url)) fail('This DATABASE_URL points at the OASIS project.')
const target = targetId(url) ?? fail('Could not read the database address.')
if (cmd === 'target') { console.log(target); process.exit(0) }

const vault = process.env.D404_VAULT || '/Volumes/D404-Backups'
const ledgerDir = path.join(vault, 'deletions')
// STUDENT_IDS may list school-format codes (legacy rosters) or Dungeon 404 internal IDs (the UUID on the
// sign-in card; minimized rosters have no school ID). Internal IDs are resolved to the stored code below.
let codes = (process.env.STUDENT_IDS ?? '').split(/[\s,;]+/).filter(Boolean)
const INTERNAL = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function readLedger(): DeletionReceipt[] {
  if (!existsSync(ledgerDir)) return []
  return readdirSync(ledgerDir).filter(f => f.endsWith('.json')).sort().map(f => {
    const r = JSON.parse(readFileSync(path.join(ledgerDir, f), 'utf8')) as DeletionReceipt
    if (r.kind !== 'd404-student-deletion' || !Array.isArray(r.userIds) || !Array.isArray(r.codeHashes)) fail(`${f} is not a deletion receipt.`)
    return r
  })
}

/** The receipt d404-backup.sh writes only after a restore and a table-content comparison both succeed. */
function backupProof(): BackupProof {
  const file = process.env.BACKUP_RECEIPT || fail('BACKUP_RECEIPT is required: the .verified.json file from scripts/d404-backup.sh (made within 24 hours).')
  if (!existsSync(file)) fail(`${file} does not exist.`)
  const r = JSON.parse(readFileSync(file, 'utf8')) as { status?: string; file?: string; sha256?: string; verified_at?: string; target?: string }
  if (r.status !== 'verified' || !r.file || !r.sha256 || !r.verified_at || !r.target) fail('The backup receipt is incomplete or not verified.')
  const enc = path.join(path.dirname(file), path.basename(r.file!))
  if (!existsSync(enc)) fail(`The backup file ${path.basename(enc)} is missing next to its receipt.`)
  const sum = createHash('sha256').update(readFileSync(enc)).digest('hex')
  if (sum !== r.sha256) fail('The backup file does not match its receipt (checksum differs).')
  if (r.target !== target) fail(`The verified backup is of ${r.target}, not of this database (${target}).`)
  return { sha256: r.sha256!, verifiedAt: r.verified_at!, target: r.target! }
}

async function admin(q: Queryable): Promise<SessionUser> {
  const name = process.env.ADMIN_USERNAME || fail('ADMIN_USERNAME is required (an active administrator account; it is recorded in the audit log).')
  const [u] = await q.query<{ id: string; role: string; active: boolean; is_demo: boolean }>('select id, role, active, is_demo from app_users where lower(username) = lower($1)', [name])
  if (!u || u.role !== 'admin' || !u.active) fail(`${name} is not an active administrator account.`)
  // Demo accounts are fictional; only the fictional-data rehearsal may act through one.
  if (u!.is_demo && process.env.D404_REHEARSAL !== '1') fail(`${name} is a demo account. Use your own administrator account.`)
  return { id: u!.id, role: 'admin', username: name, displayName: name, isDemo: false } as SessionUser
}

function saveReceipt(r: DeletionReceipt, pendingName: string) {
  mkdirSync(ledgerDir, { recursive: true, mode: 0o700 })
  writeFileSync(path.join(ledgerDir, pendingName), JSON.stringify(r, null, 2) + '\n', { mode: 0o600 })
}

console.log(`Target: ${target}`)
const db = await openDb({ url })
try {
  if (codes.some(c => INTERNAL.test(c))) {
    const ids = codes.filter(c => INTERNAL.test(c))
    const found = new Map((await db.query<{ user_id: string; student_code: string }>('select user_id::text, student_code from students where user_id = any($1::uuid[])', [ids])).map(r => [r.user_id, r.student_code]))
    // An unknown internal ID stays as typed, so the preview reports it as "not found" and deletion refuses.
    codes = codes.map(c => (INTERNAL.test(c) ? found.get(c.toLowerCase()) ?? c : c))
  }
  if (cmd === 'ledger-check') {
    const ledger = readLedger()
    const present = await db.tx(q => ledgerMatches(q, ledger))
    console.log(`Deletion ledger: ${ledger.length} receipt(s), ${ledger.reduce((n, r) => n + r.students, 0)} student(s). Present in this database: ${present.length}.`)
    if (present.length) { console.log('This database contains deleted students (an older backup?). Run "reapply" before using it.'); process.exitCode = 3 }
  } else if (cmd === 'preview') {
    if (!codes.length) fail('Set STUDENT_IDS to the school IDs to delete (for example "NEMS-1234 NEMS-5678").')
    const p = await db.tx(async q => previewStudentDeletion(q, await admin(q), codes))
    console.log('\nStudents (shown only in this terminal):')
    for (const t of p.targets) console.log(`  ${t.studentCode}  ${t.name}  (${t.crawlerName}, ${t.classroom})`)
    if (p.notFound.length) console.log(`Not found: ${p.notFound.join(', ')}  (a deletion refuses until the list is exact)`)
    console.log('\nRows to delete:', JSON.stringify(p.deleteCounts, null, 2))
    console.log('Historical entries to redact (kept for other students, the name/ID replaced):', JSON.stringify(p.redactCounts, null, 2))
    console.log(`\nNothing has changed. To delete, make a verified backup first, then run "delete" with:\n  CONFIRM="${p.confirmation}"`)
  } else if (cmd === 'delete') {
    if (!codes.length) fail('Set STUDENT_IDS.')
    const proof = backupProof()
    const pending = `.pending-${Date.now()}.json`
    const r = await db.tx(async q => {
      const receipt = await deleteStudentRecords(q, await admin(q), { codes, confirm: process.env.CONFIRM ?? '', backup: proof, target })
      saveReceipt(receipt, pending) // written before commit; kept only if the commit succeeds
      return receipt
    }).catch(e => { try { unlinkSync(path.join(ledgerDir, pending)) } catch {} ; throw e })
    const final = `${r.deletedAt.slice(0, 10)}-${r.planHash.slice(0, 8)}.json`
    renameSync(path.join(ledgerDir, pending), path.join(ledgerDir, final))
    appendFileSync(path.join(ledgerDir, 'tombstones.txt'), r.codeHashes.join('\n') + '\n', { mode: 0o600 })
    console.log(`Deleted ${r.students} student(s): ${Object.values(r.rowsDeleted).reduce((a, b) => a + b, 0)} rows removed, ${Object.values(r.rowsRedacted).reduce((a, b) => a + b, 0)} historical entries redacted.`)
    console.log(`Ledger receipt: ${path.join(ledgerDir, final)} (no names). Keep it as long as any backup taken before ${r.deletedAt.slice(0, 10)} exists.`)
  } else if (cmd === 'reapply') {
    const ledger = readLedger()
    if (!ledger.length) fail(`No deletion receipts in ${ledgerDir}.`)
    const proof = backupProof()
    const n = await db.tx(async q => reapplyDeletions(q, await admin(q), ledger, proof, target))
    console.log(`Re-applied ${ledger.length} deletion receipt(s): ${n} student(s) removed again, tombstones restored.`)
  }
} catch (e) {
  fail(e instanceof Error ? e.message : String(e))
} finally {
  await db.close()
}
