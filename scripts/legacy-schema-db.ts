// Builds a LOCAL database in the hosted schema state (only migrations up to a cutoff, default 004)
// with the fictional demo seed, to check that pages degrade gracefully before hosted migrations.
//   LEGACY_DATABASE_URL=postgres://postgres@127.0.0.1:5499/d404legacy node --experimental-strip-types scripts/legacy-schema-db.ts [004]
import { mkdtempSync, readdirSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { openDb, migrate } from '../src/lib/db.ts'
import { ensureSeeded } from '../src/lib/seed.ts'

const url = process.env.LEGACY_DATABASE_URL
if (!url || !/^postgres(ql)?:\/\/[^@]*@(127\.0\.0\.1|localhost)[:/]/.test(url)) {
  console.error('Set LEGACY_DATABASE_URL to a LOCAL Postgres database (127.0.0.1 or localhost). Hosted databases are refused.')
  process.exit(1)
}
const cutoff = process.argv[2] ?? '004'
const src = path.resolve('db/migrations'), dir = mkdtempSync(path.join(tmpdir(), 'd404-legacy-'))
for (const f of readdirSync(src).filter(f => f.endsWith('.sql') && f.slice(0, 3) <= cutoff)) copyFileSync(path.join(src, f), path.join(dir, f))
const db = await openDb({ url })
try {
  console.log('Applied:', (await migrate(db, dir)).join(', ') || '(none)')
  console.log((await ensureSeeded(db)) ? 'Seeded fictional demo data.' : 'Already seeded.')
} finally { await db.close() }
