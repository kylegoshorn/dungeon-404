import { openDb, migrate, type Db } from '../src/lib/db.ts'
import { seedAll } from '../src/lib/seed.ts'

/** Fresh in-memory Postgres (PGlite) with migrations + the full fictional demo seed. */
export async function freshDb(): Promise<Db> {
  const db = await openDb({ memory: true })
  await migrate(db)
  await db.tx(q => seedAll(q))
  return db
}

export async function studentAt(db: Db, xp: number, offset = 0) {
  const rows = await db.query<{ user_id: string; classroom_id: string; xp: number }>('select user_id, classroom_id, xp from students where xp = $1 order by crawler_name offset $2 limit 1', [xp, offset])
  return rows[0]
}

export const uuid = () => crypto.randomUUID()

let n = 0
/** A brand-new level-1 fictional student in the first demo class, isolated from other tests. */
export async function newStudent(db: Db) {
  const tag = `TestCrawler${++n}${Math.floor(Math.random() * 900 + 100)}`
  const [c] = await db.query<{ id: string }>('select id from classrooms order by name limit 1')
  const [u] = await db.query<{ id: string }>(`insert into app_users(role, username, display_name) values ('student',$1,$1) returning id`, [tag])
  await db.query('insert into students(user_id, classroom_id, real_name, crawler_name) values ($1,$2,$3,$4)', [u.id, c.id, 'Test Student', tag])
  return { user_id: u.id, classroom_id: c.id, xp: 0 }
}
