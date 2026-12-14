// Weekly XP CSV import: preview, atomic and idempotent posting, history and roster controls.
// Port of the OASIS weekly_xp_import_preview / weekly_xp_import_apply functions (20261118220112_weekly_xp_csv_import.sql)
// onto Dungeon 404's ledger: regular XP goes through awardXp, keys through setKeycard (which adds its one-time bonus).
import { createHmac, timingSafeEqual } from 'node:crypto'
import type { Queryable, Row } from '../db.ts'
import { GameError, audit, awardXp, setKeycard, getConfig, activeSeasonId } from '../game/engine.ts'
import { canonical, ID_PATTERN, KEY_TYPES, type ImportPreview, type ImportReceipt, type ImportRow, type KeyType, type PreviewRow } from './model.ts'

export const PREVIEW_MINUTES = 10
export const REASON_PREFIX = 'Weekly XP'
export type Staff = { id: string; role: string }

/** True once migration 004 is applied (hosted databases apply migrations manually). */
export async function importReady(q: Queryable) {
  const [r] = await q.query<{ ok: boolean }>(`select to_regclass('public.weekly_xp_import_batches') is not null as ok`)
  return r.ok
}

/** Classrooms whose students this staff member may import for (null = admin, every class). */
async function scopeOf(q: Queryable, user: Staff) {
  if (user.role === 'admin') return null
  return (await q.query<{ id: string }>('select id from classrooms where teacher_id = $1', [user.id])).map(r => r.id)
}

function assertRows(rows: ImportRow[]) {
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 500) throw new GameError('Choose 1–500 student rows.')
  const seen = new Set<string>()
  for (const r of rows) {
    if (!r || !ID_PATTERN.test(r.oasis_id) || seen.has(r.oasis_id)) throw new GameError('Invalid CSV row.')
    seen.add(r.oasis_id)
    if (!Number.isInteger(r.xp) || r.xp < 0 || r.xp > 500) throw new GameError('Invalid CSV row.')
    if (r.week_start !== rows[0].week_start || r.week_end !== rows[0].week_end) throw new GameError('Import one week at a time.')
    if (!Array.isArray(r.keys_to_award) || r.keys_to_award.some(k => !(KEY_TYPES as readonly string[]).includes(k))) throw new GameError('Unknown key requested.')
  }
}

type Match = { user_id: string; real_name: string; grade: string; period: string; xp: number; user_active: boolean; class_active: boolean; include_in_weekly_xp: boolean; in_scope: boolean } & Record<'copper_key' | 'jade_key' | 'crystal_key', boolean>

