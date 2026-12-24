import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Db, Queryable } from '../src/lib/db.ts'
import { freshDb } from './helpers.ts'
import {
  createSong, songAction, submitRating, currentForStudent, songHistory, songStats, archive, reviews, setReviewStatus, deleteDraft,
  suggestSong, reviewSuggestion, setSuggestions, suggestionQueue, validateSong, closeSeasonSongs, updateSong, broadcastReady,
} from '../src/lib/broadcast.ts'

let db: Db
let teacherId: string
const tx = <T,>(fn: (q: Queryable) => Promise<T>) => db.tx(fn)
const fails = async (p: Promise<unknown>, re: RegExp) => assert.rejects(p, (e: Error) => re.test(e.message))
const pupils = (n: number, offset = 0) => db.query<{ user_id: string; classroom_id: string; xp: number }>('select user_id, classroom_id, xp from students order by crawler_name limit $1 offset $2', [n, offset])

before(async () => {
  db = await freshDb()
  teacherId = (await db.query<{ id: string }>(`select id from app_users where username = 'demo.teacher'`))[0].id
})
after(async () => { await db.close() })

test('migration 003 and demo history are present', async () => {
  assert.equal(await tx(q => broadcastReady(q)), true)
  const [r] = await db.query<{ songs: number; ratings: number }>(`select (select count(*)::int from broadcast_songs) songs, (select count(*)::int from broadcast_ratings) ratings`)
  assert.equal(r.songs, 3); assert.ok(r.ratings > 100)
})

test('OASIS validation: title/artist 1–140, year 1900–2100, http(s) links only', () => {
  assert.deepEqual(validateSong({ songTitle: ' Mr. Brightside ', artist: 'The Killers', releaseYear: '2004', videoUrl: 'https://youtube.com/watch?v=x' }).songTitle, 'Mr. Brightside')
  for (const bad of [{ songTitle: '', artist: 'a' }, { songTitle: 'a', artist: 'x'.repeat(141) }, { songTitle: 'a', artist: 'b', releaseYear: 1899 },
    { songTitle: 'a', artist: 'b', videoUrl: 'javascript:alert(1)' }, { songTitle: 'a', artist: 'b', videoUrl: 'ftp://x.y' }, { songTitle: 'a', artist: 'b', weekNumber: 0 }]) {
    assert.throws(() => validateSong(bad as never))
  }
})

test('publishing and voting lifecycle: one open song per season, opening another closes the first', async () => {
  const a = await tx(q => createSong(q, teacherId, { songTitle: 'Song A', artist: 'Artist A' }, 'draft'))
  const [p] = await pupils(1)
  assert.equal(await tx(q => currentForStudent(q, p.user_id)), null, 'drafts are invisible to students')
  await tx(q => songAction(q, teacherId, a, 'publish'))
  const seen = await tx(q => currentForStudent(q, p.user_id))
  assert.equal(seen?.song.title, 'Song A'); assert.equal(seen?.song.open, false)
  await fails(tx(q => submitRating(q, p.user_id, a, 5, '')), /closed/)
  await tx(q => songAction(q, teacherId, a, 'open'))
  const b = await tx(q => createSong(q, teacherId, { songTitle: 'Song B', artist: 'Artist B' }, 'open'))
  const [st] = await db.query<{ a: string; b: string }>('select (select status from broadcast_songs where id = $1) a, (select status from broadcast_songs where id = $2) b', [a, b])
  assert.deepEqual(st, { a: 'closed', b: 'open' })
  await fails(tx(q => songAction(q, teacherId, b, 'publish')), /Cannot publish/)
  await tx(q => songAction(q, teacherId, a, 'reopen'))
  assert.equal((await db.query<{ n: number }>(`select count(*)::int n from broadcast_songs where status = 'open'`))[0].n, 1)
  assert.equal((await db.query<{ status: string }>('select status from broadcast_songs where id = $1', [b]))[0].status, 'closed', 'reopening A closed B')
  await tx(q => songAction(q, teacherId, a, 'close'))
})

