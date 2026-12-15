// Student-record deletion (district retention requests). Administrator-only, preview first, exact
// confirmation, verified backup required. Deleted school IDs are kept only as one-way hashes
// ("tombstones") so a roster import or a restored backup cannot quietly bring the student back.
//
// Tombstones live in app_secrets (name `tombstone:student:<sha256>`), which already exists hosted
// (migration 004), has RLS with no Data API grants, and is never wiped or reseeded. This needs no new
// migration, so the 011/012 activation is unchanged.
import { createHash } from 'node:crypto'
import type { Queryable } from './db.ts'
import type { SessionUser } from './auth.ts'
import { GameError } from './game/engine.ts'

export const TOMBSTONE_PREFIX = 'tombstone:student:'
export const DELETED_LABEL = '[deleted student]'
export const BACKUP_MAX_AGE_HOURS = 24
const SKIP_TABLES = new Set(['schema_migrations', 'app_secrets', 'students', 'app_users'])
const LOCK = 404_077

/** One-way hash of a school ID. Only this is kept after deletion. */
export function tombstoneHash(studentCode: string) {
  return createHash('sha256').update('d404-tombstone:v1:' + studentCode.trim().toUpperCase()).digest('hex')
}

function assertAdmin(user: SessionUser | null | undefined) {
  if (!user || user.role !== 'admin') throw new GameError('Only an administrator can delete student records.', 403)
}

async function hasSecrets(q: Queryable) {
  const [r] = await q.query<{ ok: boolean }>(`select to_regclass('public.app_secrets') is not null as ok`)
  return !!r?.ok
}

/** School IDs (from the list given) whose records were deleted. */
export async function tombstonedCodes(q: Queryable, codes: string[]): Promise<Set<string>> {
  if (!codes.length || !(await hasSecrets(q))) return new Set()
  const names = codes.map(c => TOMBSTONE_PREFIX + tombstoneHash(c))
  const rows = await q.query<{ name: string }>('select name from app_secrets where name = any($1::text[])', [names])
  const hit = new Set(rows.map(r => r.name))
  return new Set(codes.filter(c => hit.has(TOMBSTONE_PREFIX + tombstoneHash(c))))
}

type Target = { user_id: string; student_code: string; real_name: string; crawler_name: string; classroom: string }
type Column = { table: string; column: string; type: 'jsonb' | 'text' }

/** Student-owned East Time rows (keyed by user_id), reports first. Empty before migration 014. */
async function eastTimeTables(q: Queryable) {
  const have = new Set((await q.query<{ t: string }>(`select table_name as t from information_schema.tables where table_schema = 'public' and table_name in ('east_time_reports','east_time_members')`)).map(r => r.t))
  return ['east_time_reports', 'east_time_members'].filter(t => have.has(t))
}

async function studentIdTables(q: Queryable) {
  return (await q.query<{ t: string }>(`select table_name as t from information_schema.columns
    where table_schema = 'public' and column_name = 'student_id' and data_type = 'uuid' order by 1`)).map(r => r.t).filter(t => !SKIP_TABLES.has(t))
}

async function freeTextColumns(q: Queryable): Promise<Column[]> {
  const rows = await q.query<{ table_name: string; column_name: string; data_type: string }>(`select c.table_name, c.column_name, c.data_type
    from information_schema.columns c join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.data_type in ('jsonb', 'text') order by 1, 2`)
  return rows.filter(r => !SKIP_TABLES.has(r.table_name)).map(r => ({ table: r.table_name, column: r.column_name, type: r.data_type as 'jsonb' | 'text' }))
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const ident = (s: string) => '"' + s.replace(/"/g, '""') + '"'

/** Markers that identify a student inside historical text: id, school ID, crawler name (whole token), exact real name. */
function markers(targets: Target[]) {
  const tokens = targets.flatMap(t => [t.user_id, t.student_code, t.crawler_name]).filter(Boolean)
  const tokenRe = new RegExp(`(?<![A-Za-z0-9_-])(?:${tokens.map(esc).join('|')})(?![A-Za-z0-9_-])`, 'g')
  const names = new Set(targets.map(t => t.real_name.trim().toLowerCase()))
  // Full real names as a whole phrase, any case (e.g. "Maya Lopez" inside a staff note).
  const nameRe = new RegExp(`(?<![\\p{L}\\p{N}])(?:${targets.map(t => esc(t.real_name.trim()).replace(/\s+/g, '\\s+')).join('|')})(?![\\p{L}\\p{N}])`, 'giu')
  const likes = [...tokens, ...targets.map(t => t.real_name.trim())].map(s => '%' + s.replace(/[\\%_]/g, m => '\\' + m) + '%')
  const hitsString = (s: string) => { tokenRe.lastIndex = 0; nameRe.lastIndex = 0; return tokenRe.test(s) || nameRe.test(s) || names.has(s.trim().toLowerCase()) }
  const scrubString = (s: string) => names.has(s.trim().toLowerCase()) ? DELETED_LABEL : s.replace(tokenRe, DELETED_LABEL).replace(nameRe, DELETED_LABEL)
  const mentions = (v: unknown): boolean => typeof v === 'string' ? hitsString(v)
    : Array.isArray(v) ? v.some(mentions)
    : v && typeof v === 'object' ? Object.entries(v).some(([k, x]) => hitsString(k) || mentions(x)) : false
  /** An exact account id becomes null (e.g. a seat in a seating chart, which keeps its length). Arrays drop whole entries that mention the student (rows of an import, a grading snapshot…); keys naming them go; strings are redacted. */
  const ids = new Set(targets.map(t => t.user_id))
  const scrub = (v: unknown): unknown => {
    if (typeof v === 'string') return ids.has(v) ? null : scrubString(v) // an id slot (a seat, a link) becomes empty
    if (Array.isArray(v)) return v.filter(x => !(x && typeof x === 'object' && mentions(x))).map(scrub)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => !hitsString(k)).map(([k, x]) => [k, scrub(x)]))
    return v
  }
  return { likes, mentions, scrub, scrubString, hitsString }
}

