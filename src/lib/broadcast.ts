// The Broadcast Room: weekly music video, student ratings and private reviews.
// Port of the OASIS Friday Throwback / Music Time Capsule (see db/migrations/003_broadcast_room.sql for the rules).
// Music ratings never award XP.
import type { Queryable, Row } from './db.ts'
import { GameError, audit, activeSeasonId } from './game/engine.ts'

export const STUDENT_TITLE = 'The Broadcast Room'
export const MAX_COMMENT = 200
/** Students see a class average only from this many votes: with fewer, one student's rating could be worked out. */
export const MIN_VOTES_SHOWN = 5
const shownAverage = (votes: number, avg: number | null) => avg === null || votes < MIN_VOTES_SHOWN ? null : Math.round(avg * 10) / 10
export const SONG_STATUSES = ['draft', 'published', 'open', 'closed'] as const
export type SongStatus = typeof SONG_STATUSES[number]
export const REVIEW_STATUSES = ['new', 'reviewed', 'hidden'] as const
export const MAX_PENDING_SUGGESTIONS = 3

/** True once migration 003 is applied (hosted databases apply migrations manually). */
export async function broadcastReady(q: Queryable) {
  const [r] = await q.query<{ ok: boolean }>(`select to_regclass('public.broadcast_songs') is not null as ok`)
  return r.ok
}

export type SongInput = { songTitle: string; artist: string; releaseYear?: string | number | null; videoUrl?: string | null; weekNumber?: string | number | null }

/** OASIS openFridayThrowback validation: title/artist 1–140, year 1900–2100, http(s) link ≤ 500. */
export function validateSong(raw: SongInput) {
  const songTitle = String(raw.songTitle ?? '').trim(), artist = String(raw.artist ?? '').trim()
  if (songTitle.length < 1 || songTitle.length > 140) throw new GameError('Song title must be 1–140 characters.')
  if (artist.length < 1 || artist.length > 140) throw new GameError('Artist must be 1–140 characters.')
  let releaseYear: number | null = null
  if (raw.releaseYear !== undefined && raw.releaseYear !== null && String(raw.releaseYear).trim() !== '') {
    releaseYear = Number(raw.releaseYear)
    if (!Number.isInteger(releaseYear) || releaseYear < 1900 || releaseYear > 2100) throw new GameError('Release year must be 1900–2100.')
  }
  let videoUrl: string | null = null
  const v = String(raw.videoUrl ?? '').trim()
  if (v) {
    let parsed: URL
    try { parsed = new URL(v) } catch { throw new GameError('Enter a full video link starting with https://') }
    if (!['http:', 'https:'].includes(parsed.protocol) || v.length > 500) throw new GameError('Enter a full video link starting with https://')
    videoUrl = parsed.toString()
  }
  let weekNumber: number | null = null
  if (raw.weekNumber !== undefined && raw.weekNumber !== null && String(raw.weekNumber).trim() !== '') {
    weekNumber = Number(raw.weekNumber)
    if (!Number.isInteger(weekNumber) || weekNumber < 1 || weekNumber > 60) throw new GameError('Week must be 1–60.')
  }
  return { songTitle, artist, releaseYear, videoUrl, weekNumber }
}

export function validateRating(ratingRaw: unknown, commentRaw: unknown) {
  const rating = Number(ratingRaw)
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new GameError('Choose 1 to 5 stars.')
  const comment = String(commentRaw ?? '').trim()
  if (comment.length > MAX_COMMENT) throw new GameError(`Comments are limited to ${MAX_COMMENT} characters.`)
  return { rating, comment }
}

async function requireSeason(q: Queryable) {
  const s = await activeSeasonId(q)
  if (!s) throw new GameError('Start an active season before using the Broadcast Room.')
  return s
}

/** Week number default: weeks since the active season started (1-based), capped to 1–60. */
async function defaultWeek(q: Queryable, seasonId: string) {
  const [r] = await q.query<{ w: number | null }>(`select least(60, greatest(1, floor((current_date - starts_on) / 7)::int + 1)) as w from seasons where id = $1`, [seasonId])
  return r?.w ?? 1
}

