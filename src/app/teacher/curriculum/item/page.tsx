import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { curriculumReady, FIELD_LABEL } from '@/lib/curriculum/import'
import { LinksEditor } from './links'
import '../curriculum.css'

export const dynamic = 'force-dynamic'
export default async function Page({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const user = await requireStaff(), db = await getDb(), { id = '' } = await searchParams
  if (!(await curriculumReady(db))) return <p className="notice warn">Unavailable · migration 011_curriculum_engine.sql requires approval.</p>
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <p className="notice">Curriculum item not found.</p>
  const [item] = await db.query('select * from curriculum_items where id=$1 and owner_id=$2', [id, user.id])
  if (!item) return <p className="notice">Curriculum item not found.</p>
  const [links, versions, cfu] = await Promise.all([
    db.query('select kind, label, url, cfu_lesson_id from curriculum_links where item_id=$1 order by created_at', [id]),
    db.query('select version, title, created_at from curriculum_item_versions where item_id=$1 order by version desc', [id]),
    db.query('select id, lesson_number, lesson_title from cfu_lessons where grade=$1 and not archived order by lesson_number', [Number(item.grade[0])]),
  ])
  const c = item.content
  return <div className="stack curriculum">
    <header><div className="kicker">{item.grade} grade · {item.day_number ? `Day ${item.day_number}` : item.kind} · ID {item.curriculum_key} · version {item.version}</div><h1>{item.title}</h1>
      <p className="muted">The curriculum ID never changes when the date, day number, title or spreadsheet row changes. <Link href="/teacher/curriculum">Back to curriculum</Link></p></header>
    <section className="panel stack"><h2>Content (from the pacing guide)</h2><dl className="kv">{Object.entries(FIELD_LABEL).filter(([k]) => c[k] != null && c[k] !== '').map(([k, label]) =>
      <div key={k}><dt>{label}</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{String(c[k])}</dd></div>)}</dl>
      <p className="muted small">Teacher Notes and grading guidance are private: they never appear on the projector or student devices.</p></section>
    <section className="panel stack"><h2>Connections</h2><p className="muted">Link this lesson to resources that already exist. Nothing is linked automatically and no ID is filled in for you.</p>
      <LinksEditor itemId={id} initial={links.map(l => ({ kind: l.kind, label: l.label, url: l.url, cfuLessonId: l.cfu_lesson_id }))} cfu={cfu} /></section>
    <section className="panel stack"><h2>Version history</h2><ul>{versions.map(v => <li key={v.version}>v{v.version} · {v.title} · {new Date(v.created_at).toLocaleDateString('en-US')}</li>)}</ul></section>
  </div>
}
