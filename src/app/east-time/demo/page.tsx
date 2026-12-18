import { StudentOverview } from './student-overview'
import './overview.css'

export const metadata = { title: 'Sample East Time Team Portal', robots: { index: false, follow: false } }
type SP = { date?: string; q?: string; subject?: string; progress?: string; student?: string }
export default async function DemoPortal({ searchParams }: { searchParams: Promise<SP> }) {
  const raw = await searchParams
  const initial: SP = Object.fromEntries(Object.entries(raw).filter(([,value])=>typeof value==='string'))
  return <StudentOverview initial={initial}/>
}
