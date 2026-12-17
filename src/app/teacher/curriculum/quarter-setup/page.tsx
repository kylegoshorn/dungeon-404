import Link from 'next/link'
import {requireStaff} from '@/lib/auth'
import {getDb} from '@/lib/db'
import {curriculumReady} from '@/lib/curriculum/import'
import {QuarterSetup} from './setup'
import '../curriculum.css'

export const dynamic='force-dynamic'
export const metadata={title:'Quarter Setup'}
export default async function Page(){
 const user=await requireStaff(),db=await getDb()
 if(!await curriculumReady(db))return <p className="notice warn">Curriculum setup is unavailable.</p>
 const quarters=await db.query("select id,name,starts_on::text as start,ends_on::text as end,days_off from curriculum_quarters where owner_id=$1 order by created_at desc",[user.id])
 return <div className="stack curriculum pacing curriculum-home">
 <header className="stack"><div className="kicker">THE OASIS · DUNGEON 404</div><h1>Quarter Setup</h1><p className="muted">Set the instructional calendar once for all grades. Review changes before saving.</p><div className="row wrap"><Link className="btn ghost" href="/teacher/curriculum/dashboard">Back to Curriculum</Link><Link className="btn ghost" href="/teacher/curriculum">Import pacing guide</Link></div></header>
 {quarters.length?<QuarterSetup quarters={JSON.parse(JSON.stringify(quarters))}/>:<p className="notice">Import a pacing guide first to create a quarter.</p>}
 <p className="small muted">Quarter Setup changes the curriculum calendar, not the season’s XP or world dates. Keep Season Control aligned before students begin. For a single grade or an unexpected absence use Adjust the schedule in Curriculum Command Center.</p>
 </div>
}
