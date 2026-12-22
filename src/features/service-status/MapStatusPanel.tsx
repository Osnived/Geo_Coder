import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'

import { Icon } from '@/components/ui/icons'
import { Badge, Button, Panel } from '@/components/ui/primitives'
import {
  formatCountdown,
  formatLocalTime,
  SERVICE_IDS,
  SERVICE_LABELS,
  type ServiceAvailability,
  type ServiceId,
} from '@/domain/services/serviceAvailability'
import {
  refreshOverpassStatus,
  type OverpassStatusCheckResult,
} from '@/infrastructure/services/overpassStatus'
import { getServiceUsageTracker } from '@/infrastructure/services/serviceUsageTracker'
import { cx } from '@/shared/cx'

import { formatCount } from './presentation'
import { useServiceStatuses } from './useServiceStatus'

export interface MapStatusPanelProps {
  /** Variante condensada para colocar junto a un aviso de error. */
  compact?: boolean
  /** Servicio que se resalta (borde y texto «Servicio con límite»). */
  highlightService?: ServiceId | null
  /** Consulta Overpass una vez al montar. Por defecto true. */
  autoCheck?: boolean
  className?: string
}

type StatusTone = 'ok' | 'warn' | 'danger'

const STATUS_PRESENTATION: Record<
  ServiceAvailability['state'],
  { readonly symbol: string; readonly label: string; readonly tone: StatusTone }
> = {
  available: { symbol: '✓', label: 'Disponible', tone: 'ok' },
  waiting: { symbol: '◔', label: 'En espera', tone: 'warn' },
  saturated: { symbol: '✕', label: 'Saturado', tone: 'danger' },
}

const LIMIT_NOTE =
  'Límite de referencia de la app, no un cupo del proveedor. El proveedor puede limitar antes porque cuenta por red y no por esta app.'

function waitDescription(availability: ServiceAvailability, now: number): string {
  if (availability.state === 'available') {
    return 'Disponible ahora. Reinicio diario a las 00:00 hora local.'
  }
  if (availability.state === 'saturated' || availability.waitUntil === null) {
    return 'Servidor saturado; sin hora conocida. Pulsa «Comprobar» para volver a consultar el estado.'
  }

  const clock = formatLocalTime(availability.waitUntil)
  const countdown = formatCountdown(availability.waitUntil - now)

  if (availability.waitKind === 'daily-limit') {
    return `Límite diario de referencia de la app alcanzado. Vuelve a estar disponible a las ${clock} (en ${countdown}) hora local; se reinicia a la medianoche local.`
  }
  if (availability.estimated) {
    return `Espera estimada. Vuelve a estar disponible a las ${clock} (en ${countdown}) hora local. Un bloqueo por abuso puede durar más.`
  }
  if (availability.waitKind === 'overpass-status') {
    return `Vuelve a estar disponible a las ${clock} (en ${countdown}) hora local (según el estado de Overpass).`
  }
  return `Vuelve a estar disponible a las ${clock} (en ${countdown}) hora local.`
}

function blockedNote(service: ServiceId, availability: ServiceAvailability): string | null {
  if (availability.state === 'available') return null
  if (service === 'overpass') {
    return 'Mientras no esté disponible no se le envían peticiones; la búsqueda rápida puede usar Nominatim o Photon.'
  }
  return 'Mientras no esté disponible no se le envían peticiones; si hay respaldo configurado, se usará.'
}

