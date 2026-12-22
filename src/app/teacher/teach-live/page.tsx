import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, pickClass } from '@/lib/teacher-data'
import { chooseClass } from '@/lib/classroom/class-choice'
import { ClassSwitcher } from '@/components/class-switcher'
import { SeatingView } from '../seating/view'

export const metadata={title:'Teach Live'}
export const dynamic='force-dynamic'

export default async function TeachLive({searchParams}:{searchParams:Promise<{c?:string;auto?:string;grade?:string;p?:string;mode?:string;student?:string}>}){
 const sp=await searchParams
 const user=await requireStaff(),db=await getDb(),classes=await staffClassrooms(db,user)
 if(!classes.length)return <p className="notice">No authorized classrooms. Ask an administrator to assign your classes.</p>
 const choice=await chooseClass(db,classes,sp,()=>pickClass(classes,undefined,sp.grade))
 const cls=choice.cls??classes[0],label=(c:Record<string,unknown>)=>String(c.name)
 const picker=<ClassSwitcher basePath="/teacher/teach-live" classes={classes.map(c=>({id:String(c.id),label:label(c)}))} selectedId={String(cls.id)} mode={choice.mode} pinned={!!sp.c}
  auto={{id:choice.auto.row?String(choice.auto.row.id):null,label:choice.auto.row?label(choice.auto.row):null,state:choice.auto.state,start:choice.auto.start,end:choice.auto.end}} changed={choice.changed}/>
 return <main className="stack">
  <div className="page-head"><div><div className="kicker">Private teacher workspace</div><h1>Teach Live</h1><p>Today’s class, check-ins and private student tools in one place.</p></div></div>
  <SeatingView searchParams={Promise.resolve({...sp,c:String(cls.id)})} embedded live picker={picker}/>
 </main>
}