async function lockSeason(q: Queryable, seasonId: string) {
  await q.query(`select pg_advisory_xact_lock(hashtextextended('broadcast:' || $1::text, 0))`, [seasonId])
}

/** Create a song. With status 'open' this is OASIS "open voting": the previous open song closes first. */
export async function createSong(q: Queryable, actorId: string, raw: SongInput, status: 'draft' | 'published' | 'open', suggestionId: string | null = null) {
  const v = validateSong(raw)
  const season = await requireSeason(q)
  await lockSeason(q, season)
  if (status === 'open') await closeOpen(q, season)
  const week = v.weekNumber ?? await defaultWeek(q, season)
  const [row] = await q.query<{ id: string }>(`insert into broadcast_songs(season_id, week_number, song_title, artist, release_year, video_url, status, created_by, suggestion_id,
      published_at, opened_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9, case when $7 <> 'draft' then clock_timestamp() end, case when $7 = 'open' then clock_timestamp() end) returning id`,
  [season, week, v.songTitle, v.artist, v.releaseYear, v.videoUrl, status, actorId, suggestionId])
  await audit(q, actorId, 'broadcast.create', 'broadcast_song', row.id, { status, song_title: v.songTitle, artist: v.artist, week })
  return row.id
}

export async function updateSong(q: Queryable, actorId: string, id: string, raw: SongInput) {
  const v = validateSong(raw)
  const [row] = await q.query<{ id: string }>(`update broadcast_songs set song_title = $2, artist = $3, release_year = $4, video_url = $5, week_number = coalesce($6, week_number), updated_at = clock_timestamp()
    where id = $1 returning id`, [id, v.songTitle, v.artist, v.releaseYear, v.videoUrl, v.weekNumber])
  if (!row) throw new GameError('Song not found', 404)
  await audit(q, actorId, 'broadcast.edit', 'broadcast_song', id)
}

async function closeOpen(q: Queryable, seasonId: string) {
  await q.query(`update broadcast_songs set status = 'closed', closed_at = clock_timestamp(), updated_at = clock_timestamp() where season_id = $1 and status = 'open'`, [seasonId])
}

export const SONG_ACTIONS = ['publish', 'unpublish', 'open', 'close', 'reopen'] as const
export type SongAction = typeof SONG_ACTIONS[number]

/**
 * Teacher publishing and voting controls.
 *   publish: draft -> published (students see it, voting not open)   unpublish: published -> draft
 *   open: draft/published -> open (closes any other open song)       close: open -> closed
 *   reopen: closed -> open (only for the current season; existing ratings are kept, and can be changed again)
 */
export async function songAction(q: Queryable, actorId: string, id: string, action: SongAction) {
  if (!SONG_ACTIONS.includes(action)) throw new GameError('Unknown action')
  const [song] = await q.query<Row>('select id, season_id, status from broadcast_songs where id = $1', [id])
  if (!song) throw new GameError('Song not found', 404)
  await lockSeason(q, song.season_id)
  const [cur] = await q.query<Row>('select status from broadcast_songs where id = $1 for update', [id])
  const season = await activeSeasonId(q)
  const from = cur.status as SongStatus
  const allowed: Record<SongAction, SongStatus[]> = { publish: ['draft'], unpublish: ['published'], open: ['draft', 'published'], close: ['open'], reopen: ['closed'] }
  if (!allowed[action].includes(from)) throw new GameError(`Cannot ${action} a ${from} song.`)
  if ((action === 'open' || action === 'reopen') && song.season_id !== season) throw new GameError('Only songs from the active season can be opened.')
  if (action === 'open' || action === 'reopen') await closeOpen(q, song.season_id)
  const set = {
    publish: `status = 'published', published_at = clock_timestamp()`,
    unpublish: `status = 'draft', published_at = null`,
    open: `status = 'open', opened_at = clock_timestamp(), published_at = coalesce(published_at, clock_timestamp()), closed_at = null`,
    close: `status = 'closed', closed_at = clock_timestamp()`,
    reopen: `status = 'open', opened_at = clock_timestamp(), closed_at = null`,
  }[action]
  await q.query(`update broadcast_songs set ${set}, updated_at = clock_timestamp() where id = $1`, [id])
  await audit(q, actorId, `broadcast.${action}`, 'broadcast_song', id)
}

