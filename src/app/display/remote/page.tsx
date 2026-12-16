import {requireStaff} from '@/lib/auth'
import {getDb} from '@/lib/db'
import {staffClassrooms} from '@/lib/access'
import {RemoteScreen} from './screen'
export const dynamic='force-dynamic'
export const metadata={title:'Classroom projector'}
export default async function Page(){const u=await requireStaff(),db=await getDb(),classes=await staffClassrooms(db,u);return <RemoteScreen storageKey={'d404.projector.v1:'+u.id} grades={[...new Set(classes.map(c=>String(c.campaign_grade)))]} periods={classes.map(c=>String(c.id))}/>}