async function findReferences(q: Queryable, targets: Target[], lock: boolean) {
  const m = markers(targets)
  const out: { table: string; column: string; ctid: string; value: unknown }[] = []
  for (const c of await freeTextColumns(q)) {
    const expr = c.type === 'jsonb' ? `${ident(c.column)}::text` : ident(c.column)
    const rows = await q.query<{ ctid: string; v: unknown }>(
      `select ctid::text as ctid, ${ident(c.column)} as v from public.${ident(c.table)} where ${expr} ilike any($1::text[])${lock ? ' for update' : ''}`, [m.likes])
    for (const r of rows) if (c.type === 'jsonb' ? m.mentions(r.v) : m.hitsString(String(r.v)) || String(r.v) !== m.scrubString(String(r.v))) out.push({ table: c.table, column: c.column, ctid: r.ctid, value: r.v })
  }
  return { refs: out, m }
}

export type DeletionPreview = {
  targets: { studentCode: string; name: string; crawlerName: string; classroom: string }[]
  notFound: string[]
  deleteCounts: Record<string, number>
  redactCounts: Record<string, number>
  totalRows: number
  planHash: string
  confirmation: string
}

async function resolve(q: Queryable, codes: string[]) {
  const wanted = [...new Set(codes.map(c => c.trim().toUpperCase()).filter(Boolean))]
  if (!wanted.length) throw new GameError('List at least one school ID.')
  if (wanted.length > 200) throw new GameError('Delete at most 200 students at a time.')
  // A school ID (legacy), a Dungeon 404 internal ID, or — for East Time-only accounts, which have no
  // students row — the internal account ID. Those accounts use their ID as their "code" (tombstone included).
  const targets = await q.query<Target & { matched: string }>(`select s.user_id, s.student_code, s.real_name, s.crawler_name, c.name as classroom,
      case when upper(s.student_code) = any($1::text[]) then upper(s.student_code) else upper(s.user_id::text) end as matched
    from students s join classrooms c on c.id = s.classroom_id where upper(s.student_code) = any($1::text[]) or upper(s.user_id::text) = any($1::text[])
    union all
    select u.id, u.id::text, u.display_name, u.username, 'East Time only', upper(u.id::text)
    from app_users u where u.role = 'student' and upper(u.id::text) = any($1::text[]) and not exists (select 1 from students s where s.user_id = u.id)
    order by 2`, [wanted])
  const found = new Set(targets.map(t => t.matched))
  return { targets: targets.map(({ matched: _, ...t }) => t), notFound: wanted.filter(c => !found.has(c)) }
}

