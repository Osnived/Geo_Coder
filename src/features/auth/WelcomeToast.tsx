import { useEffect, useRef, useState } from 'react'

import { Icon } from '@/components/ui/icons'
import type { AuthUser } from '@/domain/services/auth'

/** Tiempo que permanece visible el aviso si no se pausa. */
export const WELCOME_AUTO_CLOSE_MS = 5000

export interface WelcomeToastProps {
  user: Pick<AuthUser, 'email'>
  onClose: () => void
  /** Tiempo antes de cerrarse solo, en ms. Por defecto, 5000. */
  autoCloseMs?: number | undefined
}

/**
 * Aviso de bienvenida tras el primer acceso.
 *
 * No es un modal: queda en el flujo de la cabecera, no oscurece ni mueve el
 * foco y se cierra solo a los 5 s salvo que el ratón o el foco estén encima.
 */
export function WelcomeToast({
  user,
  onClose,
  autoCloseMs = WELCOME_AUTO_CLOSE_MS,
}: WelcomeToastProps) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const paused = hovered || focused
  const remainingRef = useRef(autoCloseMs)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (paused) return
    const startedAt = Date.now()
    const timer = setTimeout(
      () => {
        remainingRef.current = 0
        onCloseRef.current()
      },
      Math.max(0, remainingRef.current),
    )
    return () => {
      clearTimeout(timer)
      remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAt))
    }
  }, [paused])

  return (
    <div
      role="status"
      aria-live="polite"
      data-welcome-toast=""
      onMouseEnter={() => {
        setHovered(true)
      }}
      onMouseLeave={() => {
        setHovered(false)
      }}
      onFocus={() => {
        setFocused(true)
      }}
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null
        if (next === null || !event.currentTarget.contains(next)) setFocused(false)
      }}
      className="border-border-subtle bg-surface flex w-full max-w-sm items-start gap-3 rounded-xl border p-4 shadow-sm"
    >
      <span
        aria-hidden="true"
        className="bg-accent-soft text-accent inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
      >
        <Icon name="checkCircle" size={18} />
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-ink text-sm font-semibold">¡Bienvenido a Geocoder!</p>
        <p className="text-ink-muted mt-0.5 truncate text-xs" title={user.email}>
          {user.email}
        </p>
      </div>

      <button
        type="button"
        onClick={onClose}
        className="text-ink-muted hover:bg-surface-sunken hover:text-ink shrink-0 rounded-lg px-2 py-1 text-xs font-medium transition-colors"
      >
        Cerrar
      </button>
    </div>
  )
}
