import { useCallback, useEffect, useRef } from 'react'

import { LoadingScreen } from './LoadingScreen'

/** Tiempo que se muestra el globo orbital tras iniciar sesión. */
export const LOGIN_INTRO_DURATION_MS = 1500

export interface LoginIntroProps {
  /** Se llama al completar el ciclo, o al saltarlo con clic, Escape o Enter. */
  onFinish: () => void
  /** Duración del ciclo en ms. Por defecto, 1500. */
  durationMs?: number | undefined
}

/**
 * Animación de bienvenida tras iniciar sesión.
 *
 * Cubre la aplicación mientras los datos se cargan por debajo. Se salta con
 * clic en cualquier punto, Escape o Enter, y nunca se muestra con movimiento
 * reducido (esa decisión vive en `App`, antes de montarla).
 */
export function LoginIntro({ onFinish, durationMs = LOGIN_INTRO_DURATION_MS }: LoginIntroProps) {
  const onFinishRef = useRef(onFinish)
  onFinishRef.current = onFinish
  const finishedRef = useRef(false)

  const finish = useCallback(() => {
    if (finishedRef.current) return
    finishedRef.current = true
    onFinishRef.current()
  }, [])

  useEffect(() => {
    const timer = setTimeout(finish, durationMs)
    const handleKey = (event: KeyboardEvent) => {
      if (event.repeat) return
      if (event.key !== 'Escape' && event.key !== 'Enter') return
      event.preventDefault()
      event.stopPropagation()
      finish()
    }
    window.addEventListener('keydown', handleKey, true)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('keydown', handleKey, true)
    }
  }, [durationMs, finish])

  return (
    <div
      data-login-intro=""
      onClick={finish}
      title="Haz clic o pulsa Escape para continuar"
      className="bg-canvas fixed inset-0 z-50 cursor-pointer overflow-hidden"
    >
      <LoadingScreen label="Preparando la aplicación…" cycleSeconds={durationMs / 1000} />
    </div>
  )
}