async function buildPreview(q: Queryable, codes: string[], lock = false) {
  const { targets, notFound } = await resolve(q, codes)
  const ids = targets.map(t => t.user_id)
  const deleteCounts: Record<string, number> = {}
  if (ids.length) {
    for (const t of await studentIdTables(q)) {
      const [{ n }] = await q.query<{ n: number }>(`select count(*)::int as n from public.${ident(t)} where student_id = any($1::uuid[])`, [ids])
      if (n) deleteCounts[t] = n
    }
    for (const t of await eastTimeTables(q)) {
      const [{ n }] = await q.query<{ n: number }>(`select count(*)::int as n from public.${ident(t)} where user_id = any($1::uuid[])`, [ids])
      if (n) deleteCounts[t] = n
    }
    const [{ n: sessions }] = await q.query<{ n: number }>('select count(*)::int as n from sessions where user_id = any($1::uuid[])', [ids])
    if (sessions) deleteCounts.sessions = sessions
    const [{ n: crawlers }] = await q.query<{ n: number }>('select count(*)::int as n from students where user_id = any($1::uuid[])', [ids])
    if (crawlers) deleteCounts.students = crawlers
    deleteCounts.app_users = ids.length
  }
  const { refs, m } = ids.length ? await findReferences(q, targets, lock) : { refs: [], m: null }
  const redactCounts: Record<string, number> = {}
  for (const r of refs) redactCounts[`${r.table}.${r.column}`] = (redactCounts[`${r.table}.${r.column}`] ?? 0) + 1
  const totalRows = Object.values(deleteCounts).reduce((a, b) => a + b, 0)
  const planHash = createHash('sha256').update(JSON.stringify({ ids: [...ids].sort(), deleteCounts, redactCounts })).digest('hex')
  const n = targets.length
  const preview: DeletionPreview = {
    targets: targets.map(t => ({ studentCode: t.student_code, name: t.real_name, crawlerName: t.crawler_name, classroom: t.classroom })),
    notFound, deleteCounts, redactCounts, totalRows, planHash,
    confirmation: `DELETE ${n} STUDENT${n === 1 ? '' : 'S'} ${planHash.slice(0, 8)}`,
  }
  return { preview, targets, refs, m }
}

/** Read-only: what a deletion would remove and redact. Nothing changes. */
export async function previewStudentDeletion(q: Queryable, user: SessionUser, codes: string[]): Promise<DeletionPreview> {
  assertAdmin(user)
  return (await buildPreview(q, codes)).preview
}

/** Proof that a backup of this database was restored and verified (written by scripts/d404-backup.sh, checked by the CLI). */
export type BackupProof = { sha256: string; verifiedAt: string; target: string }

export type DeletionReceipt = {
  kind: 'd404-student-deletion'; version: 1; deletedAt: string; planHash: string; students: number
  userIds: string[]; codeHashes: string[]; rowsDeleted: Record<string, number>; rowsRedacted: Record<string, number>
  backup: { sha256: string; verifiedAt: string }
}

/**
 * Deletes the listed students and everything that belongs to them, redacts them from history kept for
 * other students (imports, grading snapshots, audit notes, announcements), records tombstones, and
 * returns a receipt with no names in it. All in the caller's transaction: any error rolls back everything.
 */
