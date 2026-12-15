import {bellReady} from '@/lib/bell-work/server'
import {schoolDate} from '@/lib/bell-work/schedule'
import {BellCountdown} from '@/components/bell-countdown'
import Link from 'next/link'
import {requireStaff} from '@/lib/auth'
import {getDb} from '@/lib/db'
import {staffClassrooms,pickClass} from '@/lib/teacher-data'
import {lessonsReady} from '@/lib/classroom/lessons'
import {LessonDisplay} from '@/components/lesson-display'
import {AutoRefresh} from '../refresh'
import '@/app/teacher/lessons/lessons.css'
export const dynamic='force-dynamic'
export default async function Page({searchParams}:{searchParams:Promise<{c?:string}>}){
 const user=await requireStaff(),db=await getDb(),cls=await pickClass(await staffClassrooms(db,user),(await searchParams).c)
 if(!cls)return <p>No authorized classroom.</p>
 if(!await lessonsReady(db))return <p className="notice">Lesson display unavailable · migration 007 requires approval.</p>
 const [row]=await db.query('select published from classroom_lessons where classroom_id=$1',[cls.id])
 const [bell]=await bellReady(db)?await db.query('select deadline,snapshot from bell_sessions where classroom_id=$1 and instructional_date=$2',[cls.id,schoolDate(new Date())]):[]
 return <main className="lesson-projector stack"><AutoRefresh seconds={5}/><nav className="row"><strong>{cls.name}</strong><Link className="btn" href={'/display?c='+cls.id}>Dungeon display</Link><Link className="btn" href={'/display/checkpoint?c='+cls.id}>CFU projector</Link><Link className="btn" href={'/display/timer?c='+cls.id}>Mission Timer</Link></nav>{bell&&<div className="panel"><BellCountdown deadline={String(bell.deadline)} serverNow={new Date().toISOString()}/></div>}{row?.published?<LessonDisplay lesson={{...row.published,bellWork:bell?.snapshot.body.bellWork??row.published.bellWork}}/>:<p className="notice">No lesson published for this classroom.</p>}</main>
}