function ServiceCard({
  availability,
  now,
  compact,
  highlighted,
}: {
  availability: ServiceAvailability
  now: number
  compact: boolean
  highlighted: boolean
}) {
  const label = SERVICE_LABELS[availability.service]
  const presentation = STATUS_PRESENTATION[availability.state]
  const wait = waitDescription(availability, now)
  const blocked = blockedNote(availability.service, availability)
  const barTone =
    availability.state === 'available'
      ? 'bg-ok'
      : availability.state === 'saturated'
        ? 'bg-danger'
        : 'bg-warn'

  return (
    <article
      aria-label={`${label}: ${presentation.label}`}
      className={cx(
        'flex min-w-0 flex-col rounded-lg border',
        compact ? 'gap-2 p-3' : 'gap-3 p-4',
        highlighted ? 'border-accent bg-accent-soft' : 'border-border-subtle bg-surface',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
        <h3 className={cx('text-ink font-semibold', compact ? 'text-sm' : 'text-base')}>{label}</h3>
        <Badge tone={presentation.tone}>{`${presentation.symbol} ${presentation.label}`}</Badge>
      </div>

      {highlighted ? (
        <p className="text-accent flex items-center gap-1 text-xs font-semibold">
          <span aria-hidden="true">⚠</span>
          <span>Servicio con límite</span>
        </p>
      ) : null}

      <div className="flex min-w-0 flex-col gap-1.5">
        <p className={cx('text-ink break-words', compact ? 'text-xs' : 'text-sm')}>
          {`Consultas hoy: ${formatCount(availability.count)} de ${formatCount(availability.limit)} · te quedan ${formatCount(availability.remaining)}`}
        </p>
        <div
          role="progressbar"
          aria-label={`Consultas de hoy a ${label}`}
          aria-valuemin={0}
          aria-valuemax={availability.limit}
          aria-valuenow={Math.min(availability.count, availability.limit)}
          aria-valuetext={`${formatCount(availability.count)} de ${formatCount(availability.limit)} consultas hoy`}
          className="bg-surface-sunken h-2 w-full overflow-hidden rounded-full"
        >
          <div
            className={cx('h-full rounded-full transition-all', barTone)}
            style={{ width: `${String(availability.usedPercentage)}%` }}
          />
        </div>
      </div>

      <p className={cx('text-ink-muted', compact ? 'text-xs' : 'text-sm')}>
        {`Consultas que esta app ha hecho hoy: ${formatCount(availability.count)} (contador local)`}
      </p>

      <p className={cx('text-ink-muted', compact ? 'text-[11px]' : 'text-xs')}>{LIMIT_NOTE}</p>

      <p className={cx('text-ink break-words', compact ? 'text-xs' : 'text-sm')}>{wait}</p>

      {blocked ? (
        <p className={cx('text-ink-muted', compact ? 'text-[11px]' : 'text-xs')}>{blocked}</p>
      ) : null}
    </article>
  )
}

function CheckFeedback({
  checking,
  result,
}: {
  checking: boolean
  result: OverpassStatusCheckResult | null
}) {
  if (!checking && result === null) return null

  return (
    <div className="flex flex-col gap-1 text-xs">
      {checking ? (
        <p role="status" className="text-ink-muted">
          Comprobando estado de Overpass…
        </p>
      ) : null}
      {result !== null ? (
        <p
          role={checking ? undefined : 'status'}
          className="text-ink-muted tabular-nums"
        >{`Última comprobación: ${formatLocalTime(result.checkedAt, true)}`}</p>
      ) : null}
      {result !== null && !result.ok ? (
        <p role="alert" className="text-danger">
          {result.error ?? 'No se pudo comprobar el estado de Overpass.'}
        </p>
      ) : null}
      {result !== null && result.ok && result.saturated ? (
        <p className="text-danger">Overpass está saturado; sin hora conocida.</p>
      ) : null}
    </div>
  )
}

/**
 * Panel «Estado de los mapas».
 *
 * Muestra, por cada servicio gratuito, sus consultas de hoy frente al límite
 * diario de referencia de la app, su barra, el contador local de este navegador
 * y cuándo vuelve a estar disponible. La comprobación de Overpass solo se hace
 * una vez al abrir (si `autoCheck`) o al pulsar «Comprobar»; nunca en bucle.
 */
export function MapStatusPanel({
  compact = false,
  highlightService = null,
  autoCheck = true,
  className,
}: MapStatusPanelProps): ReactElement {
  const tracker = getServiceUsageTracker()
  const { now, snapshot } = useServiceStatuses()
  const [checkResult, setCheckResult] = useState<OverpassStatusCheckResult | null>(null)
  const [checking, setChecking] = useState(false)
  const mountedRef = useRef(true)
  const controllerRef = useRef<AbortController | null>(null)
  const autoCheckedRef = useRef(false)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const runCheck = useCallback(() => {
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    setChecking(true)
    void refreshOverpassStatus({ tracker, signal: controller.signal }).then((outcome) => {
      if (!mountedRef.current || controller.signal.aborted) return
      setCheckResult(outcome)
      setChecking(false)
    })
  }, [tracker])

  useEffect(() => {
    if (!autoCheck || autoCheckedRef.current) return
    autoCheckedRef.current = true
    runCheck()
  }, [autoCheck, runCheck])

  const checkButton = (
    <Button
      variant="secondary"
      onClick={runCheck}
      aria-busy={checking}
      title="Comprobar ahora el estado de Overpass"
    >
      <Icon name="refresh" size={16} />
      Comprobar
    </Button>
  )

  const cards = SERVICE_IDS.map((service) => (
    <ServiceCard
      key={service}
      availability={snapshot[service]}
      now={now}
      compact={compact}
      highlighted={highlightService === service}
    />
  ))

  if (compact) {
    return (
      <section
        aria-label="Estado de los mapas"
        className={cx(
          'border-border-subtle bg-surface flex min-w-0 flex-col gap-3 rounded-xl border p-4',
          className,
        )}
      >
        <header className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-ink text-sm font-semibold">Estado de los mapas</h2>
            <p className="text-ink-muted text-xs">
              Disponibilidad y límite diario de referencia de la app por servicio.
            </p>
          </div>
          {checkButton}
        </header>
        <CheckFeedback checking={checking} result={checkResult} />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">{cards}</div>
      </section>
    )
  }

  return (
    <div className={className}>
      <Panel
        title="Estado de los mapas"
        description="Disponibilidad de cada mapa gratuito y cuánto se ha consultado hoy. El límite diario es de referencia de la app."
        actions={checkButton}
      >
        <div className="flex min-w-0 flex-col gap-3">
          <CheckFeedback checking={checking} result={checkResult} />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">{cards}</div>
        </div>
      </Panel>
    </div>
  )
}
