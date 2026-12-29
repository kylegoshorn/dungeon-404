'use client'
import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { previewCalendarAction, saveCalendarAction } from '@/app/actions/calendar'
import { reopenedText, tooEarlyNotice } from '@/lib/bell-work/school-day-model'
import type { CalendarInput, CalendarPlan } from '@/lib/calendar/academic'

/** Preview, then save exactly what was previewed. A newer preview replaces an older one that is still loading. */
export function useCalendarPlan() {
  const router = useRouter(), seq = useRef(0), saving = useRef(false)
  const [busy, start] = useTransition()
  const [plan, setPlan] = useState<{ input: CalendarInput; data: CalendarPlan } | null>(null)
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null)
  const clear = () => { seq.current++; setPlan(null); setMsg(null) }
  const preview = (input: CalendarInput) => {
    const mine = ++seq.current; setPlan(null); setMsg(null)
    start(async () => {
      const r = await previewCalendarAction(input)
      if (mine !== seq.current) return
      if (r.ok) setPlan({ input, data: r.data }); else setMsg({ t: r.error, err: true })
    })
  }
  const save = (done: string, after?: () => void) => {
    if (!plan || saving.current) return
    saving.current = true
    start(async () => {
      try {
        const r = await saveCalendarAction(plan.input, plan.data.token)
        setPlan(null)
        if (r.ok) { setMsg({ t: done + r.data.reopened.map(x => ' ' + reopenedText(x)).join('') + tooEarlyNotice(r.data.tooEarly) }); after?.(); router.refresh() } else setMsg({ t: r.error, err: true })
      } finally { saving.current = false }
    })
  }
  return { busy, plan: plan?.data ?? null, msg, setMsg, clear, preview, save }
}
export type PlanState = ReturnType<typeof useCalendarPlan>
