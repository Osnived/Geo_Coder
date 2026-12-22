import { LoadingScreen } from './LoadingScreen'
import { LoadingSkeleton, type LoadingSkeletonVariant } from './LoadingSkeleton'
import { LoadingTimeout } from './LoadingTimeout'
import { useLoadingPhase } from './useLoadingPhase'

export interface LoadingFallbackProps {
  /** Variante del esqueleto cuando se muestra. Por defecto, `app`. */
  variant?: LoadingSkeletonVariant | undefined
  /**
   * Si es `true`, a los 800 ms se enseña el esqueleto (según `variant`) y a
   * los 15 s se superpone el aviso con «Reintentar».
   *
   * Por defecto es `false` (opción segura): sin sesión guardada nunca se
   * muestra el esqueleto privado de la aplicación; a los 800 ms sigue la
   * pantalla de carga y a los 15 s aparece el aviso con «Reintentar» sin
   * esqueleto. Pásala en `true` solo cuando exista una sesión guardada que
   * justifique pintar la estructura privada.
   */
  showSkeleton?: boolean | undefined
  /** Texto accesible de la pantalla de carga (oculto visualmente). Por defecto, «Cargando…». */
  label?: string | undefined
  /** Se llama al pulsar «Reintentar», antes de reiniciar el ciclo. */
  onRetry?: (() => void) | undefined
  /** Retraso del esqueleto en ms. Por defecto, 800. */
  skeletonDelayMs?: number | undefined
  /** Espera máxima antes del aviso en ms. Por defecto, 15000. */
  timeoutMs?: number | undefined
  className?: string | undefined
}

/**
 * Fallback de carga de alto nivel:
 * - `loading` → pantalla animada (y sigue ahí si no se permite esqueleto).
 * - `skeleton` → esqueleto de la app o de la vista.
 * - `timeout` → aviso claro con «Reintentar»; con esqueleto permitido se
 *   muestra sobre él atenuado y sin él se muestra centrado.
 *
 * Los temporizadores viven solo mientras el componente está montado, así que
 * desmontarlo al estar lista la app no retrasa nada.
 */
export function LoadingFallback({
  variant = 'app',
  showSkeleton = false,
  label,
  onRetry,
  skeletonDelayMs,
  timeoutMs,
  className,
}: LoadingFallbackProps) {
  const { phase, retry } = useLoadingPhase({
    allowSkeleton: showSkeleton,
    onRetry,
    skeletonDelayMs,
    timeoutMs,
  })

  // Con retraso 0 el esqueleto sale desde el primer fotograma, sin pantalla previa.
  if (phase === 'loading' && !(showSkeleton && skeletonDelayMs === 0)) {
    return <LoadingScreen label={label} className={className} />
  }

  if (!showSkeleton) {
    return <LoadingTimeout onRetry={retry} className={className} />
  }

  return (
    <LoadingSkeleton
      variant={variant}
      timedOut={phase === 'timeout'}
      onRetry={retry}
      className={className}
    />
  )
}
