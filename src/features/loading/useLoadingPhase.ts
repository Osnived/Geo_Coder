import { useCallback, useEffect, useRef, useState } from 'react'

/** Fases por las que pasa una carga antes de darse por fallida. */
export type LoadingPhase = 'loading' | 'skeleton' | 'timeout'

/** Tiempo de gracia antes de enseñar el esqueleto: 800 ms. */
export const DEFAULT_SKELETON_DELAY_MS = 800

/** Tiempo máximo de espera antes de ofrecer «Reintentar»: 15 s. */
export const DEFAULT_TIMEOUT_MS = 15_000

export interface UseLoadingPhaseOptions {
  /** Retraso antes de pasar a `skeleton`. Por defecto, 800 ms. */
  skeletonDelayMs?: number | undefined
  /** Tiempo total antes de pasar a `timeout`. Por defecto, 15 s. */
  timeoutMs?: number | undefined
  /** Se invoca al pulsar «Reintentar», antes de reiniciar el ciclo. */
  onRetry?: (() => void) | undefined
  /**
   * Si es `false`, nunca se pasa por `skeleton`: se salta de `loading` a
   * `timeout`. Así no se enseña el esqueleto privado sin sesión guardada.
   * Por defecto, `true`.
   */
  allowSkeleton?: boolean | undefined
}

export interface UseLoadingPhaseResult {
  phase: LoadingPhase
  /** Reinicia los temporizadores, vuelve a `loading` y avisa con `onRetry`. */
  retry: () => void
}

/**
 * Gestiona el paso de pantalla de carga a esqueleto (800 ms) y a aviso de
 * espera agotada (15 s). Los temporizadores solo viven mientras el componente
 * que usa el hook sigue montado, de modo que nunca retrasan a la app.
 */
export function useLoadingPhase({
  skeletonDelayMs = DEFAULT_SKELETON_DELAY_MS,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  onRetry,
  allowSkeleton = true,
}: UseLoadingPhaseOptions = {}): UseLoadingPhaseResult {
  const [phase, setPhase] = useState<LoadingPhase>('loading')
  const [attempt, setAttempt] = useState(0)
  const onRetryRef = useRef(onRetry)

  onRetryRef.current = onRetry

  useEffect(() => {
    // Al cambiar las opciones o reintentar se empieza de nuevo desde `loading`.
    setPhase('loading')

    const timers: ReturnType<typeof setTimeout>[] = []

    if (allowSkeleton) {
      timers.push(
        setTimeout(() => {
          setPhase((current) => (current === 'loading' ? 'skeleton' : current))
        }, skeletonDelayMs),
      )
    }

    // Un único aviso de espera agotada, aunque el esqueleto ya esté visible.
    timers.push(
      setTimeout(() => {
        setPhase('timeout')
      }, timeoutMs),
    )

    return () => {
      for (const timer of timers) clearTimeout(timer)
    }
  }, [allowSkeleton, skeletonDelayMs, timeoutMs, attempt])

  const retry = useCallback(() => {
    setPhase('loading')
    setAttempt((current) => current + 1)
    onRetryRef.current?.()
  }, [])

  return { phase, retry }
}
