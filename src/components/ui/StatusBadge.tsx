import { STATUS_LABELS, type RecordStatus } from '@/domain/models/status'
import { cx } from '@/shared/cx'

import { Icon, type IconName } from './icons'
import { STATUS_PRESENTATION, type StatusTone } from './statusPresentation'

/** Estado de un registro, legible sin depender del color. */

const TONE_STYLES: Record<StatusTone, string> = {
  neutral: 'bg-surface-sunken text-ink-muted border-border-subtle',
  accent: 'bg-info-soft text-info border-info/25',
  ok: 'bg-ok-soft text-ok border-ok/25',
  warn: 'bg-warn-soft text-warn border-warn/25',
  danger: 'bg-danger-soft text-danger border-danger/25',
}

const TONE_ICONS: Record<StatusTone, IconName> = {
  neutral: 'clock',
  accent: 'clock',
  ok: 'checkCircle',
  warn: 'alertCircle',
  danger: 'xCircle',
}

export function StatusBadge({
  status,
  confidence,
  className,
}: {
  status: RecordStatus
  /** 0..1. Se muestra en porcentaje entero si se pasa. */
  confidence?: number | undefined
  className?: string | undefined
}) {
  const { tone } = STATUS_PRESENTATION[status]

  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium whitespace-nowrap',
        TONE_STYLES[tone],
        className,
      )}
    >
      <Icon name={TONE_ICONS[tone]} size={14} />
      {STATUS_LABELS[status]}
      {confidence === undefined ? null : (
        <span className="tabular-nums opacity-80">{Math.round(confidence * 100)}%</span>
      )}
    </span>
  )
}
