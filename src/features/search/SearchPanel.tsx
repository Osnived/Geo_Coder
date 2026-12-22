import { useMemo, useState } from 'react'

import { useNavigation } from '@/app/navigationContext'
import { getCache, getCacheStats, useAppStore } from '@/app/store'
import type { GeocodingProgress } from '@/app/store/types'
import { Icon, type IconName } from '@/components/ui/icons'
import { Badge, Button, Callout, Card, EmptyState, PageHeader } from '@/components/ui/primitives'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { describeBatch } from '@/domain/models/batch'
import type { EstablishmentRecord } from '@/domain/models/record'
import { buildQueries } from '@/domain/services/queryBuilder'
import { selectRetryTargets, summarizeAttempt } from '@/domain/services/retryPolicy'
import { cx } from '@/shared/cx'

import { ScoreBreakdown } from '@/features/results/ScoreBreakdown'
import { formatCount } from '@/features/service-status/presentation'
import { useServiceStatuses } from '@/features/service-status/useServiceStatus'

import { GeocodingProgressPanel } from './GeocodingProgressPanel'
import { QueryPreview } from './QueryPreview'
import { formatApprox } from './timing'

/** Como se llama un registro en pantalla, con respaldos por si falta el nombre. */
function recordName(record: EstablishmentRecord): string {
  return (
    record.fields.location_name ||
    record.fields.client ||
    record.fields.address ||
    '(registro sin nombre)'
  )
}

function recordAddress(record: EstablishmentRecord): string {
  const parts = [record.fields.address, record.fields.city, record.fields.region].filter(
    (part) => part.trim() !== '',
  )
  return parts.length > 0 ? parts.join(' · ') : 'Sin dirección'
}

/** Motivo legible cuando un registro aun no tiene coordenadas. */
function noResultReason(record: EstablishmentRecord): string {
  const failure = [...(record.attempts ?? [])]
    .reverse()
    .find((attempt) => attempt.error !== null)?.error
  if (failure) {
    const code = failure.reference ?? failure.code
    return code ? `${code}: ${failure.message}` : failure.message
  }
  if (record.status === 'PENDING') return 'Sin procesar todavía'
  if (record.status === 'SEARCHING') return 'Buscando…'
  if (record.status === 'NOT_FOUND') return 'Sin coincidencias'
  if (record.status === 'ERROR') return 'Error en la consulta'
  return 'Sin resultado'
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many
}

type BadgeTone = 'neutral' | 'accent' | 'ok' | 'warn' | 'danger' | 'info'

function processBadge(
  geocoding: GeocodingProgress,
  pendingCount: number,
): { label: string; tone: BadgeTone; icon: IconName } {
  if (geocoding.isRunning) {
    return { label: 'En curso', tone: 'info', icon: 'clock' }
  }
  if (geocoding.phase === 'completed') {
    return { label: 'Completado', tone: 'ok', icon: 'checkCircle' }
  }
  if (geocoding.phase === 'partial') {
    return { label: 'Parcial', tone: 'warn', icon: 'alertCircle' }
  }
  if (geocoding.phase === 'cancelled') {
    return { label: 'Detenido', tone: 'warn', icon: 'alertCircle' }
  }
  if (geocoding.phase === 'error') {
    return { label: 'Error', tone: 'danger', icon: 'xCircle' }
  }
  return {
    label: pendingCount > 0 ? 'En espera' : 'Sin pendientes',
    tone: 'neutral',
    icon: 'clock',
  }
}