/** Read-only preview. Every number shown is exactly what posting would add; nothing is written. */
export async function previewImport(q: Queryable, user: Staff, rows: ImportRow[]): Promise<ImportPreview> {
  assertRows(rows)
  const seasonId = await activeSeasonId(q)
  if (!seasonId) throw new GameError('Start an active season before importing weekly XP.')
  const [season] = await q.query<{ name: string }>('select name from seasons where id = $1', [seasonId])
  const cfg = await getConfig(q)
  const scope = await scopeOf(q, user)
  const ws = rows[0].week_start, we = rows[0].week_end
  const out: PreviewRow[] = []
  let regular = 0, bonusTotal = 0, keysTotal = 0, ready = 0, skipped = 0, conflicts = 0
  for (const r of [...rows].sort((a, b) => a.oasis_id.localeCompare(b.oasis_id))) {
    const [m] = await q.query<Match>(`select s.user_id, s.real_name, c.grade, c.period, s.xp, u.active as user_active, c.active as class_active, s.include_in_weekly_xp,
        s.copper_key, s.jade_key, s.crystal_key, ($2::uuid[] is null or s.classroom_id = any($2::uuid[])) as in_scope
      from students s join app_users u on u.id = s.user_id join classrooms c on c.id = s.classroom_id where s.student_code = $1`, [r.oasis_id, scope])
    let status: PreviewRow['status'] = 'no_change', message = 'No regular XP or new keys to add.'
    let xpToAdd = 0, bonus = 0
    const newKeys: KeyType[] = [], owned: KeyType[] = []
    if (!m || !m.in_scope) {
      status = 'review'; message = 'No student in your classes matches this ID. Correct the CSV before posting.'
    } else if (!m.user_active || !m.class_active) {
      status = 'inactive'; message = 'Skipped: account or class is archived.'
    } else if (!m.include_in_weekly_xp) {
      status = 'excluded'; message = 'Skipped: excluded from weekly XP imports. Account and history are preserved.'
    } else {
      if (r.xp > 0) {
        let [prev] = await q.query<{ n: number; amount: number; exact: boolean }>(`select count(*)::int as n, coalesce(sum(regular_xp), 0)::int as amount,
            coalesce(bool_and(week_start = $3::date and week_end = $4::date), false) as exact
          from weekly_xp_import_awards where student_id = $1 and season_id = $2 and week_start <= $4::date and week_end >= $3::date`, [m.user_id, seasonId, ws, we])
        if (prev.n === 0) {
          // Like OASIS: also recognize dated weekly awards entered by hand before the importer existed.
          ;[prev] = await q.query<{ n: number; amount: number; exact: boolean }>(`select count(*)::int as n, coalesce(sum(e.delta), 0)::int as amount,
              coalesce(bool_and(m.parts[1] = $2 and m.parts[2] = $3), false) as exact
            from xp_events e cross join lateral (select regexp_match(e.reason, '^Weekly XP ([0-9]{4}-[0-9]{2}-[0-9]{2}) to ([0-9]{4}-[0-9]{2}-[0-9]{2})([ |]|$)', 'i') as parts) m
            where e.student_id = $1 and e.delta > 0 and e.undone_at is null and m.parts is not null and m.parts[1] <= $3 and m.parts[2] >= $2`, [m.user_id, ws, we])
        }
        if (prev.n === 0) xpToAdd = r.xp
        else if (prev.exact && prev.amount === r.xp) { status = 'already_posted'; message = 'Regular XP already posted for these dates; it will not be added again.' }
        else { status = 'review'; message = 'Different XP or overlapping dates are already recorded. Review the previous award; use a deliberate adjustment for corrections.' }
      }
      if (status !== 'review') {
        for (const k of r.keys_to_award) {
          if (m[`${k}_key`]) { owned.push(k); continue }
          newKeys.push(k)
          const [had] = await q.query(`select 1 from audit_log where action = 'keycard.bonus' and entity_id = $1 and metadata->>'key' = $2 and metadata->>'season' = $3`, [m.user_id, k, seasonId])
          if (!had) bonus += cfg.keycards[k].xp
        }
        if (xpToAdd > 0 || newKeys.length) { status = 'ready'; message = 'Ready. Existing keys and previously posted regular XP will be skipped.' }
      }
    }
    if (status === 'review') { conflicts++; xpToAdd = 0; bonus = 0; newKeys.length = 0 } else if (status === 'ready') ready++; else skipped++
    out.push({
      oasis_id: r.oasis_id, name: m?.in_scope ? m.real_name : '', grade: m?.in_scope ? m.grade : '', period: m?.in_scope ? m.period : '',
      requested_xp: r.xp, xp_to_add: xpToAdd, key_bonus: bonus, new_keys: newKeys, owned_keys: owned,
      before_xp: m?.in_scope ? m.xp : null, after_xp: m?.in_scope ? m.xp + xpToAdd + bonus : null, status, message,
    })
    regular += xpToAdd; bonusTotal += bonus; keysTotal += newKeys.length
  }
  return { season: season.name, week_start: ws, week_end: we, rows: out, regular_xp: regular, key_bonus: bonusTotal, new_keys: keysTotal, total_xp: regular + bonusTotal, ready, skipped, conflicts }
}

// ------------------------------------------------------------------ signed previews (10 minutes)
async function secret(q: Queryable) {
  const [r] = await q.query<{ value: string }>(`select value from app_secrets where name = 'weekly_xp_preview'`)
  if (!r) throw new GameError('Weekly imports are not configured on this database.', 503)
  return r.value
}
export async function signPreview(q: Queryable, teacherId: string, rows: ImportRow[], preview: ImportPreview, expires: number) {
  return createHmac('sha256', await secret(q)).update('dungeon404-weekly-xp-v1\n').update(canonical({ teacherId, rows, preview, expires })).digest('hex')
}
export async function verifyPreview(q: Queryable, teacherId: string, rows: ImportRow[], preview: ImportPreview, expires: number, token: string, now = Date.now()) {
  if (!Number.isSafeInteger(expires) || typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) throw new GameError('Review and confirm the preview before posting.')
  if (expires < now || expires > now + PREVIEW_MINUTES * 60_000) throw new GameError('The preview expired. Review the CSV again.', 409)
  const expected = await signPreview(q, teacherId, rows, preview, expires)
  if (!timingSafeEqual(Buffer.from(token), Buffer.from(expected))) throw new GameError('The preview does not match this CSV. Review it again.', 409)
}

