import { requireStaff } from '@/lib/auth'
import { getDb, type Row } from '@/lib/db'
import { staffClassrooms, pickClass, rosterFor } from '@/lib/teacher-data'
import { availableSql, releasedJson } from '@/lib/collections/seasonal'
import { getConfig } from '@/lib/game/engine'
import { Events } from './events'

export const metadata = { title: 'Classroom Events' }

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ grade?: string; c?: string }> }) {
  const user = await requireStaff()
  const { c, grade } = await searchParams
  const db = await getDb()
  const cfg = await getConfig(db)
  const classes = await staffClassrooms(db, user)
  const cls = await pickClass(classes, c, grade)
  const ids = classes.map(x => x.id as string)
  const [templates, rewards, events] = await Promise.all([
    db.query<Row>(`select id, name, description, data from content where kind = 'event' and status = 'published' order by sort_order`),
    db.query<Row>(`select id, kind, name, rarity from content where kind in ('item','companion','title','frame','background') and status = 'published' and ${availableSql('content', 1)} order by kind, name`, [releasedJson(cfg)]),
    db.query<Row>(`select e.*, (select count(*)::int from event_participants p where p.event_id = e.id and p.contributions > 0) as participants,
        (select string_agg(c.name, ', ') from classrooms c where c.id = any(e.classroom_ids)) as class_names, r.name as reward_name
      from classroom_events e left join content r on r.id = e.reward_content_id
      where e.classroom_ids && array(select jsonb_array_elements_text($1::jsonb))::uuid[] order by (e.status = 'active') desc, e.created_at desc limit 30`, [JSON.stringify(ids)]),
  ])
  const roster = cls ? await rosterFor(db, cls.id) : []
  return (
    <div className="stack">
      <div className="page-head"><div><div className="kicker">Individual or collective</div><h1>Classroom Events</h1></div>
        <p className="muted" style={{ maxWidth: 520 }}>Events are optional, cosmetic-only and confirmed by you. Collective goals reward everyone who contributed. Show progress on the projector display.</p></div>
      <Events key={cls?.id} classes={classes.map(x => ({ id: x.id as string, name: x.name as string }))} current={cls?.id ?? null} templates={templates as never} rewards={rewards as never} events={events as never}
        roster={roster.map(r => ({ id: r.user_id as string, name: r.real_name as string }))} />
    </div>
  )
}