/** Plan de busqueda y ejecucion de la geocodificacion. */
export function SearchPanel() {
  const records = useAppStore((state) => state.records)
  const batches = useAppStore((state) => state.batches)
  const country = useAppStore((state) => state.country)
  const geocoding = useAppStore((state) => state.geocoding)
  const retry = useAppStore((state) => state.retry)
  const runGeocoding = useAppStore((state) => state.runGeocoding)
  const cancelGeocoding = useAppStore((state) => state.cancelGeocoding)
  const useFallbackProvider = useAppStore((state) => state.useFallbackProvider)
  const setUseFallbackProvider = useAppStore((state) => state.setUseFallbackProvider)
  const { go } = useNavigation()
  const { snapshot: serviceStatus } = useServiceStatuses()
  const nominatimRemaining = serviceStatus.nominatim.remaining

  const plan = useMemo(
    () =>
      records.map((record) => ({
        record,
        queries: buildQueries(record, { sessionCountry: country }),
      })),
    [records, country],
  )

  const [cacheCleared, setCacheCleared] = useState(false)
  const cacheStats = getCacheStats()
  const searchable = plan.filter((entry) => entry.queries.length > 0).length
  const pending = records.filter(
    (record) => record.status === 'PENDING' || record.status === 'ERROR',
  )
  const retryable = useMemo(() => selectRetryTargets(records), [records])

  /** Nombre del registro en curso, para que el reloj diga de que habla. */
  const currentRecordName = useMemo(() => {
    const id = geocoding.currentRecordId
    if (id === null) return null
    const record = records.find((entry) => entry.id === id)
    return record ? recordName(record) : null
  }, [geocoding.currentRecordId, records])
  const overall = useMemo(() => summarizeAttempt(records), [records])

  /**
   * Grupo del que salen todos los registros, si de verdad es uno solo y existe.
   * Se deriva de los registros reales, no del filtro: el texto debe describir
   * exactamente lo que se procesa.
   */
  const singleBatch = useMemo(() => {
    const first = records[0]
    if (!first) return null
    if (!records.every((record) => record.batchId === first.batchId)) return null
    return batches.find((batch) => batch.id === first.batchId) ?? null
  }, [records, batches])
  // Nominatim admite 1 peticion por segundo y se prueban varias estrategias.
  const estimatedSeconds = pending.length * 2
  const pendingExceedsToday = pending.length > 0 && pending.length > nominatimRemaining
  const pendingLabel =
    pending.length === 1 ? '1 registro pendiente' : `${String(pending.length)} registros pendientes`
  const remainingLabel =
    nominatimRemaining === 1
      ? 'queda 1 consulta'
      : `quedan ${formatCount(nominatimRemaining)} consultas`

  if (records.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-6">
        <PageHeader
          title="Procesamiento"
          subtitle="Busca coordenadas en OpenStreetMap de tus registros y reintenta lo que falle"
        />
        <Card className="flex flex-col items-center gap-4 py-8">
          <div className="w-full max-w-xl">
            <EmptyState
              title="Todavía no hay registros"
              hint="Carga un Excel o escribe uno a mano en la sección Datos."
            />
          </div>
          <Button
            variant="primary"
            onClick={() => {
              go('data')
            }}
          >
            <Icon name="data" size={16} />
            Ir a Datos
          </Button>
        </Card>
      </div>
    )
  }

  const badge = processBadge(geocoding, pending.length)
  const recordCountLabel = `${String(records.length)} ${plural(records.length, 'registro', 'registros')}`
  const confirmedLabel = `${String(overall.success)} ${plural(overall.success, 'confirmado', 'confirmados')}`
  const figures = `${recordCountLabel} · ${confirmedLabel} (${String(overall.percentage)} %)`
  const subtitle = singleBatch
    ? `Buscando coordenadas en OpenStreetMap del grupo «${describeBatch(singleBatch)}» · ${figures}`
    : `Buscando coordenadas en OpenStreetMap de ${figures}`

  const idleTotal = pending.length > 0 ? pending.length : retryable.length

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 lg:gap-5">
      <PageHeader
        title="Procesamiento"
        subtitle={subtitle}
        actions={
          <>
            <Badge tone={badge.tone}>
              <Icon name={badge.icon} size={14} />
              {badge.label}
            </Badge>
            {geocoding.isRunning ? (
              <Button variant="danger" onClick={cancelGeocoding}>
                <Icon name="x" size={16} />
                Detener proceso
              </Button>
            ) : pending.length > 0 ? (
              <Button
                variant="primary"
                onClick={() => void runGeocoding()}
                title={`Geocodificar ${String(pending.length)} ${plural(pending.length, 'pendiente', 'pendientes')}`}
              >
                <Icon name="play" size={16} />
                Iniciar procesamiento
              </Button>
            ) : retryable.length > 0 ? (
              <Button
                onClick={() => void runGeocoding(retryable.map((record) => record.id))}
                title="Vuelve a intentar los que no obtuvieron resultado"
              >
                <Icon name="refresh" size={16} />
                Reintentar {retryable.length} sin resultado
              </Button>
            ) : null}
          </>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col gap-4 lg:overflow-hidden">
        <div className="flex shrink-0 flex-col gap-3">
          {pendingExceedsToday ? (
            <Callout tone="warn">
              {`Tienes ${pendingLabel} y solo ${remainingLabel} hoy a Nominatim (límite de referencia de la app). No cabrán todos hoy; el resto quedará para mañana.`}
            </Callout>
          ) : null}

          <GeocodingProgressPanel
            progress={geocoding}
            minimumSuccessPercentage={retry.minimumSuccessPercentage}
            idleTotal={idleTotal}
            {...(currentRecordName === null ? {} : { currentRecordName })}
          />

          {geocoding.phase === 'idle' && pending.length > 0 ? (
            <Callout tone="accent">
              Se usa Nominatim (OpenStreetMap), que admite <strong>1 consulta por segundo</strong>.{' '}
              {pending.length === 1
                ? 'El 1 registro pendiente tardará'
                : `Los ${String(pending.length)} registros pendientes tardarán`}{' '}
              del orden de {formatApprox(estimatedSeconds * 1000)}. Si el éxito queda por debajo del{' '}
              {String(retry.minimumSuccessPercentage)}%, se reintentarán los fallidos hasta{' '}
              {String(retry.maxRetries)} {plural(retry.maxRetries, 'vez', 'veces')} más. Se puede
              detener y volver a lanzar.
            </Callout>
          ) : null}

          {searchable < records.length ? (
            <Callout tone="warn">
              {String(records.length - searchable)} de {String(records.length)}{' '}
              {plural(records.length, 'registro no tiene', 'registros no tienen')} datos suficientes
              para buscarse. Complétalos desde la sección Datos.
            </Callout>
          ) : null}

          <details className="border-border-subtle bg-surface rounded-xl border px-4 py-3">
            <summary className="text-ink-muted flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
              Opciones de procesamiento y caché
              <Icon name="chevronDown" size={16} />
            </summary>
            <div className="mt-3 flex flex-col gap-3">
              <label className="flex max-w-xl items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={useFallbackProvider}
                  onChange={(event) => {
                    setUseFallbackProvider(event.target.checked)
                  }}
                />
                <span>
                  Usar Photon como respaldo
                  <span className="text-ink-muted block text-xs">
                    Se consulta solo si Nominatim no encuentra nada suficientemente bueno. Encuentra
                    más locales por nombre, pero duplica el tiempo de los registros difíciles.
                  </span>
                </span>
              </label>

              <div className="text-ink-muted flex flex-wrap items-center gap-2 text-xs">
                <span>
                  Caché: {cacheStats.hits} {plural(cacheStats.hits, 'acierto', 'aciertos')},{' '}
                  {cacheStats.misses}{' '}
                  {plural(cacheStats.misses, 'consulta real', 'consultas reales')}
                </span>
                <button
                  type="button"
                  className="text-accent rounded underline underline-offset-2"
                  onClick={() => {
                    void getCache()
                      .clear()
                      .then(() => {
                        setCacheCleared(true)
                      })
                  }}
                >
                  Vaciar caché
                </button>
                {cacheCleared ? (
                  <span role="status" className="text-ok">
                    Caché vaciada.
                  </span>
                ) : null}
              </div>
            </div>
          </details>
        </div>

        <Card className="flex min-h-0 flex-1 flex-col gap-3">
          <div className="shrink-0">
            <h2 className="text-ink text-base font-semibold">Consultas recientes</h2>
            <p className="text-ink-muted mt-0.5 text-sm">
              Cada registro con su estado, resultado y plan de búsqueda. Despliega uno para ver el
              detalle.
            </p>
          </div>

          <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
            <ul className="flex flex-col gap-2">
              {plan.map(({ record, queries }) => {
                const reason = record.result ? '' : noResultReason(record)
                return (
                  <li key={record.id}>
                    <details
                      className="group border-border-subtle bg-surface rounded-lg border"
                      open={records.length <= 10}
                    >
                      <summary className="hover:bg-surface-muted flex cursor-pointer list-none flex-wrap items-start gap-x-3 gap-y-2 rounded-lg px-3 py-2.5 transition-colors [&::-webkit-details-marker]:hidden">
                        <span className="flex min-w-0 flex-[1_1_14rem] items-start gap-2.5">
                          <span className="mt-0.5 shrink-0">
                            <StatusBadge
                              status={record.status}
                              {...(record.result ? { confidence: record.result.confidence } : {})}
                            />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span
                              className="text-ink block truncate text-sm font-medium"
                              title={recordName(record)}
                            >
                              {recordName(record)}
                            </span>
                            <span
                              className="text-ink-muted block truncate text-xs"
                              title={recordAddress(record)}
                            >
                              {recordAddress(record)}
                            </span>
                          </span>
                        </span>

                        <span className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 sm:pl-2">
                          {record.result ? (
                            <>
                              <span className="text-ink-muted font-mono text-xs tabular-nums">
                                {record.result.latitude.toFixed(5)},{' '}
                                {record.result.longitude.toFixed(5)}
                              </span>
                              <Badge tone="neutral">{record.result.provider}</Badge>
                              <span className="text-ink-muted text-xs tabular-nums">
                                {Math.round(record.result.confidence * 100)}%
                              </span>
                            </>
                          ) : (
                            <span
                              className={cx(
                                'max-w-64 truncate text-xs',
                                record.status === 'ERROR' || record.status === 'NOT_FOUND'
                                  ? 'text-danger'
                                  : 'text-ink-muted',
                              )}
                              title={reason}
                            >
                              {reason}
                            </span>
                          )}
                          <Icon
                            name="chevronDown"
                            size={16}
                            className="text-ink-muted transition-transform group-open:rotate-180"
                          />
                        </span>
                      </summary>

                      <div className="border-border-subtle flex flex-col gap-3 border-t px-3 py-3">
                        <div className="flex flex-col gap-1.5">
                          <h3 className="text-ink text-xs font-semibold">Plan de consultas</h3>
                          <QueryPreview queries={queries} />
                          {queries.length > 0 ? (
                            <div className="mt-1">
                              <Button
                                disabled={geocoding.isRunning}
                                onClick={() => void runGeocoding([record.id])}
                              >
                                <Icon name="refresh" size={16} />
                                Volver a buscar este registro
                              </Button>
                            </div>
                          ) : null}
                        </div>

                        {record.result ? (
                          <div className="border-border-subtle text-ink-muted flex flex-col gap-2 border-t pt-3 text-xs">
                            <p className="text-ink">
                              <strong>Encontrado:</strong>{' '}
                              {record.result.matchedName || '(sin nombre)'} —{' '}
                              {record.result.matchedAddress}
                            </p>
                            <p>
                              Proveedor:{' '}
                              <span className="text-ink font-medium">{record.result.provider}</span>{' '}
                              · Confianza:{' '}
                              <span className="text-ink font-medium tabular-nums">
                                {Math.round(record.result.confidence * 100)}%
                              </span>
                            </p>
                            <p>
                              Consulta que funcionó:{' '}
                              <code className="text-ink font-mono break-words">
                                {record.result.queryUsed}
                              </code>
                            </p>
                            {record.result.notes.length > 0 ? (
                              <ul className="text-warn list-inside list-disc">
                                {record.result.notes.map((note) => (
                                  <li key={note}>{note}</li>
                                ))}
                              </ul>
                            ) : null}
                            <div>
                              <p className="text-ink mb-1 font-medium">Por qué este score</p>
                              <ScoreBreakdown
                                signals={record.result.candidates[0]?.signals ?? {}}
                              />
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </details>
                  </li>
                )
              })}
            </ul>
          </div>
        </Card>
      </div>
    </div>
  )
}
