import { ClassroomDeck } from '@/app/teacher/classroom-deck'
export const metadata = { title: 'Class Rosters' }
export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>
}) {
  return <ClassroomDeck searchParams={searchParams} view="Class Rosters" />
}