/** A draft that never went live and has no ratings can be deleted; everything else stays in the archive. */
export async function deleteDraft(q: Queryable, actorId: string, id: string) {
  const [row] = await q.query<{ id: string }>(`delete from broadcast_songs s where id = $1 and status = 'draft' and opened_at is null
    and not exists (select 1 from broadcast_ratings r where r.song_id = s.id) returning id`, [id])
  if (!row) throw new GameError('Only unused drafts can be deleted. Close a song to keep it in the archive.')
  await audit(q, actorId, 'broadcast.delete_draft', 'broadcast_song', id)
}

/** Season rollover: OASIS closes the open song when the quarter is archived. */
export async function closeSeasonSongs(q: Queryable, seasonId: string) {
  if (!(await broadcastReady(q))) return
  await closeOpen(q, seasonId)
}

// ------------------------------------------------------------------ students

type StudentRow = { classroom_id: string; grade: string }
async function activeStudent(q: Queryable, studentId: string): Promise<StudentRow> {
  const [s] = await q.query<StudentRow>(`select s.classroom_id, c.grade from students s join app_users u on u.id = s.user_id and u.active
    join classrooms c on c.id = s.classroom_id and c.active where s.user_id = $1`, [studentId])
  if (!s) throw new GameError('Only active crawlers can vote.', 403)
  return s
}

/** The current song for students: open first, else the newest published one. Never includes comments. */
export async function currentForStudent(q: Queryable, studentId: string) {
  const season = await activeSeasonId(q)
  if (!season) return null
  await activeStudent(q, studentId)
  const [song] = await q.query<Row>(`select id, song_title, artist, release_year, video_url, week_number, status from broadcast_songs
    where season_id = $1 and status in ('open','published') order by (status = 'open') desc, coalesce(opened_at, published_at) desc limit 1`, [season])
  if (!song) return null
  const [mine] = await q.query<{ rating: number; comment: string }>('select rating, comment from broadcast_ratings where song_id = $1 and student_id = $2', [song.id, studentId])
  const [agg] = await q.query<{ n: number; avg: number | null }>('select count(*)::int as n, avg(rating)::float as avg from broadcast_ratings where song_id = $1', [song.id])
  return {
    song: { id: song.id as string, title: song.song_title as string, artist: song.artist as string, year: song.release_year as number | null, videoUrl: song.video_url as string | null, week: song.week_number as number, open: song.status === 'open' },
    mine: mine ? { rating: mine.rating, comment: mine.comment } : null,
    // OASIS shows the running class verdict (average + vote count) to students.
    votes: agg.n, average: shownAverage(agg.n, agg.avg),
  }
}

/** Songs whose voting has closed this season: the student's own rating, and the class average when enough students voted. */
export async function songHistory(q: Queryable, studentId: string, limit = 8) {
  const season = await activeSeasonId(q)
  if (!season) return []
  await activeStudent(q, studentId)
  const rows = await q.query<{ id: string; song_title: string; artist: string; week_number: number; mine: number | null; votes: number; avg: number | null }>(`select s.id, s.song_title, s.artist, s.week_number,
      (select rating from broadcast_ratings r where r.song_id = s.id and r.student_id = $2)::int as mine, x.votes, x.avg
    from broadcast_songs s cross join lateral (select count(*)::int as votes, avg(rating)::float as avg from broadcast_ratings r where r.song_id = s.id) x
    where s.season_id = $1 and s.status = 'closed' order by s.closed_at desc nulls last, s.created_at desc limit $3`, [season, studentId, limit])
  return rows.map(r => ({ id: r.id, title: r.song_title, artist: r.artist, week: r.week_number, mine: r.mine, votes: r.votes, average: shownAverage(r.votes, r.avg) }))
}

/**
 * One rating per student per song (primary key), which the student can change until the teacher closes voting. No XP.
 * The song row is share-locked, so a rating either lands before voting closes or is refused; it can never slip in after.
 * Changing the note puts it back in the teacher's unread list, unless the teacher hid that student's note.
 */
