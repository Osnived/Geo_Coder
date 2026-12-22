import { useMemo } from 'react'

import { useNavigation } from '@/app/navigationContext'
import { useAppStore } from '@/app/store'
import { Icon, type IconName } from '@/components/ui/icons'
import { EmptyState } from '@/components/ui/primitives'
import { StatusBadge } from '@/components/ui/StatusBadge'
import {
  batchTypeLabel,
  describeBatch,
  formatTimestamp,
  summarizeBatches,
} from '@/domain/models/batch'
import type { EstablishmentRecord, RecordSource } from '@/domain/models/record'
import type { RecordStatus } from '@/domain/models/status'
import { cx } from '@/shared/cx'

/**
 * Grupos de registros ingresados: de donde y cuando entro cada conjunto.
 *
 * Es la respuesta a "que he metido hasta ahora". Vive dentro de la vista Datos,
 * debajo de la tarjeta de carga, para que lo que se acaba de cargar aparezca
 * sin cambiar de pantalla.
 */

/** Reparto de estados de un grupo, para saber que le falta sin abrir la tabla. */
interface Progress {
  readonly total: number
  readonly resolved: number
  readonly pending: number
  readonly review: number
  readonly failed: number
}

function progressOf(records: readonly EstablishmentRecord[]): Progress {
  const count = (statuses: readonly RecordStatus[]) =>
    records.filter((record) => statuses.includes(record.status)).length

  return {
    total: records.length,
    resolved: count(['FOUND', 'MANUALLY_VERIFIED']),
    pending: count(['PENDING', 'SEARCHING']),
    review: count(['LOW_CONFIDENCE', 'NEEDS_REVIEW']),
    failed: count(['NOT_FOUND', 'ERROR']),
  }
}

/** Estado representativo del grupo, para la etiqueta con simbolo. */
function headlineStatus(progress: Progress): RecordStatus {
  if (progress.total === 0) return 'PENDING'
  if (progress.pending > 0) return 'PENDING'
  if (progress.failed > 0) return 'NOT_FOUND'
  if (progress.review > 0) return 'NEEDS_REVIEW'
  return 'FOUND'
}

/** Icono por origen. Se dice con palabras en la tabla, asi que es decorativo. */
const GROUP_ICONS: Record<RecordSource, IconName> = {
  excel: 'file',
  osm: 'pin',
  manual: 'sparkles',
}

const ACTION_BUTTON =
  'shrink-0 rounded-lg px-2.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-45'

function GroupRow({
  title,
  typeLabel,
  icon,
  createdAt,
  progress,
  isActiveManual,
  onOpen,
  onProcess,
  onDelete,
}: {
  title: string
  typeLabel: string
  icon: IconName
  createdAt: string
  progress: Progress
  isActiveManual: boolean
  onOpen: () => void
  onProcess: () => void
  onDelete: () => void
}) {
  const stamp = formatTimestamp(createdAt)
  const status = headlineStatus(progress)
  const canProcess = progress.pending > 0

  return (
    <tr className="border-border-subtle hover:bg-surface-muted border-t transition-colors">
      <th scope="row" className="px-3 py-3 text-left font-medium">
        <span className="flex min-w-0 items-start gap-2">
          {/* Decorativo: el origen se dice con palabras en su columna. */}
          <Icon name={icon} size={16} className="text-ink-muted mt-0.5 shrink-0" />
          <span className="min-w-0">
            <span
              className="text-ink block max-w-[18rem] truncate text-sm font-medium"
              title={title}
            >
              {title}
            </span>
            {isActiveManual ? (
              <span className="text-accent mt-0.5 block text-xs font-medium">Grupo abierto</span>
            ) : null}
          </span>
        </span>
      </th>

      <td className="text-ink-muted px-3 py-3 text-sm whitespace-nowrap">{typeLabel}</td>

      <td className="text-ink px-3 py-3 text-sm tabular-nums">{progress.total}</td>

      <td className="text-ink-muted px-3 py-3 text-xs whitespace-nowrap tabular-nums">
        {stamp === '' ? '—' : stamp}
      </td>

      <td className="px-3 py-3">
        <div className="flex flex-col items-start gap-1">
          <StatusBadge status={status} />
          <span className="text-ink-muted text-[11px] tabular-nums whitespace-nowrap">
            <span aria-hidden="true">✓</span> {progress.resolved}{' '}
            <span className="sr-only">resueltos,</span>
            <span aria-hidden="true"> ⚠</span> {progress.review}{' '}
            <span className="sr-only">por revisar,</span>
            <span aria-hidden="true"> ✕</span> {progress.failed}{' '}
            <span className="sr-only">sin resultado,</span>
            <span aria-hidden="true"> ○</span> {progress.pending}{' '}
            <span className="sr-only">sin procesar</span>
          </span>
        </div>
      </td>

      <td className="px-3 py-3">
        <div className="flex flex-col items-end gap-1.5 min-[1350px]:flex-row min-[1350px]:flex-wrap min-[1350px]:items-center min-[1350px]:justify-end">
          <button
            type="button"
            onClick={onOpen}
            className={cx(ACTION_BUTTON, 'text-accent hover:bg-accent-soft')}
          >
            Ver registros
          </button>
          {canProcess ? (
            <button
              type="button"
              onClick={onProcess}
              className={cx(ACTION_BUTTON, 'text-accent hover:bg-accent-soft')}
              title="Abrir Procesamiento para geocodificar los pendientes"
            >
              Procesar
            </button>
          ) : null}
          <button
            type="button"
            onClick={onDelete}
            className={cx(ACTION_BUTTON, 'text-ink-muted hover:bg-danger-soft hover:text-danger')}
            title="Borra el grupo y todos sus registros"
          >
            Borrar grupo
          </button>
        </div>
      </td>
    </tr>
  )
}

