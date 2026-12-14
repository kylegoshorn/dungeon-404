import { ClassroomDeck } from '@/app/teacher/classroom-deck'
export const metadata = { title: 'Command Deck' }
export default function Page({searchParams}:{searchParams:Promise<{c?:string}>}) {
  return <ClassroomDeck searchParams={searchParams} view="Command Deck"/>
}