export async function submitRating(q: Queryable, studentId: string, songId: string, ratingRaw: unknown, commentRaw: unknown) {
  const { rating, comment } = validateRating(ratingRaw, commentRaw)
  const st = await activeStudent(q, studentId)
  const season = await activeSeasonId(q)
  const [song] = await q.query<{ status: string; season_id: string }>('select status, season_id from broadcast_songs where id = $1 for share', [songId])
  if (!song || song.status !== 'open' || song.season_id !== season) throw new GameError('Voting is closed for this song.')
  const [row] = await q.query<{ changed: boolean }>(`insert into broadcast_ratings(song_id, student_id, rating, comment, classroom_id, grade) values ($1,$2,$3,$4,$5,$6)
    on conflict (song_id, student_id) do update set rating = excluded.rating, comment = excluded.comment, submitted_at = clock_timestamp(),
      review_status = case when broadcast_ratings.review_status = 'reviewed' and broadcast_ratings.comment <> excluded.comment then 'new' else broadcast_ratings.review_status end
    returning (xmax <> 0) as changed`, [songId, studentId, rating, comment, st.classroom_id, st.grade])
  return { rating, changed: row.changed }
}

export async function suggestionsEnabled(q: Queryable) {
  const [r] = await q.query<{ on: boolean }>(`select coalesce((config->>'broadcastSuggestions')::boolean, false) as on from settings where id = 1`)
  return r?.on === true
}

export async function suggestSong(q: Queryable, studentId: string, raw: { songTitle: string; artist: string; note?: string }) {
  if (!(await suggestionsEnabled(q))) throw new GameError('Song suggestions are turned off.')
  await activeStudent(q, studentId)
  const v = validateSong({ songTitle: raw.songTitle, artist: raw.artist })
  const note = String(raw.note ?? '').trim()
  if (note.length > 200) throw new GameError('Notes are limited to 200 characters.')
  await q.query(`select pg_advisory_xact_lock(hashtextextended('broadcast-suggest:' || $1::text, 0))`, [studentId])
  const [p] = await q.query<{ n: number }>(`select count(*)::int as n from broadcast_suggestions where student_id = $1 and status = 'pending'`, [studentId])
  if (p.n >= MAX_PENDING_SUGGESTIONS) throw new GameError(`You have ${MAX_PENDING_SUGGESTIONS} suggestions waiting for review already.`)
  await q.query('insert into broadcast_suggestions(student_id, song_title, artist, note) values ($1,$2,$3,$4)', [studentId, v.songTitle, v.artist, note])
}

export async function mySuggestions(q: Queryable, studentId: string) {
  return q.query<Row>(`select song_title, artist, status, created_at from broadcast_suggestions where student_id = $1 order by created_at desc limit 5`, [studentId])
}

// ------------------------------------------------------------------ teacher views

export type Distribution = [number, number, number, number, number]
export type Stats = { votes: number; average: number | null; distribution: Distribution; comments: number }

function statsFrom(rows: { rating: number; comment: string }[]): Stats {
  const distribution: Distribution = [0, 0, 0, 0, 0]
  for (const r of rows) distribution[r.rating - 1]++
  const votes = rows.length
  return { votes, average: votes ? Math.round(rows.reduce((a, r) => a + r.rating, 0) / votes * 10) / 10 : null, distribution, comments: rows.filter(r => r.comment.trim()).length }
}

/** Statistics for one song: overall, by grade and by class. Ratings only; no names. */
export async function songStats(q: Queryable, songId: string) {
  const rows = await q.query<{ rating: number; comment: string; grade: string; classroom_id: string; class_name: string }>(
    `select r.rating, r.comment, r.grade, r.classroom_id, c.name as class_name from broadcast_ratings r join classrooms c on c.id = r.classroom_id where r.song_id = $1`, [songId])
  const group = <K extends string>(key: (r: typeof rows[number]) => K) => {
    const m = new Map<K, typeof rows>()
    for (const r of rows) { const k = key(r); m.set(k, [...(m.get(k) ?? []), r]) }
    return m
  }
  const [roster] = await q.query<{ n: number }>(`select count(*)::int as n from students s join app_users u on u.id = s.user_id and u.active`)
  return {
    overall: statsFrom(rows),
    eligible: roster.n,
    byGrade: [...group(r => r.grade)].sort(([a], [b]) => a.localeCompare(b)).map(([grade, rs]) => ({ grade, ...statsFrom(rs) })),
    byClass: [...group(r => r.classroom_id)].map(([id, rs]) => ({ id, name: rs[0].class_name, grade: rs[0].grade, ...statsFrom(rs) })).sort((a, b) => a.name.localeCompare(b.name)),
  }
}

