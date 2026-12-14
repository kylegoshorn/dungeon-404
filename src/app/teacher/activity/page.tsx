import { ClassroomDeck } from '@/app/teacher/classroom-deck'
export const metadata = { title: 'Recent Activity' }
export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>
}) {
  return <ClassroomDeck searchParams={searchParams} view="Recent Activity" />
}
