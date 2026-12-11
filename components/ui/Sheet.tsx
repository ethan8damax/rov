'use client'

import { useEffect, useRef, type ReactNode } from 'react'

/**
 * Bottom sheet for editing a single row on a phone.
 *
 * Anchored to the bottom on mobile (thumb reach, and it rises above the keyboard)
 * and centred on desktop, where the inline rows are used instead. Depth comes from
 * the backdrop and a hairline border — Rov uses no shadows anywhere.
 */
export default function Sheet({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string
  subtitle?: string | null
  onClose: () => void
  children: ReactNode
}) {
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    document.addEventListener('keydown', onKeyDown)

    panelRef.current?.querySelector<HTMLElement>('input, select')?.focus()

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
      previouslyFocused?.focus?.()
    }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[60] flex items-end md:items-center md:justify-center">
      <div
        className="rov-sheet-backdrop absolute inset-0"
        style={{ background: 'rgba(0, 0, 0, 0.45)' }}
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rov-sheet-title"
        className="rov-sheet relative w-full md:mx-4 md:max-w-sm rounded-t-2xl md:rounded-xl p-4"
        style={{
          background:  'var(--color-surface)',
          border:      '0.5px solid var(--color-border)',
          paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
        }}
      >
        <div
          className="md:hidden mx-auto mb-3 rounded-full"
          style={{ width: 36, height: 3, background: 'var(--color-border)' }}
          aria-hidden="true"
        />

        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h2
              id="rov-sheet-title"
              className="text-[15px] font-medium truncate"
              style={{ color: 'var(--color-foreground)' }}
            >
              {title}
            </h2>
            {subtitle && (
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--color-muted)' }}>
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 -mt-1 p-2 rounded-lg"
            style={{ color: 'var(--color-muted)' }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {children}
      </div>
    </div>
  )
}

/** Label + control, used for every field inside a sheet. */
export function SheetField({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: ReactNode
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[11px]" style={{ color: 'var(--color-muted)' }}>{label}</span>
      {children}
      {hint && (
        <span className="text-[11px]" style={{ color: 'var(--color-muted)' }}>{hint}</span>
      )}
    </label>
  )
}