export type ArchiveFilter = { search?: string; seasonId?: string; status?: string; grade?: string; sort?: string; page?: number }
export const ARCHIVE_PAGE = 25

/** Historical song archive with search, filters and per-song summary (average, votes, comments). */
export async function archive(q: Queryable, f: ArchiveFilter = {}) {
  const search = (f.search ?? '').trim().slice(0, 80)
  const grade = ['6th', '7th', '8th'].includes(f.grade ?? '') ? f.grade! : null
  const status = (SONG_STATUSES as readonly string[]).includes(f.status ?? '') ? f.status! : null
  const season = f.seasonId && /^[0-9a-f-]{36}$/i.test(f.seasonId) ? f.seasonId : null
  const order = { top: 'average desc nulls last, votes desc', votes: 'votes desc, s.created_at desc', title: 'lower(s.song_title)', oldest: 's.created_at asc' }[f.sort ?? ''] ?? 's.created_at desc'
  const page = Number.isInteger(f.page) && f.page! > 0 ? f.page! : 1
  const params = [search ? `%${search.replace(/[\\%_]/g, m => '\\' + m)}%` : null, season, status, grade, ARCHIVE_PAGE, (page - 1) * ARCHIVE_PAGE]
  const where = `($1::text is null or s.song_title ilike $1 or s.artist ilike $1) and ($2::uuid is null or s.season_id = $2::uuid) and ($3::text is null or s.status = $3)`
  const rows = await q.query<Row>(`select s.id, s.song_title, s.artist, s.release_year, s.video_url, s.week_number, s.status, s.created_at, s.opened_at, s.closed_at, se.name as season_name,
      x.votes, x.average, x.comments
    from broadcast_songs s join seasons se on se.id = s.season_id
    cross join lateral (select count(*)::int as votes, round(avg(rating)::numeric, 1)::float as average, count(*) filter (where btrim(comment) <> '')::int as comments
      from broadcast_ratings r where r.song_id = s.id and ($4::text is null or r.grade = $4)) x
    where ${where} order by ${order} limit $5 offset $6`, params)
  const [count] = await q.query<{ n: number }>(`select count(*)::int as n from broadcast_songs s where ${where}`, params.slice(0, 3))
  return { rows, total: count.n, page, pages: Math.max(1, Math.ceil(count.n / ARCHIVE_PAGE)) }
}

export const REVIEW_PAGE = 50
/** scope: the classrooms this staff member manages (null = admin, every class). Student names never leave that scope. */
export type ReviewFilter = { classroomId?: string; rating?: number; status?: string; withComments?: boolean; page?: number; scope?: string[] | null }

/** Private teacher review list (OASIS /teacher/music-reviews): names, class, newest first, 50 per page. */
export async function reviews(q: Queryable, songId: string, f: ReviewFilter = {}) {
  const status = (REVIEW_STATUSES as readonly string[]).includes(f.status ?? '') ? f.status! : null
  const rating = Number.isInteger(f.rating) && f.rating! >= 1 && f.rating! <= 5 ? f.rating! : null
  const cls = f.classroomId && /^[0-9a-f-]{36}$/i.test(f.classroomId) ? f.classroomId : null
  const page = Number.isInteger(f.page) && f.page! > 0 ? f.page! : 1
  const params = [songId, cls, rating, status, f.withComments === true, f.scope ?? null]
  // Hidden reviews are left out unless the teacher filters for them.
  const where = `r.song_id = $1 and ($2::uuid is null or r.classroom_id = $2::uuid) and ($3::int is null or r.rating = $3) and
    (case when $4::text is null then r.review_status <> 'hidden' else r.review_status = $4 end) and (not $5 or btrim(r.comment) <> '')
    and ($6::uuid[] is null or r.classroom_id = any($6::uuid[]))`
  const rows = await q.query<Row>(`select r.student_id, r.rating, r.comment, r.review_status, r.submitted_at, r.grade, c.name as class_name, s.real_name, s.crawler_name
    from broadcast_ratings r join classrooms c on c.id = r.classroom_id join students s on s.user_id = r.student_id
    where ${where} order by r.submitted_at desc, r.student_id limit ${REVIEW_PAGE} offset ${(page - 1) * REVIEW_PAGE}`, params)
  const [count] = await q.query<{ n: number }>(`select count(*)::int as n from broadcast_ratings r where ${where}`, params)
  return { rows, total: count.n, page, pages: Math.max(1, Math.ceil(count.n / REVIEW_PAGE)) }
}

