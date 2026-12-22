import type { ReactNode } from 'react'

import { useAppStore } from '@/app/store'
import { Icon } from '@/components/ui/icons'
import { Badge } from '@/components/ui/primitives'
import { CONFIDENCE_CAPS, CONFIDENCE_THRESHOLDS } from '@/shared/config/geocoding'

import type { ReviewSummary } from './reviewFilters'

/**
 * Cabecera compacta de la vista de revision.
 *
 * Titulo, resumen real de la cola y estado de configuracion plegable. Las
 * acciones de la pantalla se pasan desde el panel para que solo haya una
 * primaria visible a la vez.
 */
export function ReviewSummaryBar({
  summary,
  groupLabel,
  toDecideCount,
  actions,
}: {
  summary: ReviewSummary
  /** Pill con el grupo activo y sus registros por decidir. */
  groupLabel?: string | undefined
  toDecideCount?: number | undefined
  actions?: ReactNode
}) {
  const country = useAppStore((state) => state.country)
  const useFallbackProvider = useAppStore((state) => state.useFallbackProvider)
  const retry = useAppStore((state) => state.retry)
  const ai = useAppStore((state) => state.ai)

  const providers = useFallbackProvider ? 'Nominatim + Photon' : 'Nominatim'
  const toDecide = toDecideCount ?? summary.toDecide
  const hasToDecide = toDecide > 0

  return (
    <header className="flex shrink-0 flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-ink flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Icon name="review" size={24} className="text-accent shrink-0" />
            <span>Revisión</span>
          </h1>
          {groupLabel ? (
            <div className="min-w-0 max-w-full [&>span]:min-w-0 [&>span]:max-w-full">
              <Badge tone={hasToDecide ? 'warn' : 'ok'}>
                <span aria-hidden="true">{hasToDecide ? '⚠' : '✓'}</span>
                <span className="min-w-0 truncate">{groupLabel}</span>
              </Badge>
            </div>
          ) : null}
        </div>

        <div className="text-ink-muted mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <p className="tabular-nums">
            <span className="text-ink font-medium">{summary.total.toLocaleString('es')}</span>{' '}
            registros · <span className="text-ink font-medium">{summary.groups}</span> grupos ·{' '}
            <span className="text-ink font-medium">{summary.withCoordinatesPercentage}%</span> con
            coordenadas
            {hasToDecide ? (
              <>
                {' · '}
                <span className="text-warn font-medium">
                  <span aria-hidden="true">⚠ </span>
                  {toDecide} por decidir
                </span>
              </>
            ) : (
              <>
                {' · '}
                <span className="text-ok font-medium">
                  <span aria-hidden="true">✓ </span>nada por decidir
                </span>
              </>
            )}
          </p>

          <details className="text-xs">
            <summary className="text-accent cursor-pointer rounded underline underline-offset-2">
              Ver configuración
            </summary>
            <dl className="border-border-subtle bg-surface mt-2 grid max-w-xl gap-x-6 gap-y-1 rounded-lg border p-3 shadow-sm sm:grid-cols-2">
              <Entry label="País de sesión" value={country?.name ?? 'ninguno'} />
              <Entry label="Proveedores" value={providers} />
              <Entry
                label="Umbral de aceptación"
                value={`${String(Math.round(CONFIDENCE_THRESHOLDS.accept * 100))}%`}
              />
              <Entry
                label="Umbral de revisión"
                value={`${String(Math.round(CONFIDENCE_THRESHOLDS.review * 100))}%`}
              />
              <Entry
                label="Tope por poca especificidad"
                value={`${String(Math.round(CONFIDENCE_CAPS.lowSpecificity * 100))}%`}
              />
              <Entry
                label="Tope por ambigüedad"
                value={`${String(Math.round(CONFIDENCE_CAPS.ambiguous * 100))}%`}
              />
              <Entry
                label="Porcentaje mínimo de éxito"
                value={`${String(retry.minimumSuccessPercentage)}%`}
              />
              <Entry label="Máximo de reintentos" value={String(retry.maxRetries)} />
              <Entry label="Asistente de IA" value={ai.enabled ? 'activo' : 'apagado'} />
            </dl>
          </details>
        </div>
      </div>

      {actions ? (
        <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </header>
  )
}

function Entry({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  )
}
