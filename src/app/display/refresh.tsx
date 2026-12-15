'use client'
import { usePoll } from '@/lib/client/use-poll'
import { useRouter } from 'next/navigation'

export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter()
  // Paused while the tab is hidden; refreshes as soon as it is shown again (usePoll).
  usePoll(() => router.refresh(), seconds * 1000, { immediate: false })
  return null
}