// ------------------------------------------------------------------ posting
/**
 * Atomic, idempotent posting (OASIS weekly_xp_import_apply). Call inside one transaction.
 * A replay with the same request id returns the original receipt; anything that changed since the preview blocks posting.
 */
export async function applyImport(q: Queryable, user: Staff, rows: ImportRow[], expected: ImportPreview, requestId: string): Promise<ImportReceipt> {
  assertRows(rows)
  await q.query(`select pg_advisory_xact_lock(hashtextextended('weekly-xp-request:' || $1::text, 0))`, [requestId])
  const [previous] = await q.query<Row>('select teacher_id, intent, receipt from weekly_xp_import_batches where request_id = $1', [requestId])
  if (previous) {
    if (previous.teacher_id !== user.id || canonical(previous.intent) !== canonical(rows)) throw new GameError('This request ID was used for another import.')
    return { ...(previous.receipt as ImportReceipt), replayed: true }
  }
  const seasonId = await activeSeasonId(q)
  if (!seasonId) throw new GameError('Start an active season before importing weekly XP.')
  await q.query(`select pg_advisory_xact_lock(hashtextextended('weekly-xp-season:' || $1::text, 0))`, [seasonId])
  // Lock the students in a stable order; XP and keycard actions lock these same rows.
  await q.query('select user_id from students where student_code = any($1::text[]) order by user_id for update', [rows.map(r => r.oasis_id)])
  const fresh = await previewImport(q, user, rows)
  if (canonical(fresh) !== canonical(expected)) throw new GameError('Preview changed. Review the CSV again before posting.', 409)
  if (fresh.conflicts > 0) throw new GameError('Resolve every review row before posting.', 409)
  if (fresh.ready === 0) throw new GameError('Nothing new to post.', 409)
  await q.query('insert into weekly_xp_import_batches(request_id, teacher_id, season_id, intent) values ($1,$2,$3,$4::jsonb)', [requestId, user.id, seasonId, JSON.stringify(rows)])
  const rewardCounts=async()=> {
    const [r]=await q.query<{achievements:number;boxes:number}>(`select
      (select count(*)::int from achievements_earned a join students s on s.user_id=a.student_id where s.student_code=any($1::text[])) achievements,
      (select count(*)::int from loot_boxes b join students s on s.user_id=b.student_id where s.student_code=any($1::text[])) boxes`,[fresh.rows.filter(r=>r.status==='ready').map(r=>r.oasis_id)])
    return r
  }
  const beforeRewards=await rewardCounts()
  const reason = `${REASON_PREFIX} ${fresh.week_start} to ${fresh.week_end} | CSV import`
  const posted: PreviewRow[] = []
  for (const row of fresh.rows) {
    if (row.status !== 'ready') { posted.push(row); continue }
    const [s] = await q.query<{ user_id: string }>('select user_id from students where student_code = $1', [row.oasis_id])
    if (row.xp_to_add > 0) {
      await awardXp(q, { studentId: s.user_id, delta: row.xp_to_add, reason, category: 'weekly_import', actorId: user.id })
      await q.query('insert into weekly_xp_import_awards(season_id, student_id, week_start, week_end, regular_xp, request_id) values ($1,$2,$3,$4,$5,$6)',
        [seasonId, s.user_id, fresh.week_start, fresh.week_end, row.xp_to_add, requestId])
    }
    for (const k of row.new_keys) await setKeycard(q, s.user_id, k, true, user.id)
    const [after] = await q.query<{ xp: number }>('select xp from students where user_id = $1', [s.user_id])
    if (after.xp !== row.after_xp) throw new GameError('Balance verification failed. No awards were saved.', 500)
    posted.push({ ...row, status: 'posted', message: 'Posted; resulting XP balance verified.', after_xp: after.xp })
  }
  const [{ now }] = await q.query<{ now: string }>('select clock_timestamp()::text as now')
  const afterRewards=await rewardCounts()
  const receipt: ImportReceipt = { ...fresh, rewards:{achievements:afterRewards.achievements-beforeRewards.achievements,boxes:afterRewards.boxes-beforeRewards.boxes}, rows: posted, request_id: requestId, posted_at: new Date(now).toISOString() }
  await q.query('update weekly_xp_import_batches set receipt = $2::jsonb where request_id = $1', [requestId, JSON.stringify(receipt)])
  await audit(q, user.id, 'xp.weekly_import', 'weekly_xp_import', requestId, {
    season: seasonId, week_start: fresh.week_start, week_end: fresh.week_end, regular_xp: fresh.regular_xp, key_bonus: fresh.key_bonus, new_keys: fresh.new_keys, students: fresh.ready,
  })
  return receipt
}

