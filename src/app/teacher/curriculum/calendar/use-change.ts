'use client'
import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { previewPacingAction, savePacingAction, undoPacingAction } from '@/app/actions/pacing-calendar'
import type { changePacing, PacingChange } from '@/lib/curriculum/pacing-calendar'

type Shape<T> = T extends unknown ? Omit<T, 'grade' | 'quarterId'> : never
export type Change = Shape<PacingChange>
export type ChangePlan = Awaited<ReturnType<typeof changePacing>>
/** Preview, then save exactly what was previewed. A newer preview replaces one that is still loading. */
export function usePacingChange(grade: string, quarterId: string) {
  const router = useRouter(), seq = useRef(0), saving = useRef(false), [busy, start] = useTransition()
  const [plan, setPlan] = useState<{ change: Change; data: ChangePlan } | null>(null), [msg, setMsg] = useState<{ t: string; err?: boolean; undo?: string } | null>(null)
  const full = (c: Change) => ({ ...c, grade, quarterId }) as PacingChange
  const clear = () => { seq.current++; setPlan(null); setMsg(null) }
  const preview = (change: Change) => {
    const mine = ++seq.current; setPlan(null); setMsg(null)
    start(async () => { const r = await previewPacingAction(full(change)); if (mine !== seq.current) return; if (r.ok) setPlan({ change, data: r.data }); else setMsg({ t: r.error, err: true }) })
  }
  const once = (work: () => Promise<void>) => { if (saving.current) return; saving.current = true; start(async () => { try { await work() } finally { saving.current = false } }) }
  const save = (after?: () => void) => { if (plan) once(async () => {
    const r = await savePacingAction(full(plan.change), plan.data.token); setPlan(null); router.refresh()
    if (r.ok) { setMsg({ t: `Saved: ${r.data.summary}.`, undo: r.data.changeId ?? undefined }); after?.() } else setMsg({ t: r.error, err: true })
  }) }
  const undo = (id: string) => once(async () => { setPlan(null); const r = await undoPacingAction(id); router.refresh(); setMsg(r.ok ? { t: `Undone: ${r.data.summary}.` } : { t: r.error, err: true }) })
  return { busy, plan, msg, clear, preview, save, undo }
}
export type ChangeState = ReturnType<typeof usePacingChange>
