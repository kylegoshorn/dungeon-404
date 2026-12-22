'use client'
import { useEffect, useRef, useState } from 'react'
/** A light popover: closes on Escape (returning focus to its trigger) or a press outside. Content can stay mounted. */
export function usePopover<T extends HTMLElement = HTMLDivElement>() {
  const [open, setOpen] = useState(false)
  const root = useRef<T | null>(null)
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      root.current?.querySelector<HTMLElement>('[aria-expanded]')?.focus()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', key) }
  }, [open])
  return { open, setOpen, root, toggle: () => setOpen(o => !o) }
}