export async function deleteStudentRecords(q: Queryable, user: SessionUser, input: { codes: string[]; confirm: string; backup: BackupProof | null; target: string; now?: Date }): Promise<DeletionReceipt> {
  assertAdmin(user)
  const now = input.now ?? new Date()
  const b = input.backup
  if (!b || !/^[0-9a-f]{64}$/.test(b.sha256)) throw new GameError('A verified backup is required before deleting student records. Run scripts/d404-backup.sh backup pre-release first.')
  if (b.target !== input.target) throw new GameError('The verified backup is of a different database.')
  const age = (now.getTime() - Date.parse(b.verifiedAt)) / 3_600_000
  if (!(age >= 0 && age <= BACKUP_MAX_AGE_HOURS)) throw new GameError(`The verified backup must be less than ${BACKUP_MAX_AGE_HOURS} hours old. Make a new one.`)
  await q.query('select pg_advisory_xact_lock($1)', [LOCK])
  const { preview, targets, refs, m } = await buildPreview(q, input.codes, true)
  if (preview.notFound.length) throw new GameError(`Not found: ${preview.notFound.join(', ')}. Nothing was deleted.`)
  if (input.confirm !== preview.confirmation) throw new GameError(`Type exactly "${preview.confirmation}" to confirm. Nothing was deleted.`)
  if (!(await hasSecrets(q))) throw new GameError('This database is missing app_secrets (migration 004).')
  const ids = targets.map(t => t.user_id)

  // One update per row (a row can mention the student in several columns; its ctid changes once updated).
  const byRow = new Map<string, typeof refs>()
  for (const r of refs) byRow.set(`${r.table}|${r.ctid}`, [...(byRow.get(`${r.table}|${r.ctid}`) ?? []), r])
  for (const cols of byRow.values()) {
    const sets = cols.map((c, i) => `${ident(c.column)} = $${i + 2}${typeof c.value === 'string' ? '' : '::jsonb'}`).join(', ')
    const vals = cols.map(c => typeof c.value === 'string' ? m!.scrubString(c.value) : JSON.stringify(m!.scrub(c.value)))
    const done = await q.query(`update public.${ident(cols[0].table)} set ${sets} where ctid = $1::tid returning 1`, [cols[0].ctid, ...vals])
    if (done.length !== 1) throw new GameError('A record changed during the deletion. Nothing was deleted; try again.')
  }
  // East Time reports and memberships (migration 014) belong to the student: delete them before the
  // reference check below, which would otherwise stop on their required user_id.
  for (const t of await eastTimeTables(q)) await q.query(`delete from public.${ident(t)} where user_id = any($1::uuid[])`, [ids])
  // Other references to the accounts (e.g. "updated by"): cleared where optional; anything required stops the deletion.
  for (const f of await q.query<{ tbl: string; col: string; notnull: boolean }>(`select c.conrelid::regclass::text as tbl, a.attname as col, a.attnotnull as notnull
      from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
      where c.contype = 'f' and c.confrelid = 'public.app_users'::regclass and c.conrelid not in ('public.students'::regclass, 'public.sessions'::regclass)`)) {
    const t = f.tbl.replace(/^public\./, '')
    if (SKIP_TABLES.has(t)) continue
    if (f.notnull) {
      const [{ n }] = await q.query<{ n: number }>(`select count(*)::int as n from public.${ident(t)} where ${ident(f.col)} = any($1::uuid[])`, [ids])
      if (n) throw new GameError(`${t}.${f.col} still needs these accounts. Nothing was deleted.`)
    } else await q.query(`update public.${ident(t)} set ${ident(f.col)} = null where ${ident(f.col)} = any($1::uuid[])`, [ids])
  }
  // Children first (some tables have no foreign key or a NO ACTION one), then the account (cascades the rest).
  for (const t of await studentIdTables(q)) await q.query(`delete from public.${ident(t)} where student_id = any($1::uuid[])`, [ids])
  await q.query('delete from sessions where user_id = any($1::uuid[])', [ids])
  await q.query('delete from students where user_id = any($1::uuid[])', [ids])
  await q.query('delete from app_users where id = any($1::uuid[])', [ids])

  const codeHashes = targets.map(t => tombstoneHash(t.student_code))
  for (const h of codeHashes) {
    await q.query(`insert into app_secrets(name, value) values ($1, $2) on conflict (name) do nothing`, [TOMBSTONE_PREFIX + h, h])
  }
  await q.query(`insert into audit_log(actor_id, action, entity_type, entity_id, metadata) values ($1, 'students.deleted', 'retention', $2, $3::jsonb)`,
    [user.id, preview.planHash.slice(0, 16), JSON.stringify({ students: ids.length, rowsDeleted: preview.totalRows, backupSha256: b.sha256 })])
  return {
    kind: 'd404-student-deletion', version: 1, deletedAt: now.toISOString(), planHash: preview.planHash, students: ids.length,
    userIds: ids, codeHashes, rowsDeleted: preview.deleteCounts, rowsRedacted: preview.redactCounts, backup: { sha256: b.sha256, verifiedAt: b.verifiedAt },
  }
}

/** Students from deletion receipts that are present in this database (e.g. a restored older backup). */
export async function ledgerMatches(q: Queryable, receipts: Pick<DeletionReceipt, 'userIds' | 'codeHashes'>[]) {
  const ids = new Set(receipts.flatMap(r => r.userIds)), hashes = new Set(receipts.flatMap(r => r.codeHashes))
  const rows = await q.query<{ user_id: string; student_code: string }>(`select u.id as user_id, coalesce(s.student_code, u.id::text) as student_code
    from app_users u left join students s on s.user_id = u.id where u.role = 'student'`)
  return rows.filter(r => ids.has(r.user_id) || hashes.has(tombstoneHash(r.student_code)))
}

/**
 * After restoring a backup taken before a deletion: deletes those students again (same rules, with a
 * fresh verified backup) and restores the tombstones. Returns the number of students removed.
 */
export async function reapplyDeletions(q: Queryable, user: SessionUser, receipts: DeletionReceipt[], backup: BackupProof | null, target: string, now = new Date()) {
  assertAdmin(user)
  for (const r of receipts) for (const h of r.codeHashes) {
    if (!/^[0-9a-f]{64}$/.test(h)) throw new GameError('Invalid deletion receipt.')
  }
  const present = await ledgerMatches(q, receipts)
  let removed = 0
  if (present.length) {
    const codes = present.map(p => p.student_code)
    const { preview } = await buildPreview(q, codes)
    removed = (await deleteStudentRecords(q, user, { codes, confirm: preview.confirmation, backup, target, now })).students
  }
  for (const h of receipts.flatMap(r => r.codeHashes)) {
    await q.query(`insert into app_secrets(name, value) values ($1, $2) on conflict (name) do nothing`, [TOMBSTONE_PREFIX + h, h])
  }
  return removed
}
