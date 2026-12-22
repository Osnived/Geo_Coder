import { Icon } from '@/components/ui/icons'
import { Button } from '@/components/ui/primitives'
import { cx } from '@/shared/cx'

import { LOADING_TIMEOUT_MESSAGE, RETRY_BUTTON_LABEL } from './loadingCopy'

export interface TimeoutNoticeProps {
  /** Si se pasa, muestra el botón «Reintentar» que lo invoca. */
  onRetry?: (() => void) | undefined
  className?: string | undefined
}

/**
 * Tarjeta de aviso cuando la espera supera el máximo. Es solo la parte visual:
 * quien la usa decide si necesita un `role="status"` propio.
 */
export function TimeoutNotice({ onRetry, className }: TimeoutNoticeProps) {
  return (
    <div
      className={cx(
        'border-border-subtle bg-surface flex w-full max-w-md flex-col items-center gap-4 rounded-xl border p-6 text-center shadow-sm',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="bg-warn-soft text-warn inline-flex h-10 w-10 items-center justify-center rounded-full"
      >
        <Icon name="alertCircle" size={22} />
      </span>
      <p className="text-ink text-sm">{LOADING_TIMEOUT_MESSAGE}</p>
      {onRetry ? (
        <Button variant="primary" onClick={onRetry}>
          <Icon name="refresh" size={16} />
          {RETRY_BUTTON_LABEL}
        </Button>
      ) : null}
    </div>
  )
}