test('ratings: one per student, changeable while voting is open, comment ≤ 200, no XP, active students only', async () => {
  const id = await tx(q => createSong(q, teacherId, { songTitle: 'Rated', artist: 'Band' }, 'open'))
  const [p1, p2] = await pupils(2, 5)
  const xpBefore = (await db.query<{ n: number }>('select count(*)::int n from xp_events'))[0].n
  await tx(q => submitRating(q, p1.user_id, id, 4, '  Great hook  '))
  await fails(tx(q => submitRating(q, p2.user_id, id, 6, '')), /1 to 5/)
  await fails(tx(q => submitRating(q, p2.user_id, id, 3, 'x'.repeat(201))), /200/)
  const [row] = await db.query<{ rating: number; comment: string }>('select rating, comment from broadcast_ratings where song_id = $1 and student_id = $2', [id, p1.user_id])
  assert.deepEqual(row, { rating: 4, comment: 'Great hook' })
  assert.equal((await db.query<{ n: number }>('select count(*)::int n from xp_events'))[0].n, xpBefore, 'music ratings never award XP')
  assert.equal((await db.query<{ xp: number }>('select xp from students where user_id = $1', [p1.user_id]))[0].xp, p1.xp)
  await db.query('update app_users set active = false where id = $1', [p2.user_id])
  await fails(tx(q => submitRating(q, p2.user_id, id, 3, '')), /active/)
  await db.query('update app_users set active = true where id = $1', [p2.user_id])
  // Student view: average and vote count, own verdict, never anyone's comment.
  const view = await tx(q => currentForStudent(q, p2.user_id))
  assert.equal(view?.votes, 1); assert.equal(view?.average, null, 'one vote would reveal who voted what'); assert.equal(view?.mine, null)
  assert.ok(!JSON.stringify(view).includes('Great hook'), 'comments are teacher-only')
  // Changing it (also from several devices at once) keeps one row, and a changed note returns to the teacher's unread list.
  await tx(q => setReviewStatus(q, teacherId, id, [p1.user_id], 'reviewed'))
  await Promise.all([2, 5, 3].map(n => tx(q => submitRating(q, p1.user_id, id, n, 'Great hook'))))
  const mine = await db.query<{ rating: number; review_status: string }>('select rating, review_status from broadcast_ratings where song_id = $1 and student_id = $2', [id, p1.user_id])
  assert.equal(mine.length, 1); assert.equal(mine[0].review_status, 'reviewed', 'only the stars changed')
  assert.deepEqual(await tx(q => submitRating(q, p1.user_id, id, 2, 'On second thought')), { rating: 2, changed: true })
  assert.deepEqual((await db.query('select rating, comment, review_status from broadcast_ratings where song_id = $1', [id])), [{ rating: 2, comment: 'On second thought', review_status: 'new' }])
  await tx(q => setReviewStatus(q, teacherId, id, [p1.user_id], 'hidden')); await tx(q => submitRating(q, p1.user_id, id, 2, 'again'))
  assert.equal((await db.query<{ s: string }>('select review_status s from broadcast_ratings where song_id = $1', [id]))[0].s, 'hidden', 'a student cannot bring back a note the teacher hid')
  const more = await pupils(4, 30); for (const p of more) await tx(q => submitRating(q, p.user_id, id, 4, ''))
  assert.equal((await tx(q => currentForStudent(q, p2.user_id)))?.average, 3.6, 'from five votes the class average is shown')
  await tx(q => songAction(q, teacherId, id, 'close'))
  await fails(tx(q => submitRating(q, p2.user_id, id, 3, '')), /closed/)
  await fails(tx(q => submitRating(q, p1.user_id, id, 5, '')), /closed/)
  const past = (await tx(q => songHistory(q, p1.user_id))).find(h => h.id === id)
  assert.deepEqual([past?.mine, past?.votes, past?.average], [2, 5, 3.6]); assert.ok(!JSON.stringify(past).includes('again'))
})

test('statistics: overall, by grade and by class, with a 1–5 distribution', async () => {
  const id = await tx(q => createSong(q, teacherId, { songTitle: 'Stats', artist: 'Band' }, 'open'))
  const ps = await pupils(6, 10)
  for (const [i, p] of ps.entries()) await tx(q => submitRating(q, p.user_id, id, (i % 5) + 1, i % 2 ? 'ok' : ''))
  const s = await tx(q => songStats(q, id))
  assert.equal(s.overall.votes, 6)
  assert.deepEqual(s.overall.distribution, [2, 1, 1, 1, 1])
  assert.equal(s.overall.average, Math.round((1 + 2 + 3 + 4 + 5 + 1) / 6 * 10) / 10)
  assert.equal(s.overall.comments, 3)
  assert.equal(s.byClass.reduce((a, c) => a + c.votes, 0), 6)
  assert.equal(s.byGrade.reduce((a, g) => a + g.votes, 0), 6)
  await tx(q => songAction(q, teacherId, id, 'close'))
})

test('archive: search, filters, sort and paging; reviews: private list, filters and hide/restore', async () => {
  const all = await tx(q => archive(q))
  assert.ok(all.total >= 6)
  assert.deepEqual((await tx(q => archive(q, { search: 'blue sky' }))).rows.map(r => r.song_title), ['Mr. Blue Sky'])
  assert.equal((await tx(q => archive(q, { search: '%' }))).total, 0, 'LIKE wildcards are escaped')
  const top = await tx(q => archive(q, { sort: 'top' }))
  assert.equal(top.rows[0].song_title, 'September')
  const g6 = await tx(q => archive(q, { grade: '6th', search: 'September' }))
  assert.ok(g6.rows[0].votes > 0 && g6.rows[0].votes < top.rows[0].votes)
  const sept = top.rows[0].id as string
  const list = await tx(q => reviews(q, sept))
  assert.equal(list.total, top.rows[0].votes)
  assert.ok(list.rows[0].real_name, 'teachers see names')
  const withText = await tx(q => reviews(q, sept, { withComments: true }))
  assert.ok(withText.rows.every(r => r.comment.trim()))
  const target = withText.rows[0].student_id as string
  await tx(q => setReviewStatus(q, teacherId, sept, [target], 'hidden'))
  assert.equal((await tx(q => reviews(q, sept))).total, list.total - 1, 'hidden reviews leave the default list')
  assert.equal((await tx(q => reviews(q, sept, { status: 'hidden' }))).total, 1)
  assert.equal((await tx(q => songStats(q, sept))).overall.votes, list.total, 'hidden reviews still count in statistics')
  await tx(q => setReviewStatus(q, teacherId, sept, [target], 'reviewed'))
  await fails(tx(q => setReviewStatus(q, teacherId, sept, [target], 'deleted')), /Unknown/)
})

