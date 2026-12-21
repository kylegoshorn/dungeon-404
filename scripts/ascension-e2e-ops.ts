// Server-side steps for scripts/ascension-e2e.cjs, through the real engine functions (never raw XP writes).
// LOCAL databases only. Fictional data only.
//   node --experimental-strip-types scripts/ascension-e2e-ops.ts award <studentId> <delta>
//   node --experimental-strip-types scripts/ascension-e2e-ops.ts undo-last <studentId>
//   node --experimental-strip-types scripts/ascension-e2e-ops.ts season
import { openDb } from '../src/lib/db.ts'
import { awardXp, undoXp } from '../src/lib/game/engine.ts'
import { startSeason } from '../src/lib/season/rollover.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const url = process.env.E2E_DATABASE_URL ?? ''
if (!/^postgres:\/\/[^@]+@(localhost|127\.0\.0\.1):\d+\/d404[a-z0-9_]+$/.test(url)) { console.error('E2E_DATABASE_URL must be a local d404* database'); process.exit(1) }
const [cmd, id, delta] = process.argv.slice(2)
const db = await openDb({ url })
try {
  const [a] = await db.query<{ id: string }>("select id from app_users where role='admin' limit 1")
  if (cmd === 'award') console.log(JSON.stringify(await db.tx(q => awardXp(q, { studentId: id, delta: Number(delta), actorId: a.id, requestId: crypto.randomUUID(), reason: 'Fictional Teach Live award' }))))
  else if (cmd === 'undo-last') {
    const [ev] = await db.query<{ id: string }>('select id::text as id from xp_events where student_id=$1 and undone_at is null and reverses_id is null order by id desc limit 1', [id])
    await db.tx(q => undoXp(q, ev.id, a.id)); console.log('undone', ev.id)
  } else if (cmd === 'season') {
    await db.tx(q => startSeason(q, { id: a.id, role: 'admin' } as SessionUser, { name: `Fictional season ${Date.now()}`, theme: '', startsOn: '2027-01-04', endsOn: '2027-03-19', copyObjectives: false, carryXp: false }))
    console.log('season started')
  } else throw new Error(`unknown command ${cmd}`)
} finally { await db.close() }
