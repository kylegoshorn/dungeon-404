import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms } from '@/lib/teacher-data'
import { classGate } from '../gate'
import { SeatingView } from '../seating/view'

export const metadata={title:'Teach Live'}
export const dynamic='force-dynamic'

export default async function TeachLive({searchParams}:{searchParams:Promise<{c?:string;grade?:string;p?:string;mode?:string;student?:string}>}){
 const sp=await searchParams
 const gate=await classGate('Teach Live',sp,id=>`/teacher/teach-live?c=${id}`)
 if(gate.el)return gate.el
 const user=await requireStaff(),db=await getDb(),classes=await staffClassrooms(db,user)
 return <main className="stack">
  <div className="page-head"><div><div className="kicker">Private teacher workspace</div><h1>Teach Live</h1><p>Review today’s class and select a desk for private student tools.</p></div></div>
  <nav aria-label="Choose a class period" className="row wrap">{classes.map(c=><Link className={'btn '+(c.id===gate.id?'primary':'ghost')} aria-current={c.id===gate.id?'page':undefined} href={'/teacher/teach-live?c='+c.id} key={c.id}>{c.name}</Link>)}</nav>
  <SeatingView searchParams={Promise.resolve({...sp,c:gate.id})} embedded live/>
 </main>
}