export async function setReviewStatus(q: Queryable, actorId: string, songId: string, studentIds: string[], status: string, scope: string[] | null = null) {
  if (!(REVIEW_STATUSES as readonly string[]).includes(status)) throw new GameError('Unknown review status')
  if (!studentIds.length || studentIds.length > 200) throw new GameError('Choose 1–200 reviews.')
  const rows = await q.query(`update broadcast_ratings set review_status = $3 where song_id = $1 and student_id = any($2::uuid[])
    and ($4::uuid[] is null or classroom_id = any($4::uuid[])) returning student_id`, [songId, studentIds, status, scope])
  if (rows.length !== new Set(studentIds).size) throw new GameError('One or more of those reviews is not in your classes.', 403)
  await audit(q, actorId, 'broadcast.review_status', 'broadcast_song', songId, { status, count: rows.length })
  return rows.length
}

export async function suggestionQueue(q: Queryable, status = 'pending', scope: string[] | null = null) {
  const st = ['pending', 'approved', 'declined'].includes(status) ? status : 'pending'
  return q.query<Row>(`select g.id, g.song_title, g.artist, g.note, g.status, g.created_at, s.real_name, s.crawler_name, c.name as class_name
    from broadcast_suggestions g join students s on s.user_id = g.student_id join classrooms c on c.id = s.classroom_id
    where g.status = $1 and ($2::uuid[] is null or c.id = any($2::uuid[])) order by g.created_at ${st === 'pending' ? 'asc' : 'desc'} limit 100`, [st, scope])
}

/** Approve: becomes a teacher-owned draft (the teacher still decides when to publish). Decline: kept privately. */
export async function reviewSuggestion(q: Queryable, actorId: string, id: string, decision: 'approve' | 'decline', scope: string[] | null = null) {
  const [g] = await q.query<Row>(`update broadcast_suggestions g set status = $2, reviewed_by = $3, reviewed_at = clock_timestamp()
    where g.id = $1 and g.status = 'pending' and ($4::uuid[] is null or exists (select 1 from students s where s.user_id = g.student_id and s.classroom_id = any($4::uuid[])))
    returning song_title, artist`, [id, decision === 'approve' ? 'approved' : 'declined', actorId, scope])
  if (!g) throw new GameError('Suggestion already reviewed or not found.')
  await audit(q, actorId, `broadcast.suggestion.${decision}`, 'broadcast_suggestion', id)
  if (decision === 'approve') return createSong(q, actorId, { songTitle: g.song_title, artist: g.artist }, 'draft', id)
  return null
}

export async function setSuggestions(q: Queryable, actorId: string, on: boolean) {
  await q.query(`update settings set config = config || jsonb_build_object('broadcastSuggestions', $1::boolean), updated_at = now() where id = 1`, [on])
  await audit(q, actorId, 'broadcast.suggestions', 'settings', '1', { enabled: on })
}

export async function teacherSongs(q: Queryable) {
  const season = await activeSeasonId(q)
  return q.query<Row>(`select s.id, s.song_title, s.artist, s.release_year, s.video_url, s.week_number, s.status, s.opened_at, s.closed_at, s.created_at,
      (select count(*)::int from broadcast_ratings r where r.song_id = s.id) as votes
    from broadcast_songs s where s.season_id = $1 and s.status in ('draft','published','open') order by (s.status = 'open') desc, s.created_at desc`, [season])
}