test('edit, delete only unused drafts, and season rollover closes the open song', async () => {
  const d = await tx(q => createSong(q, teacherId, { songTitle: 'Draft', artist: 'Band' }, 'draft'))
  await tx(q => updateSong(q, teacherId, d, { songTitle: 'Draft 2', artist: 'Band', releaseYear: 1999 }))
  await tx(q => deleteDraft(q, teacherId, d))
  const o = await tx(q => createSong(q, teacherId, { songTitle: 'Open', artist: 'Band' }, 'open'))
  await fails(tx(q => deleteDraft(q, teacherId, o)), /unused drafts/)
  const [s] = await db.query<{ id: string }>(`select id from seasons where status = 'active'`)
  await tx(q => closeSeasonSongs(q, s.id))
  assert.equal((await db.query<{ status: string }>('select status from broadcast_songs where id = $1', [o]))[0].status, 'closed')
})

test('moderated suggestions: off by default, limited, private, approval creates a draft', async () => {
  const [p] = await pupils(1, 20)
  await fails(tx(q => suggestSong(q, p.user_id, { songTitle: 'Idea', artist: 'Band' })), /turned off/)
  await tx(q => setSuggestions(q, teacherId, true))
  for (let i = 0; i < 3; i++) await tx(q => suggestSong(q, p.user_id, { songTitle: `Idea ${i}`, artist: 'Band', note: 'please' }))
  await fails(tx(q => suggestSong(q, p.user_id, { songTitle: 'One more', artist: 'Band' })), /waiting/)
  const queue = await tx(q => suggestionQueue(q))
  assert.equal(queue.length, 3)
  const songId = await tx(q => reviewSuggestion(q, teacherId, queue[0].id as string, 'approve'))
  assert.equal((await db.query<{ status: string; suggestion_id: string }>('select status, suggestion_id from broadcast_songs where id = $1', [songId]))[0].status, 'draft')
  await tx(q => reviewSuggestion(q, teacherId, queue[1].id as string, 'decline'))
  await fails(tx(q => reviewSuggestion(q, teacherId, queue[1].id as string, 'approve')), /already reviewed/)
  await tx(q => setSuggestions(q, teacherId, false))
})

test('teacher scope: reviews and suggestions stay inside the classes a teacher manages', async () => {
  const [song] = await db.query<{ id: string }>(`select id from broadcast_songs where song_title = 'September'`)
  const classes = await db.query<{ id: string; name: string }>('select id, name from classrooms order by period')
  const own = [classes[0].id]
  const scoped = await tx(q => reviews(q, song.id, { scope: own }))
  const all = await tx(q => reviews(q, song.id, {}))
  assert.ok(scoped.total > 0 && scoped.total < all.total)
  assert.ok(scoped.rows.every(r => r.class_name === classes[0].name))
  const [outsider] = await db.query<{ student_id: string }>('select student_id from broadcast_ratings where song_id = $1 and classroom_id <> $2 limit 1', [song.id, own[0]])
  await fails(tx(q => setReviewStatus(q, teacherId, song.id, [outsider.student_id], 'hidden', own)), /not in your classes/)
  const [st] = await db.query<{ review_status: string }>('select review_status from broadcast_ratings where song_id = $1 and student_id = $2', [song.id, outsider.student_id])
  assert.notEqual(st.review_status, 'hidden', 'out-of-scope update rolled back')

  await tx(q => setSuggestions(q, teacherId, true))
  const [p] = await db.query<{ user_id: string }>(`select s.user_id from students s join app_users u on u.id = s.user_id and u.active where s.classroom_id <> $1 limit 1`, [own[0]])
  await tx(q => suggestSong(q, p.user_id, { songTitle: 'Scoped Song', artist: 'Someone' }))
  const mineQ = await tx(q => suggestionQueue(q, 'pending', own))
  assert.ok(!mineQ.some(g => g.song_title === 'Scoped Song'))
  const [g] = await db.query<{ id: string }>(`select id from broadcast_suggestions where song_title = 'Scoped Song'`)
  await fails(tx(q => reviewSuggestion(q, teacherId, g.id, 'decline', own)), /already reviewed or not found/)
  assert.equal(await tx(q => reviewSuggestion(q, teacherId, g.id, 'decline', null)), null)
})
