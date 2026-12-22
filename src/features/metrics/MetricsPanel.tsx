import { useMemo } from 'react'

import { useNavigation } from '@/app/navigationContext'
import { useAppStore } from '@/app/store'
import { Icon, type IconName } from '@/components/ui/icons'
import { Badge, Button, Card, EmptyState, PageHeader, Panel } from '@/components/ui/primitives'
import {
  computeMetrics,
  extractErrorReference,
  type BatchOutcomeStatus,
  type ErrorGroup,
  type GroupMetrics,
  type Metrics,
  type SemanticStatusGroup,
} from '@/domain/services/metrics'
import { MapStatusPanel } from '@/features/service-status/MapStatusPanel'
import { cx } from '@/shared/cx'

const SUBTITLE = 'Resumen general de tus locales cargados y su estado actual'

function formatCount(value: number): string {
  return String(Math.trunc(value)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

function formatPercent(value: number): string {
  return value.toFixed(1).replace('.', ',')
}

type KpiTone = 'ok' | 'warn' | 'danger'

const KPI_TONE_STYLES: Record<KpiTone, string> = {
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
}

function KpiCard({
  label,
  value,
  detail,
  symbol,
  tone,
}: {
  label: string
  value: string
  detail?: string
  symbol?: string
  tone?: KpiTone
}) {
  return (
    <Card className="flex flex-col gap-3">
      <p className="text-ink-muted text-sm">{label}</p>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-ink text-3xl font-bold tabular-nums">{value}</p>
        {symbol && tone ? (
          <span
            aria-hidden="true"
            className={cx(
              'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
              KPI_TONE_STYLES[tone],
            )}
          >
            {symbol}
          </span>
        ) : null}
      </div>
      {detail ? <p className="text-ink-muted text-xs tabular-nums">{detail}</p> : null}
    </Card>
  )
}

const DISTRIBUTION_STYLES: Record<SemanticStatusGroup, { bar: string; text: string }> = {
  confirmed: { bar: 'bg-ok', text: 'text-ok' },
  review: { bar: 'bg-warn', text: 'text-warn' },
  notFound: { bar: 'bg-danger', text: 'text-danger' },
  inProgress: { bar: 'bg-info', text: 'text-info' },
}

function DistributionPanel({ metrics }: { metrics: Metrics }) {
  const summary = metrics.distribution
    .map(
      (entry) =>
        `${entry.label}: ${formatCount(entry.count)} (${formatPercent(entry.percentage)} %)`,
    )
    .join('; ')

  return (
    <Panel title="Distribución por estado">
      <div className="flex flex-col gap-5">
        <div
          role="img"
          aria-label={`Distribución por estado: ${summary}`}
          className="bg-surface-sunken flex h-3 w-full overflow-hidden rounded-full"
        >
          {metrics.distribution.map((entry) => (
            <div
              key={entry.key}
              className={cx('h-full', DISTRIBUTION_STYLES[entry.key].bar)}
              style={{ width: `${(entry.count / metrics.totalRecords) * 100}%` }}
            />
          ))}
        </div>

        <ul className="flex flex-col gap-2.5 text-sm">
          {metrics.distribution.map((entry) => {
            const styles = DISTRIBUTION_STYLES[entry.key]
            return (
              <li key={entry.key} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span
                  aria-hidden="true"
                  className={cx('h-2.5 w-2.5 shrink-0 rounded-full', styles.bar)}
                />
                <span
                  aria-hidden="true"
                  className={cx('w-4 shrink-0 text-center font-semibold', styles.text)}
                >
                  {entry.symbol}
                </span>
                <span className="text-ink min-w-0">{entry.label}</span>
                <span className="text-ink-muted ml-auto shrink-0 tabular-nums">
                  {formatCount(entry.count)} ({formatPercent(entry.percentage)} %)
                </span>
              </li>
            )
          })}
        </ul>
      </div>
    </Panel>
  )
}

function ErrorsPanel({ errors }: { errors: readonly ErrorGroup[] }) {
  return (
    <Panel title="Errores recientes por código">
      {errors.length === 0 ? (
        <p className="text-ink-muted text-sm">
          No hay errores recientes registrados. Los fallos de búsqueda aparecerán aquí agrupados por
          su código.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Errores recientes agrupados por código</caption>
            <thead>
              <tr className="text-ink-muted text-left text-xs">
                <th scope="col" className="pb-2 pr-3 font-medium">
                  Código
                </th>
                <th scope="col" className="pb-2 pr-3 font-medium">
                  Descripción
                </th>
                <th scope="col" className="pb-2 text-right font-medium">
                  Conteo
                </th>
              </tr>
            </thead>
            <tbody>
              {errors.map((error) => (
                <tr key={error.code} className="border-border-subtle border-t">
                  <td className="py-3 pr-3 align-top">
                    <span className="bg-surface-sunken text-ink rounded-full px-2.5 py-1 font-mono text-xs whitespace-nowrap">
                      {error.code}
                    </span>
                  </td>
                  <td className="text-ink-muted py-3 pr-3 align-top">{error.description}</td>
                  <td className="text-ink py-3 text-right align-top font-semibold tabular-nums">
                    {formatCount(error.count)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}

const BATCH_STATUS_PRESENTATION: Record<
  BatchOutcomeStatus,
  { tone: 'neutral' | 'ok' | 'warn' | 'info'; icon: IconName }
> = {
  ready: { tone: 'ok', icon: 'checkCircle' },
  pending: { tone: 'info', icon: 'clock' },
  review: { tone: 'warn', icon: 'alertCircle' },
  empty: { tone: 'neutral', icon: 'file' },
}

function BatchStatusBadge({ status, label }: { status: BatchOutcomeStatus; label: string }) {
  const presentation = BATCH_STATUS_PRESENTATION[status]
  return (
    <Badge tone={presentation.tone}>
      <Icon name={presentation.icon} size={14} />
      {label}
    </Badge>
  )
}

function GroupsPanel({ groups }: { groups: readonly GroupMetrics[] }) {
  return (
    <Panel
      title="Resultado por grupo"
      description="Avance de cada grupo según el estado real de sus registros."
    >
      {groups.length === 0 ? (
        <EmptyState
          title="No hay grupos con registros"
          hint="Cuando cargues datos o añadas locales, cada grupo aparecerá aquí con su avance."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <caption className="sr-only">Resultado por grupo</caption>
            <thead>
              <tr className="text-ink-muted border-border-subtle border-b text-left text-xs">
                <th scope="col" className="pb-2 pr-4 font-medium">
                  Grupo
                </th>
                <th scope="col" className="pb-2 pr-4 text-right font-medium">
                  Registros
                </th>
                <th scope="col" className="pb-2 pr-4 text-right font-medium">
                  Confirmados
                </th>
                <th scope="col" className="pb-2 pr-4 text-right font-medium">
                  Con coordenadas
                </th>
                <th scope="col" className="pb-2 pr-4 text-right font-medium">
                  Pendientes
                </th>
                <th scope="col" className="pb-2 font-medium">
                  Estado
                </th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <tr key={group.batchId} className="border-border-subtle border-b last:border-0">
                  <th scope="row" className="text-ink py-3 pr-4 text-left font-medium">
                    {group.name}
                  </th>
                  <td className="text-ink py-3 pr-4 text-right tabular-nums">
                    {formatCount(group.total)}
                  </td>
                  <td className="text-ink py-3 pr-4 text-right tabular-nums">
                    {formatCount(group.confirmed)}{' '}
                    <span className="text-ink-muted font-normal">
                      ({formatPercent(group.confirmedPercentage)} %)
                    </span>
                  </td>
                  <td className="text-ink py-3 pr-4 text-right tabular-nums">
                    {formatCount(group.withCoordinates)}{' '}
                    <span className="text-ink-muted font-normal">
                      ({formatPercent(group.withCoordinatesPercentage)} %)
                    </span>
                  </td>
                  <td className="text-ink py-3 pr-4 text-right tabular-nums">
                    {formatCount(group.pending)}
                  </td>
                  <td className="py-3">
                    <BatchStatusBadge status={group.status} label={group.statusLabel} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}

export function MetricsPanel() {
  const records = useAppStore((state) => state.records)
  const batches = useAppStore((state) => state.batches)
  const lastError = useAppStore((state) => state.geocoding.lastError)
  const discoveryError = useAppStore((state) => state.discoveryError)
  const discoveryStatus = useAppStore((state) => state.discoveryStatus)
  const { go } = useNavigation()

  const recentFailure = useMemo(() => {
    const message =
      discoveryStatus === 'error' && discoveryError !== null
        ? discoveryError
        : (lastError ?? discoveryError)
    if (!message) return null
    return { code: extractErrorReference(message), message }
  }, [discoveryError, discoveryStatus, lastError])

  const metrics = useMemo(
    () => computeMetrics({ records, batches, recentFailure }),
    [batches, recentFailure, records],
  )

  if (metrics.totalRecords === 0) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Métricas" subtitle={SUBTITLE} />
        <Card className="flex flex-col items-center gap-3 py-16 text-center">
          <span
            aria-hidden="true"
            className="bg-accent-soft text-accent inline-flex h-12 w-12 items-center justify-center rounded-full"
          >
            <Icon name="metrics" size={24} />
          </span>
          <h2 className="text-ink text-lg font-semibold">Todavía no hay locales cargados</h2>
          <p className="text-ink-muted max-w-md text-sm">
            Carga un archivo Excel o CSV, o añade locales a mano desde Datos. Cuando tengas
            registros, aquí verás su estado y los errores recientes.
          </p>
          <Button
            variant="primary"
            className="mt-2"
            onClick={() => {
              go('data')
            }}
          >
            <Icon name="plus" size={16} />
            Cargar datos
          </Button>
        </Card>
        <MapStatusPanel />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Métricas"
        subtitle={SUBTITLE}
        actions={
          <Button
            variant="primary"
            onClick={() => {
              go('data')
            }}
          >
            <Icon name="plus" size={16} />
            Cargar datos
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard label="Registros cargados" value={formatCount(metrics.totalRecords)} />
        <KpiCard
          label="Confirmados"
          value={formatCount(metrics.confirmed)}
          detail={`${formatPercent(metrics.confirmedPercentage)} %`}
          symbol="✓"
          tone="ok"
        />
        <KpiCard
          label="Con coordenadas"
          value={formatCount(metrics.withCoordinates)}
          detail={`${formatPercent(metrics.withCoordinatesPercentage)} %`}
          symbol="⌖"
          tone="ok"
        />
        <KpiCard
          label="Dudosos por revisar"
          value={formatCount(metrics.pendingReview)}
          detail="Sin contar no encontrados"
          symbol="!"
          tone="warn"
        />
        <KpiCard
          label="No encontrados"
          value={formatCount(metrics.notFound)}
          symbol="✕"
          tone="danger"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <DistributionPanel metrics={metrics} />
        </div>
        <div className="lg:col-span-5">
          <ErrorsPanel errors={metrics.errors} />
        </div>
      </div>

      <GroupsPanel groups={metrics.groups} />

      <MapStatusPanel />
    </div>
  )
}
