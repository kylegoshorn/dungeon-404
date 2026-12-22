import {requireStaff} from '@/lib/auth'
import {getDb} from '@/lib/db'
import {staffClassrooms} from '@/lib/access'
import {RemoteScreen} from './screen'
export const dynamic='force-dynamic'
export const metadata={title:'Classroom projector'}
export default async function Page({searchParams}:{searchParams:Promise<{grade?:string;scale?:string;preview?:string}>}){
 const u=await requireStaff(),db=await getDb(),classes=await staffClassrooms(db,u),sp=await searchParams
 const grades=[...new Set(classes.map(c=>String(c.campaign_grade)))]
 if(sp.grade&&!grades.includes(sp.grade))return <main id="main" className="panel"><h1>Projector unavailable</h1><p>This grade is not assigned to your account.</p></main>
 const scale=Number(sp.scale)
 return <RemoteScreen storageKey={'d404.projector.v1:'+u.id} grades={grades} periods={classes.map(c=>String(c.id))} fixedGrade={sp.grade||undefined} fixedScale={[.85,1,1.15,1.3,1.5].includes(scale)?scale:1} preview={sp.preview==='1'}/>
}
