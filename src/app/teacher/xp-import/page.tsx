import { requireStaff } from '@/lib/auth'
import { TypingReminder } from '@/components/achievements/typing-reminder'
import { XpImportView } from './view'
export const metadata = { title: 'Weekly XP Import' }
export default async function Page({ searchParams }: { searchParams: Promise<{ p?: string }> }) { return <><TypingReminder user={await requireStaff()} /><XpImportView searchParams={searchParams} /></> }
