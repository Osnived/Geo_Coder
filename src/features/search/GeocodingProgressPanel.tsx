import type { GeocodingProgress } from '@/app/store/types'
import { Callout, Card } from '@/components/ui/primitives'
import { isRateLimitError } from '@/domain/services/serviceAvailability'
import { MapStatusPanel } from '@/features/service-status/MapStatusPanel'
import { serviceFromError } from '@/features/service-status/presentation'
import { cx } from '@/shared/cx'

import { estimateRemainingMs, formatClock, recordsPerMinute } from './timing'
import { useTicker } from './useTicker'

/**
 * Estado del procesamiento, contado como una historia y con reloj.
 *
 * No basta un girador: cuando la aplicacion decide reintentar por su cuenta,
 * quien mira la pantalla tiene que poder saber por que lo hizo, en que intento
 * va, cuanto lleva y cuanto le queda.
 */

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many
}

function Bar({ value, total, percent }: { value: number; total: number; percent: number }) {
  return (
    <div
      className="bg-surface-sunken h-3 overflow-hidden rounded-full"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={Math.max(total, 1)}
      aria-valuenow={Math.min(value, Math.max(total, 1))}
      aria-valuetext={`${String(value)} de ${String(total)} registros`}
    >
      <div
        className="bg-accent h-full rounded-full transition-all"
        style={{ width: `${String(percent)}%` }}
      />
    </div>
  )
}

/** Barra de exito: la que de verdad decide si habra reintento. */
function SuccessBar({
  percentage,
  minimum,
  idle,
}: {
  percentage: number
  minimum: number
  idle: boolean
}) {
  const reached = percentage >= minimum

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
        <span className="text-ink-muted">
          Éxito {idle ? '—' : `${String(percentage)}%`} / mínimo {String(minimum)}%
        </span>
        <span
          className={cx('font-medium', idle ? 'text-ink-muted' : reached ? 'text-ok' : 'text-warn')}
        >
          <span aria-hidden="true">{idle ? '○' : reached ? '✓' : '⚠'}</span>{' '}
          {idle ? 'Sin datos todavía' : reached ? 'Alcanza el mínimo' : 'Por debajo del mínimo'}
        </span>
      </div>
      <div className="bg-surface-sunken relative h-2 overflow-hidden rounded-full">
        <div
          className={cx(
            'h-full rounded-full transition-all',
            idle ? 'bg-ink-faint' : reached ? 'bg-ok' : 'bg-warn',
          )}
          style={{ width: `${String(Math.min(100, idle ? 0 : percentage))}%` }}
        />
        {/* Marca del minimo configurado, para ver de un golpe cuanto falta. */}
        <span
          aria-hidden="true"
          className="bg-ink/50 absolute inset-y-0 w-0.5"
          style={{ left: `${String(Math.min(100, minimum))}%` }}
        />
      </div>
    </div>
  )
}

/** Un dato del reloj: etiqueta arriba, cifra grande abajo. */
function Metric({
  label,
  value,
  hint,
  mono = false,
  tone = 'plain',
}: {
  label: string
  value: string
  hint?: string | undefined
  mono?: boolean
  tone?: 'plain' | 'muted' | 'ok' | 'warn'
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-ink-muted text-xs font-medium">{label}</span>
      <span
        className={cx(
          'text-lg leading-tight font-semibold tabular-nums',
          mono && 'font-mono',
          tone === 'muted' && 'text-ink-muted',
          tone === 'ok' && 'text-ok',
          tone === 'warn' && 'text-warn',
        )}
      >
        {value}
      </span>
      {hint ? <span className="text-ink-muted text-[11px]">{hint}</span> : null}
    </div>
  )
}

const STOP_MESSAGES = {
  'threshold-met': 'Se alcanzó el porcentaje mínimo.',
  'no-retries-left': 'Se alcanzó el máximo de reintentos.',
  'nothing-to-retry':
    'No queda nada que reintentar: los registros que faltan ya tienen un candidato y necesitan una decisión humana.',
} as const

