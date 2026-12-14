'use client'
import { useEffect, useRef, type ReactNode } from 'react'
export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
    if (open) {
      const old = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = old
      }
    }
  }, [open])
  return (
    <dialog
      className="ds-dialog"
      ref={ref}
      aria-label={title}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      <div className="ds-dialog-body">
        <header>
          <strong>{title}</strong>
          <button
            className="btn ghost"
            onClick={onClose}
            aria-label={'Close ' + title}
          >
            Close
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
