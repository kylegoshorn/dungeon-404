// Database CLI for the Dungeon 404 database.
//   DATABASE_URL=postgres://... npm run db:setup   (new Supabase project: migrate + seed demo data)
//   npm run db:content                             (add new library entries to an existing database; never overwrites)
//   npm run db:migrate | db:seed                   (no DATABASE_URL = local embedded database in ./.data)
import { openDb, migrate } from '../src/lib/db.ts'
import { ensureSeeded, seedContent } from '../src/lib/seed.ts'

const cmd = process.argv[2] ?? 'setup'
const url = process.env.DATABASE_URL || undefined
if (url && /atizmtqwmhjtdhqqduya/.test(url)) {
  console.error('Refusing to run: this DATABASE_URL points at the OASIS production project. Dungeon 404 must use its own Supabase project.')
  process.exit(1)
}
const db = await openDb({ url })
try {
  if (cmd === 'migrate' || cmd === 'setup') console.log('Applied migrations:', (await migrate(db)).join(', ') || '(none pending)')
  if (cmd === 'seed' || cmd === 'setup') console.log((await ensureSeeded(db)) ? 'Seeded content library and demo environment.' : 'Already seeded; nothing to do.')
  if (cmd === 'content') { await db.tx(async q => { await seedContent(q) }); console.log('Library content synced (missing entries added).') }
} finally {
  await db.close()
}