export function GroupList() {
  const batches = useAppStore((state) => state.batches)
  const records = useAppStore((state) => state.records)
  const activeManualBatchId = useAppStore((state) => state.activeManualBatchId)
  const deleteBatch = useAppStore((state) => state.deleteBatch)
  const setFilters = useAppStore((state) => state.setFilters)
  const { go } = useNavigation()

  const groups = useMemo(() => {
    const byBatch = new Map<string, EstablishmentRecord[]>()
    for (const record of records) {
      const bucket = byBatch.get(record.batchId)
      if (bucket) bucket.push(record)
      else byBatch.set(record.batchId, [record])
    }

    return (
      summarizeBatches(batches, records)
        .map((entry) => ({
          ...entry,
          progress: progressOf(byBatch.get(entry.batch.id) ?? []),
        }))
        // Lo ultimo cargado arriba: es lo que se acaba de hacer.
        .reverse()
    )
  }, [batches, records])

  if (groups.length === 0) {
    return (
      <EmptyState
        title="Todavía no hay registros"
        hint="Sube un archivo o escribe uno a mano. Cada carga forma su propio grupo."
      />
    )
  }

  return (
    <div className="border-border-subtle overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[52rem] table-fixed border-collapse text-left lg:min-w-[46rem]">
        <caption className="sr-only">Grupos cargados</caption>
        <colgroup>
          <col />
          <col className="w-[8.5rem]" />
          <col className="w-14" />
          <col className="w-36" />
          <col className="w-[10.5rem]" />
          <col className="w-[8.5rem] min-[1350px]:w-[21rem]" />
        </colgroup>
        <thead>
          <tr className="bg-surface-sunken text-ink-muted text-xs">
            <th scope="col" className="px-3 py-2 font-medium">
              Nombre del grupo
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Origen
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Locales
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Fecha
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Estado
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Acción
            </th>
          </tr>
        </thead>
        <tbody>
          {groups.map(({ batch, progress }) => (
            <GroupRow
              key={batch.id}
              title={describeBatch(batch)}
              typeLabel={batchTypeLabel(batch)}
              icon={GROUP_ICONS[batch.source]}
              createdAt={batch.createdAt}
              progress={progress}
              isActiveManual={batch.id === activeManualBatchId}
              onOpen={() => {
                // La tabla se abre ya filtrada por este grupo: es lo que se pidio.
                setFilters({ batchId: batch.id, text: '', status: 'all', source: 'all' })
                go('records')
              }}
              onProcess={() => {
                go('search')
              }}
              onDelete={() => {
                void deleteBatch(batch.id)
              }}
            />
          ))}
        </tbody>
      </table>
    </div>
  )
}