export function GeocodingProgressPanel({
  progress,
  minimumSuccessPercentage,
  currentRecordName,
  idleTotal,
}: {
  progress: GeocodingProgress
  minimumSuccessPercentage: number
  /** Nombre del registro que se esta consultando, si hay alguno. */
  currentRecordName?: string | undefined
  /** Registros listos para geocodificar cuando todavia no ha empezado nada. */
  idleTotal?: number | undefined
}) {
  // El reloj solo avanza mientras hay algo en marcha.
  const now = useTicker(progress.isRunning)

  const idle = progress.phase === 'idle' && progress.rounds.length === 0
  const isRetry = progress.attempt > 0
  const lastRound = progress.rounds[progress.rounds.length - 1]

  /** Al terminar, el cronometro se congela en `finishedAt`. */
  const reference = progress.finishedAt ?? now
  const totalElapsed = progress.startedAt === null ? 0 : reference - progress.startedAt
  const roundElapsed = progress.roundStartedAt === null ? 0 : reference - progress.roundStartedAt

  const remaining = progress.isRunning
    ? estimateRemainingMs({
        processed: progress.processed,
        total: progress.total,
        elapsedMs: roundElapsed,
      })
    : null

  const rate = recordsPerMinute(progress.processed, roundElapsed)

  const displayedTotal = idle ? (idleTotal ?? progress.total) : progress.total
  const progressPercent =
    displayedTotal === 0
      ? 0
      : Math.min(100, Math.round((progress.processed / displayedTotal) * 100))

  const reached = progress.percentage >= minimumSuccessPercentage

  const headline = progress.isRunning
    ? isRetry
      ? `Reintentando… intento ${String(progress.attempt)} de ${String(progress.maxRetries)}`
      : 'Procesando registros…'
    : progress.phase === 'cancelled'
      ? 'Procesamiento detenido'
      : progress.phase === 'error'
        ? 'Procesamiento interrumpido'
        : progress.phase === 'idle'
          ? displayedTotal > 0
            ? `En espera · Geocodificar ${String(displayedTotal)} ${plural(displayedTotal, 'pendiente', 'pendientes')}`
            : 'En espera'
          : 'Procesamiento terminado'

  return (
    <Card className="flex shrink-0 flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-ink text-sm font-medium">{headline}</h2>
        <p className="text-ink-muted text-xs tabular-nums">
          {progress.processed} / {displayedTotal} en esta vuelta
        </p>
      </div>

      <Bar value={progress.processed} total={displayedTotal} percent={progressPercent} />

      {/* Que se esta consultando ahora y desde cuando. */}
      {progress.isRunning && currentRecordName !== undefined ? (
        <p className="text-ink-muted flex flex-wrap items-baseline gap-x-2 text-xs">
          <span aria-hidden="true">◌</span>
          <span>Consultando</span>
          <span className="text-ink min-w-0 max-w-full truncate font-medium">
            {currentRecordName}
          </span>
          {progress.currentRecordStartedAt === null ? null : (
            <span
              className={cx(
                'font-mono tabular-nums',
                // Un registro que pasa de 15 s probablemente esta reintentando
                // contra el proveedor: conviene que se vea.
                reference - progress.currentRecordStartedAt > 15_000 && 'text-warn font-medium',
              )}
            >
              {formatClock(reference - progress.currentRecordStartedAt)}
            </span>
          )}
        </p>
      ) : null}

      {/*
        El reloj. `aria-live="off"` a proposito: un cronometro que se anuncia
        cada segundo hace inusable un lector de pantalla. Lo que si se anuncia
        es el cambio de fase y el resultado, mas abajo.
      */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4" aria-live="off">
        <Metric
          label="Progreso"
          value={`${String(progress.processed)} / ${String(displayedTotal)}`}
          hint={`${String(progressPercent)}%`}
        />
        <Metric
          label="Porcentaje de éxito"
          value={idle ? '—' : `${reached ? '✓' : '⚠'} ${String(progress.percentage)}%`}
          hint={`mínimo ${String(minimumSuccessPercentage)}%`}
          tone={idle ? 'muted' : reached ? 'ok' : 'warn'}
        />
        <Metric
          label="Tiempo transcurrido"
          value={formatClock(roundElapsed)}
          hint={isRetry ? 'Esta vuelta' : 'Total'}
          mono
        />
        <Metric
          label="Tiempo restante est."
          value={remaining === null ? '—' : `~${formatClock(remaining)}`}
          hint={
            progress.isRunning
              ? remaining === null
                ? 'midiendo el ritmo…'
                : 'estimado'
              : 'sin estimación'
          }
          mono
          tone="muted"
        />
      </div>

      <div className="text-ink-muted flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
        {/* Sin al menos 2 s de vuelta el ritmo no dice nada: se omite el dato. */}
        {rate === null ? null : (
          <span>
            Ritmo:{' '}
            <span className="text-ink font-medium">{String(rate)} registros/min</span>
          </span>
        )}
        <span>
          Total acumulado:{' '}
          <span className="text-ink font-mono font-medium">{formatClock(totalElapsed)}</span>
        </span>
        {isRetry ? (
          <span>
            Intento{' '}
            <span className="text-ink font-medium">
              {String(progress.attempt)} de {String(progress.maxRetries)}
            </span>
          </span>
        ) : null}
      </div>

      <SuccessBar percentage={progress.percentage} minimum={minimumSuccessPercentage} idle={idle} />

      {/* Historial: una linea por vuelta, para poder comparar. */}
      {progress.rounds.length > 0 ? (
        <details className="text-xs">
          <summary className="text-ink-muted cursor-pointer font-medium">
            Historial de vueltas ({String(progress.rounds.length)})
          </summary>
          <ol className="mt-2 flex flex-col gap-1">
            {progress.rounds.map((round) => (
              <li key={round.attempt} className="flex flex-wrap gap-x-2 tabular-nums">
                <span className="text-ink font-medium">
                  {round.attempt === 0 ? 'Pasada inicial' : `Reintento ${String(round.attempt)}`}
                </span>
                <span>
                  {round.success} / {round.total}{' '}
                  {plural(round.total, 'confirmado', 'confirmados')}
                </span>
                <span>· {round.percentage}%</span>
                <span>· {formatClock(round.durationMs)}</span>
              </li>
            ))}
          </ol>
        </details>
      ) : null}

      {/* Por que se reintenta, dicho en el momento en que ocurre. */}
      {progress.isRunning && isRetry && lastRound ? (
        <Callout tone="warn">
          El resultado {lastRound.percentage}% quedó por debajo del mínimo configurado (
          {minimumSuccessPercentage}%). Se están reintentando solo los registros sin resultado.
        </Callout>
      ) : null}

      {!progress.isRunning && progress.stopReason ? (
        <Callout tone={progress.phase === 'completed' ? 'ok' : 'warn'}>
          Resultado final: <strong>{progress.percentage}%</strong> en {formatClock(totalElapsed)}.{' '}
          {STOP_MESSAGES[progress.stopReason]}
        </Callout>
      ) : null}

      {!progress.isRunning && progress.phase === 'cancelled' ? (
        <Callout tone="warn">
          Se detuvo a mitad, tras {formatClock(totalElapsed)}. Lo ya procesado se conserva; puedes
          volver a lanzarlo.
        </Callout>
      ) : null}

      {progress.lastError ? (
        <div className="flex flex-col gap-3">
          <Callout tone="danger">Último error del proveedor: {progress.lastError}</Callout>
          {isRateLimitError(progress.lastError) ? (
            <MapStatusPanel compact highlightService={serviceFromError(progress.lastError)} />
          ) : null}
        </div>
      ) : null}
    </Card>
  )
}
