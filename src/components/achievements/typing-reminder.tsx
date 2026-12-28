import Link from 'next/link'
import { getDb } from '@/lib/db'
import type { SessionUser } from '@/lib/auth'
import { typingToConfirm } from '@/lib/achievements/view'

/** One line on pages the teacher opens anyway. Nothing while the automatic achievements are off or everything is confirmed. */
export async function TypingReminder({ user }: { user: SessionUser }) {
  const list = await typingToConfirm(await getDb(), user).catch(e => { console.error('[achievements] typing reminder', (e as Error).message); return [] })
  if (!list.length) return null
  const n = list.reduce((s, x) => s + x.weeks, 0)
  return <p className="notice" role="note">Weekly typing: {n} {n === 1 ? 'week' : 'weeks'} to confirm for {list.map(x => x.name).join(', ')}. <Link href={`/teacher/achievements?c=${list[0].classId}#typing`}>Confirm for the whole class</Link></p>
}