// ------------------------------------------------------------------ history and roster
export const HISTORY_PAGE = 20
/** Import history. Teachers see their own imports; admins see every import. Receipts are stored with each batch. */
export async function importHistory(q: Queryable, user: Staff, page = 1) {
  const p = Number.isInteger(page) && page > 0 ? page : 1
  const own = user.role === 'admin' ? null : user.id
  const rows = await q.query<{ request_id: string; receipt: ImportReceipt; created_at: string; teacher: string }>(`select b.request_id, b.receipt, b.created_at, u.display_name as teacher
    from weekly_xp_import_batches b join app_users u on u.id = b.teacher_id where ($1::uuid is null or b.teacher_id = $1) order by b.created_at desc limit ${HISTORY_PAGE} offset ${(p - 1) * HISTORY_PAGE}`, [own])
  const [c] = await q.query<{ n: number }>('select count(*)::int as n from weekly_xp_import_batches where ($1::uuid is null or teacher_id = $1)', [own])
  return { rows, total: c.n, page: p, pages: Math.max(1, Math.ceil(c.n / HISTORY_PAGE)) }
}

export async function receiptFor(q: Queryable, user: Staff, requestId: string) {
  const [r] = await q.query<{ receipt: ImportReceipt }>('select receipt from weekly_xp_import_batches where request_id = $1 and ($2::uuid is null or teacher_id = $2)', [requestId, user.role === 'admin' ? null : user.id])
  return r?.receipt ?? null
}

/** Students this staff member manages, with their stable import ID and inclusion flag. */
export async function importRoster(q: Queryable, user: Staff) {
  const scope = await scopeOf(q, user)
  return q.query<Row>(`select s.user_id, s.student_code, s.real_name, s.crawler_name, s.include_in_weekly_xp, s.xp, u.active, c.name as class_name, c.id as classroom_id
    from students s join app_users u on u.id = s.user_id join classrooms c on c.id = s.classroom_id
    where c.active and ($1::uuid[] is null or c.id = any($1::uuid[])) order by c.campaign_grade desc, c.period, s.real_name`, [scope])
}

async function assertScoped(q: Queryable, user: Staff, studentIds: string[]) {
  const scope = await scopeOf(q, user)
  const ok = await q.query('select user_id from students where user_id = any($1::uuid[]) and ($2::uuid[] is null or classroom_id = any($2::uuid[]))', [studentIds, scope])
  if (ok.length !== new Set(studentIds).size) throw new GameError('You do not have access to one or more of those students', 403)
}

export async function setIncluded(q: Queryable, user: Staff, studentIds: string[], include: boolean) {
  if (!studentIds.length || studentIds.length > 200) throw new GameError('Choose 1–200 students.')
  await assertScoped(q, user, studentIds)
  await q.query('update students set include_in_weekly_xp = $2, updated_at = now() where user_id = any($1::uuid[])', [studentIds, include])
  await audit(q, user.id, 'xp.weekly_import.include', 'students', studentIds.length === 1 ? studentIds[0] : 'bulk', { include, count: studentIds.length, students: studentIds })
}

/** Change a student's stable import ID (for example, to match an existing roster export). IDs stay unique. */
export async function setStudentCode(q: Queryable, user: Staff, studentId: string, raw: string) {
  const code = String(raw ?? '').trim().toUpperCase()
  if (!ID_PATTERN.test(code)) throw new GameError('Use the format NEMS- followed by 3–10 digits, such as NEMS-001.')
  await assertScoped(q, user, [studentId])
  const [taken] = await q.query('select 1 from students where student_code = $1 and user_id <> $2', [code, studentId])
  if (taken) throw new GameError('Another student already has that ID.')
  const [old] = await q.query<{ student_code: string }>('select student_code from students where user_id = $1 for update', [studentId])
  await q.query('update students set student_code = $2, updated_at = now() where user_id = $1', [studentId, code])
  await audit(q, user.id, 'student.code', 'student', studentId, { from: old.student_code, to: code })
  return code
}
