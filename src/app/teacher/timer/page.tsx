import {requireStaff} from '@/lib/auth'
import {MissionTimer} from '@/components/mission-timer'
import '@/components/mission-timer.css'
export const dynamic='force-dynamic'
export const metadata={title:'Classroom Timer'}
export default async function Page(){
 const user=await requireStaff()
 return <div className="ws ws-timer"><h1>Classroom Timer</h1><p className="muted">One timer for your classroom, shared between windows in this browser.</p><MissionTimer roomKey={'d404.projector.v1:'+user.id+':room-timer'} mode="control" noiseAllowed={process.env.CLASSROOM_NOISE_METER_ENABLED==='true'} projectorHref="/display/timer?room=1"/></div>
}
