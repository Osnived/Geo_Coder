import { useMemo } from 'react'

import { useAppStore } from '@/app/store'
import { Field, Select, TextInput } from '@/components/ui/primitives'
import { statusIcon, statusTone, type StatusTone } from '@/components/ui/statusPresentation'
import { describeBatch, summarizeBatches } from '@/domain/models/batch'
import type { EstablishmentRecord } from '@/domain/models/record'
import { STATUS_LABELS } from '@/domain/models/status'
import { cx } from '@/shared/cx'

import {
  filterForReview,
  GEOCODE_LABELS,
  OUTCOME_LABELS,
  type GeocodeFilter,
  type OutcomeFilter,
  type ReviewFilters,
} from './reviewFilters'

/**
 * Panel izquierdo de la revision: filtros y cola de registros.
 *
 * Los registros se agrupan por origen dentro de la propia lista, con una
 * cabecera pegajosa por grupo. Se descarto un selector aparte porque obliga a
 * mirar en dos sitios para saber de donde es cada fila.
 */

const TONE_CHIP: Record<StatusTone, string> = {
  neutral: 'bg-surface-sunken text-ink-muted',
  accent: 'bg-info-soft text-info',
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
}

const TONE_TEXT: Record<StatusTone, string> = {
  neutral: 'text-ink-muted',
  accent: 'text-info',
  ok: 'text-ok',
  warn: 'text-warn',
  danger: 'text-danger',
}

function displayName(record: EstablishmentRecord): string {
  return (
    record.fields.location_name ||
    record.fields.client ||
    record.fields.address ||
    '(registro sin nombre)'
  )
}

function addressLine(record: EstablishmentRecord): string {
  const line = [record.fields.address, record.fields.city]
    .filter((part) => part.trim() !== '')
    .join(', ')
  return line === '' ? 'Sin dirección' : line
}

