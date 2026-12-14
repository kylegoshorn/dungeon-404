'use client'
import type { ReactNode, KeyboardEvent } from 'react'

export function TabList({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const tabs = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>(
        'button[role="tab"]:not(:disabled)',
      ),
    )
    const index = tabs.indexOf(document.activeElement as HTMLButtonElement)
    if (index < 0) return
    const positions: Record<string, number> = {
      Home: 0,
      End: tabs.length - 1,
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
    }
    if (!Object.hasOwn(positions, event.key)) return
    event.preventDefault()
    const next = tabs[positions[event.key]]
    next.focus()
    next.click()
  }
  return (
    <div
      className="tabs"
      role="tablist"
      aria-label={label}
      onKeyDown={navigate}
    >
      {children}
    </div>
  )
}
