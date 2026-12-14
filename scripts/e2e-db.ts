// Prepares a LOCAL end-to-end database: all migrations + the fictional demo seed.
//   node --experimental-strip-types scripts/e2e-db.ts d404fri
import { openDb, migrate } from '../src/lib/db.ts'
import { seedAll } from '../src/lib/seed.ts'

const name = process.argv[2] ?? ''
if (!/^d404[a-z0-9_]+$/.test(name)) { console.error('Usage: e2e-db.ts <d404name> (a local database on 127.0.0.1:5499)'); process.exit(1) }
const db = await openDb({ url: `postgres://postgres@127.0.0.1:5499/${name}` })
try {
  console.log((await migrate(db)).length, 'migrations')
  await db.tx(q => seedAll(q))
  console.log((await db.query<{ n: number }>('select count(*)::int n from students'))[0].n, 'fictional students')
} finally { await db.close() }
