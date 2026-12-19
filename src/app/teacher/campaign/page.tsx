import {calendarReady} from '@/lib/season/server'
import { requireStaff } from '@/lib/auth'
import { getDb, type Row } from '@/lib/db'
import { pickClass, staffClassrooms } from '@/lib/teacher-data'
import { Campaign } from './campaign'

export const metadata = { title: 'Dungeon Campaign' }

export default async function CampaignPage({ searchParams }: { searchParams: Promise<{ g?: string; c?:string; grade?:string }> }) {
  const user = await requireStaff()
  const { g,c,grade:requestedGrade } = await searchParams
  const db = await getDb()
  const classes = await staffClassrooms(db, user)
  const grades = [...new Set(classes.map(c => c.campaign_grade as string))]
  const selected=await pickClass(classes,c,requestedGrade)
  const grade = grades.includes(g ?? '') ? g! : selected?.campaign_grade ?? grades[0]
  const [season] = await db.query<Row>(`select id, name, theme, starts_on::text, ends_on::text, carryover from seasons where status = 'active'`)
  const seasons = await db.query<Row>(`select id, name, status, starts_on::text, ends_on::text from seasons order by created_at desc`)
  const floors = season && grade ? await db.query<Row>(`select fs.floor_number, fs.released, fs.boss_defeated_at, fs.boss_id, f.name as floor_name, f.data as floor_data, f.id as floor_id, b.name as boss_name, b.data as boss_data,
      (select count(*)::int from objectives o where o.season_id = fs.season_id and o.grade = fs.grade and o.floor_number = fs.floor_number) as objectives
    from floor_states fs join content f on f.id = fs.floor_id left join content b on b.id = fs.boss_id where fs.season_id = $1 and fs.grade = $2 order by fs.floor_number`, [season.id, grade]) : []
  const scheduled=!!season && await calendarReady(db) && (await db.query('select 1 from season_calendars where season_id=$1 and grade=$2',[season.id,grade])).length>0
  const bosses = await db.query<Row>(`select id, name from content where kind = 'boss' and status = 'published' order by sort_order`)
  return (
    <div className="stack">
      <div className="page-head"><div><div className="kicker">{season?.name ?? 'No active season'}{season ? ` · ${season.starts_on} → ${season.ends_on}` : ''}</div><h1>Dungeon Campaign</h1></div>
        <p className="muted" style={{ maxWidth: 520 }}>Three worlds, nine academic weeks and three major boss encounters per grading period: Boot Sector (Weeks 1–3), Code Caverns (Weeks 4–6) and Nexus Heights (Weeks 7–9). Each week is released and cleared per grade campaign; every class in that grade shares the map.</p></div>
      <nav className="class-tabs">{grades.map(x => <a key={x} className={`btn sm ${x === grade ? '' : 'ghost'}`} aria-current={(x === grade) ? 'page' : undefined} href={`/teacher/campaign?g=${x}`}>{x} grade campaign</a>)}</nav>
      <div id="floors"/><a className="btn" href="/teacher/season-control">Season Control</a><Campaign scheduled={scheduled} key={grade} grade={grade} floors={floors as never} bosses={bosses as never} seasons={seasons as never} isAdmin={user.role === 'admin'} />
    </div>
  )
}
