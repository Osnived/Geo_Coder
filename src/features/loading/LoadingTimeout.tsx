import { cx } from '@/shared/cx'

import { TimeoutNotice } from './TimeoutNotice'

export interface LoadingTimeoutProps {
  /** Acción del botón «Reintentar». Si falta, el botón no se muestra. */
  onRetry?: (() => void) | undefined
  className?: string | undefined
}

/**
 * Aviso de espera agotada sin esqueleto de por medio. Se usa cuando no hay
 * sesión guardada y, por tanto, no debe enseñarse la estructura privada.
 */
export function LoadingTimeout({ onRetry, className }: LoadingTimeoutProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cx(
        'bg-canvas flex min-h-full w-full flex-1 items-center justify-center p-8',
        className,
      )}
    >
      <TimeoutNotice onRetry={onRetry} />
    </div>
  )
}
