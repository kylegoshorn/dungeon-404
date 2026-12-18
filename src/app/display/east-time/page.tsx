import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { schoolDate, validDate } from '@/lib/season/calendar'
import { eastTimeReady, viewableTeams, isInstructional, isoWeekday } from '@/lib/east-time/core'
import { EastDisplay } from '@/components/east-display'
export const dynamic = 'force-dynamic'
export const metadata = { title: 'East Time projector' }
export default async function Page({searchParams}: {searchParams:Promise<{team?:string;date?:string;clean?:string}>}) {
  const user=await requireStaff(), db=await getDb(), sp=await searchParams
  const teams=await eastTimeReady(db)?await viewableTeams(db,user):[]
  const team=sp.team?teams.find(t=>t.id===sp.team):teams.find(t=>t.active)??teams[0]
  if(sp.team&&!team)return <main id="main"><p>Team not available.</p></main>
  const date=sp.date&&validDate(sp.date)?sp.date:schoolDate(new Date())
  return <EastDisplay projector clean={sp.clean==='1'} storageKey={`d404.east-display.v1:${user.id}:${team?.id??'preview'}`} teamName={team?.name??'Team Stanford'} date={date} instructional={team?team.active&&isInstructional(team,date):isoWeekday(date)<=5} projectorHref="" />
}
