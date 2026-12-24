import { availableSql, releasedJson } from '@/lib/collections/seasonal'
import { getConfig } from '@/lib/game/engine'
import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb, type Row } from '@/lib/db'
import { ART_KEYS, STUDIO_KINDS } from '@/lib/studio/schema'
import { generate } from '@/lib/studio/generator'
import { Editor } from '../editor'

export const metadata = { title: 'New Content' }

export default async function NewContent({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  await requireStaff()
  const { kind: k } = await searchParams
  const kind = STUDIO_KINDS.includes(k as never) ? (k as (typeof STUDIO_KINDS)[number]) : 'item'
  const db = await getDb()
  const rewards = await db.query<Row>(`select id, kind, name from content where kind in ('item','companion','title','frame','background') and status = 'published' and ${availableSql('content', 1)} order by kind, name`, [releasedJson(await getConfig(db))])
  const seed = generate(kind)
  return (
    <div className="stack">
      <Link href="/teacher/studio" className="dim">← Content Studio</Link>
      <nav className="row">{STUDIO_KINDS.map(x => <Link key={x} href={`/teacher/studio/new?kind=${x}`} className={`btn xs ${x === kind ? '' : 'ghost'}`} aria-current={(x === kind) ? 'page' : undefined}>{x}</Link>)}</nav>
      <Editor key={kind} initial={{ id: null, kind, name: '', rarity: seed.rarity as string ?? 'common', slot: (seed.slot as string) ?? null, description: '', data: seed.data ?? {}, status: 'draft', origin: 'teacher', grades: ['6th', '7th', '8th'], seasonal: false, owners: 0 }} art={ART_KEYS} rewards={rewards as never} />
    </div>
  )
}