export function ReviewQueueList({
  queue,
  filters,
  onFiltersChange,
  selectedId,
  onSelect,
}: {
  queue: readonly EstablishmentRecord[]
  filters: ReviewFilters
  onFiltersChange: (changes: Partial<ReviewFilters>) => void
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  const batches = useAppStore((state) => state.batches)
  const records = useAppStore((state) => state.records)

  const groupOptions = useMemo(() => summarizeBatches(batches, records), [batches, records])

  const quickCounts = useMemo(
    () => ({
      all: filterForReview(records, { ...filters, outcome: 'all' }).length,
      pending: filterForReview(records, { ...filters, outcome: 'pending' }).length,
    }),
    [records, filters],
  )

  const extraActive = [
    filters.groupId !== 'all',
    filters.geocode !== 'all',
    filters.text.trim() !== '',
    filters.outcome !== 'all' && filters.outcome !== 'pending',
  ].filter(Boolean).length

  const groupName = useMemo(() => {
    const byId = new Map(batches.map((batch) => [batch.id, describeBatch(batch)]))
    return (id: string) => byId.get(id) ?? 'Registros anteriores'
  }, [batches])

  /** La cola, partida por grupo y conservando el orden de los registros. */
  const sections = useMemo(() => {
    const order: string[] = []
    const byGroup = new Map<string, EstablishmentRecord[]>()

    for (const record of queue) {
      const bucket = byGroup.get(record.batchId)
      if (bucket) bucket.push(record)
      else {
        byGroup.set(record.batchId, [record])
        order.push(record.batchId)
      }
    }

    return order.map((id) => ({ id, name: groupName(id), records: byGroup.get(id) ?? [] }))
  }, [queue, groupName])

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Cola de revisión</h2>
        <div
          role="group"
          aria-label="Filtro rápido de la cola"
          className="bg-surface-sunken inline-flex rounded-lg p-0.5"
        >
          <button
            type="button"
            aria-pressed={filters.outcome === 'all'}
            onClick={() => {
              onFiltersChange({ outcome: 'all' })
            }}
            className={cx(
              'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              filters.outcome === 'all'
                ? 'bg-surface text-ink shadow-sm'
                : 'text-ink-muted hover:text-ink',
            )}
          >
            Todos ({quickCounts.all})
          </button>
          <button
            type="button"
            aria-pressed={filters.outcome === 'pending'}
            title="Registros que esperan una decisión"
            onClick={() => {
              onFiltersChange({ outcome: 'pending' })
            }}
            className={cx(
              'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              filters.outcome === 'pending'
                ? 'bg-surface text-ink shadow-sm'
                : 'text-ink-muted hover:text-ink',
            )}
          >
            Por decidir ({quickCounts.pending})
          </button>
        </div>
      </div>

      <details className="shrink-0 text-xs">
        <summary className="text-accent cursor-pointer rounded font-medium underline underline-offset-2">
          Más filtros{extraActive > 0 ? ` (${extraActive})` : ''}
        </summary>
        <div className="mt-2 flex flex-col gap-2">
          <Field label="Buscar registros">
            <TextInput
              type="search"
              value={filters.text}
              onChange={(event) => {
                onFiltersChange({ text: event.target.value })
              }}
            />
          </Field>

          <Field label="Grupo">
            <Select
              value={filters.groupId}
              onChange={(event) => {
                onFiltersChange({ groupId: event.target.value })
              }}
            >
              <option value="all">Todos los grupos ({records.length})</option>
              {groupOptions.map(({ batch, recordCount }) => (
                <option key={batch.id} value={batch.id}>
                  {describeBatch(batch)} ({recordCount})
                </option>
              ))}
            </Select>
          </Field>

          <div className="grid grid-cols-2 gap-2">
            <Field label="Coordenadas">
              <Select
                value={filters.geocode}
                onChange={(event) => {
                  onFiltersChange({ geocode: event.target.value as GeocodeFilter })
                }}
              >
                {(Object.keys(GEOCODE_LABELS) as GeocodeFilter[]).map((option) => (
                  <option key={option} value={option}>
                    {GEOCODE_LABELS[option]}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Resultado">
              <Select
                value={filters.outcome}
                onChange={(event) => {
                  onFiltersChange({ outcome: event.target.value as OutcomeFilter })
                }}
              >
                {(Object.keys(OUTCOME_LABELS) as OutcomeFilter[]).map((option) => (
                  <option key={option} value={option}>
                    {OUTCOME_LABELS[option]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </div>
      </details>

      <p className="text-ink-muted shrink-0 text-xs" role="status">
        {queue.length} {queue.length === 1 ? 'registro' : 'registros'} en la cola
      </p>

      {queue.length === 0 ? (
        <p className="text-ink-muted py-6 text-center text-sm">Nada coincide con estos filtros.</p>
      ) : (
        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
          {sections.map((section) => (
            <section key={section.id}>
              <h3 className="text-ink-muted bg-surface sticky top-0 z-10 truncate py-1.5 text-[0.65rem] font-semibold tracking-wide uppercase">
                {section.name} ({section.records.length})
              </h3>
              <ul className="mb-2 flex flex-col gap-0.5">
                {section.records.map((record) => {
                  const active = record.id === selectedId
                  const tone = statusTone(record.status)
                  return (
                    <li key={record.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onSelect(record.id)
                        }}
                        aria-current={active ? 'true' : undefined}
                        className={cx(
                          'flex w-full items-start gap-2.5 rounded-lg border-l-[3px] px-2.5 py-2 text-left text-sm transition-colors',
                          active
                            ? 'bg-accent-soft border-l-accent'
                            : 'hover:bg-surface-sunken border-l-transparent',
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cx(
                            'mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                            TONE_CHIP[tone],
                          )}
                        >
                          {statusIcon(record.status)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="text-ink block truncate font-medium">
                            {displayName(record)}
                          </span>
                          <span className="text-ink-muted block truncate text-xs">
                            {addressLine(record)}
                          </span>
                          <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                            <span className={cx('font-medium', TONE_TEXT[tone])}>
                              {STATUS_LABELS[record.status]}
                            </span>
                            {record.result ? (
                              <span className="text-ink-muted tabular-nums">
                                · {Math.round(record.result.confidence * 100)}%
                              </span>
                            ) : null}
                          </span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
