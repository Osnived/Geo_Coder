import { useMemo, useState } from 'react'

import { useNavigation } from '@/app/navigationContext'
import { useAppStore } from '@/app/store'
import { Icon, type IconName } from '@/components/ui/icons'
import { Button, Callout, Card, EmptyState, PageHeader } from '@/components/ui/primitives'
import { StatusBadge } from '@/components/ui/StatusBadge'
import {
  batchTypeLabel,
  describeBatch,
  formatTimestamp,
  summarizeBatches,
} from '@/domain/models/batch'
import { RECORD_STATUSES, type RecordStatus } from '@/domain/models/status'
import {
  buildAttributionSheet,
  buildExport,
  DEFAULT_SECTIONS,
  selectForExport,
  type ExportSections,
} from '@/domain/services/exportBuilder'
import { downloadBlob, exportFileName, writeWorkbookToBlob } from '@/infrastructure/excel'
import { cx } from '@/shared/cx'

/**
 * Exportacion a .xlsx (spec seccion 17).
 *
 * Se conservan las columnas originales y se anaden los campos normalizados, la
 * informacion geografica separada y el resultado. Nunca se elimina informacion
 * de entrada.
 */

/** Que registros entran, ademas del filtro por grupo. */
type Scope = 'all' | 'withCoordinates' | 'verified'

const SCOPE_LABELS: Record<Scope, string> = {
  all: 'Todos los registros',
  withCoordinates: 'Solo los que tienen coordenadas',
  verified: 'Solo los verificados manualmente',
}

const SCOPE_SYMBOLS: Record<Scope, string> = {
  all: '≡',
  withCoordinates: '✓',
  verified: '☑',
}

const SECTION_LABELS: Record<keyof ExportSections, string> = {
  original: 'Datos originales',
  geographic: 'Información geográfica',
  result: 'Resultado de la búsqueda',
  group: 'Grupo de origen',
}

const SECTION_HINTS: Record<keyof ExportSections, string> = {
  original: 'Las columnas tal cual venían del archivo importado.',
  geographic: 'Estado, municipio, ZIP, dirección encontrada y coordenadas.',
  result: 'Estado, confianza, proveedor y consulta que funcionó.',
  group: 'Nombre, tipo y fecha del grupo del que salió cada registro.',
}

const GROUP_COLUMNS: readonly { key: keyof ExportSections; icon: IconName }[] = [
  { key: 'original', icon: 'file' },
  { key: 'geographic', icon: 'pin' },
  { key: 'result', icon: 'checkCircle' },
  { key: 'group', icon: 'data' },
]

function plural(count: number, one: string, many: string): string {
  return `${count.toLocaleString('es')} ${count === 1 ? one : many}`
}

export function ExportPanel() {
  const records = useAppStore((state) => state.records)
  const batches = useAppStore((state) => state.batches)
  const { go } = useNavigation()

  const [scope, setScope] = useState<Scope>('all')
  const [sections, setSections] = useState<ExportSections>(DEFAULT_SECTIONS)
  /** `null` = todos los grupos. Un conjunto = exactamente esos. */
  const [groupIds, setGroupIds] = useState<ReadonlySet<string> | null>(null)
  const [isWorking, setIsWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastFile, setLastFile] = useState<{ name: string; rows: number } | null>(null)

  const groups = useMemo(() => summarizeBatches(batches, records), [batches, records])

  /** Registros que pasan el filtro de grupos, antes de mirar el de alcance. */
  const inGroups = useMemo(() => {
    if (groupIds === null) return records
    return records.filter((record) => groupIds.has(record.batchId))
  }, [records, groupIds])

  const scopeCounts = useMemo(
    () => ({
      all: inGroups.length,
      withCoordinates: inGroups.filter((record) => record.result !== null).length,
      verified: inGroups.filter((record) => record.result?.manuallyVerified === true).length,
    }),
    [inGroups],
  )

  const byScope = useMemo(() => {
    if (scope === 'withCoordinates') return records.filter((record) => record.result !== null)
    if (scope === 'verified') {
      return records.filter((record) => record.result?.manuallyVerified === true)
    }
    return records
  }, [records, scope])

  const options = useMemo(
    () => ({
      batches,
      sections,
      ...(groupIds === null ? {} : { groupIds: [...groupIds] }),
    }),
    [batches, sections, groupIds],
  )

  const selected = useMemo(() => selectForExport(byScope, options), [byScope, options])

  const sheet = useMemo(() => buildExport(byScope, options), [byScope, options])

  const attribution = useMemo(() => buildAttributionSheet(selected), [selected])

  const selectedGroupCount = useMemo(
    () => new Set(selected.map((record) => record.batchId)).size,
    [selected],
  )

  const withCoordinatesPercentage = (batchId?: string): number => {
    const bucket =
      batchId === undefined ? records : records.filter((record) => record.batchId === batchId)
    if (bucket.length === 0) return 0
    return Math.round(
      (bucket.filter((record) => record.result !== null).length / bucket.length) * 100,
    )
  }

  const byStatus = useMemo(() => {
    const counts = new Map<RecordStatus, number>()
    for (const record of selected) {
      counts.set(record.status, (counts.get(record.status) ?? 0) + 1)
    }
    return RECORD_STATUSES.filter((status) => counts.has(status)).map(
      (status) => [status, counts.get(status) ?? 0] as const,
    )
  }, [selected])

  const allGroups = groupIds === null

  const toggleGroup = (id: string) => {
    setLastFile(null)
    setGroupIds((current) => {
      // Desmarcar "Todos" empieza desde ese grupo suelto.
      if (current === null) return new Set([id])
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      // Sin ninguno marcado se vuelve a "Todos": exportar cero no es una opcion
      // que nadie quiera pedir a proposito.
      return next.size === 0 ? null : next
    })
  }

  const handleExport = () => {
    setIsWorking(true)
    setError(null)

    // La hoja de atribucion solo aparece si hay datos de OpenStreetMap.
    const sheets = [
      { name: 'Resultados', sheet },
      ...(attribution ? [{ name: 'Fuentes', sheet: attribution, asTable: false }] : []),
    ]

    void writeWorkbookToBlob(sheets)
      .then((blob) => {
        const name = exportFileName()
        downloadBlob(blob, name)
        setLastFile({ name, rows: sheet.rows.length })
      })
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : 'No se pudo generar el archivo.')
      })
      .finally(() => {
        setIsWorking(false)
      })
  }

  if (records.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader
          title="Exportar"
          subtitle="Elige qué grupos, registros y columnas quieres incluir en tu archivo Excel"
          icon="export"
        />
        <Card>
          <EmptyState
            title="No hay nada que exportar todavía"
            hint="Carga datos y procésalos primero."
          />
          <div className="mt-4 flex justify-center">
            <Button
              variant="primary"
              onClick={() => {
                go('data')
              }}
            >
              Ir a Datos
            </Button>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 lg:min-h-0 lg:flex-1">
      <PageHeader
        title="Exportar"
        subtitle="Elige qué grupos, registros y columnas quieres incluir en tu archivo Excel"
        icon="export"
        actions={
          <Button
            variant="primary"
            disabled={isWorking || selected.length === 0}
            onClick={handleExport}
          >
            <Icon name="download" size={16} />
            {isWorking ? 'Generando...' : 'Descargar Excel (.xlsx)'}
          </Button>
        }
      />

      <div className="flex flex-col gap-4 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1">
        <div className="flex flex-col gap-4">
          <Card>
            <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">1. Selecciona los grupos</h2>
                <p className="text-ink-muted mt-0.5 text-sm">
                  Puedes exportar todos, uno o varios.
                </p>
              </div>
              {allGroups ? null : (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setGroupIds(null)
                    setLastFile(null)
                  }}
                >
                  Seleccionar todos
                </Button>
              )}
            </div>

            <fieldset className="flex min-w-0 flex-col gap-1.5">
              <legend className="sr-only">Grupos a exportar</legend>

              <label className="border-border-subtle hover:bg-surface-sunken flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm font-medium">
                <input
                  type="checkbox"
                  className="h-4 w-4 shrink-0"
                  checked={allGroups}
                  onChange={() => {
                    setGroupIds(null)
                    setLastFile(null)
                  }}
                />
                <span className="min-w-0 flex-1">Todos los grupos</span>
                <span className="text-ink-muted text-right text-xs tabular-nums sm:whitespace-nowrap">
                  {plural(records.length, 'registro', 'registros')} · {withCoordinatesPercentage()}%
                  con coordenadas
                </span>
              </label>

              {groups.map(({ batch, recordCount }) => {
                const checked = !allGroups && (groupIds?.has(batch.id) ?? false)
                return (
                  <label
                    key={batch.id}
                    className={cx(
                      'hover:bg-surface-sunken flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm transition-colors',
                      checked ? 'border-accent/40 bg-accent-soft/40' : 'border-border-subtle',
                    )}
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4 shrink-0"
                      checked={checked}
                      onChange={() => {
                        toggleGroup(batch.id)
                      }}
                    />
                    <span className="min-w-0 flex-1" title={describeBatch(batch)}>
                      <span className="block truncate font-medium">{describeBatch(batch)}</span>
                      <span className="text-ink-muted block text-xs">
                        {batchTypeLabel(batch)}
                        {formatTimestamp(batch.createdAt) === ''
                          ? ''
                          : ` · ${formatTimestamp(batch.createdAt)}`}
                      </span>
                    </span>
                    <span className="text-ink-muted shrink-0 text-right text-xs whitespace-nowrap tabular-nums">
                      {plural(recordCount, 'registro', 'registros')}
                      <span className="block">
                        {withCoordinatesPercentage(batch.id)}% con coordenadas
                      </span>
                    </span>
                  </label>
                )
              })}
            </fieldset>
          </Card>

          <Card>
            <h2 className="text-base font-semibold">2. Filtra qué registros incluir</h2>
            <p className="text-ink-muted mt-0.5 mb-3 text-sm">
              Elige qué parte de los registros de los grupos marcados entra en el archivo.
            </p>

            <fieldset className="flex flex-col gap-1.5">
              <legend className="sr-only">Registros a incluir</legend>
              {(Object.keys(SCOPE_LABELS) as Scope[]).map((option) => {
                const active = scope === option
                return (
                  <label
                    key={option}
                    className={cx(
                      'flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm transition-colors',
                      active
                        ? 'border-accent bg-accent-soft/50'
                        : 'border-border-subtle hover:bg-surface-sunken',
                    )}
                  >
                    <input
                      type="radio"
                      name="export-scope"
                      className="h-4 w-4 shrink-0"
                      checked={active}
                      onChange={() => {
                        setScope(option)
                        setLastFile(null)
                      }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="text-ink-muted mr-1.5" aria-hidden="true">
                        {SCOPE_SYMBOLS[option]}
                      </span>
                      {SCOPE_LABELS[option]}
                    </span>
                    <span className="text-ink-muted shrink-0 text-xs tabular-nums">
                      ({scopeCounts[option].toLocaleString('es')})
                    </span>
                  </label>
                )
              })}
            </fieldset>
          </Card>

          <Card>
            <h2 className="text-base font-semibold">3. Columnas a exportar</h2>
            <p className="text-ink-muted mt-0.5 mb-3 text-sm">
              Formato: Excel (.xlsx). Elige los bloques de columnas que quieres incluir.
            </p>

            <fieldset>
              <legend className="sr-only">Bloques de columnas</legend>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {GROUP_COLUMNS.map(({ key, icon }) => (
                  <label
                    key={key}
                    className={cx(
                      'flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition-colors',
                      sections[key]
                        ? 'border-accent/40 bg-accent-soft/40'
                        : 'border-border-subtle hover:bg-surface-sunken',
                    )}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 shrink-0"
                      checked={sections[key]}
                      onChange={(event) => {
                        setSections((current) => ({ ...current, [key]: event.target.checked }))
                        setLastFile(null)
                      }}
                    />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 font-medium">
                        <Icon name={icon} size={15} className="text-ink-muted shrink-0" />
                        {SECTION_LABELS[key]}
                      </span>
                      <span className="text-ink-muted mt-0.5 block text-xs">
                        {SECTION_HINTS[key]}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            {attribution ? (
              <p className="text-ink-muted mt-3 flex items-start gap-2 text-xs">
                <span aria-hidden="true" className="shrink-0">
                  ℹ
                </span>
                <span>
                  El archivo incluirá una hoja <strong>Fuentes</strong> con la atribución de
                  OpenStreetMap (© OpenStreetMap contributors, ODbL).
                </span>
              </p>
            ) : null}

            <div className="border-border-subtle mt-4 border-t pt-4">
              <h3 className="text-sm font-semibold">Contenido del archivo</h3>
              {byStatus.length === 0 ? (
                <p className="text-ink-muted mt-1 text-xs">
                  No hay registros seleccionados todavía.
                </p>
              ) : (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {byStatus.map(([status, count]) => (
                    <li key={status}>
                      <span className="flex items-center gap-1.5">
                        <StatusBadge status={status} />
                        <span className="text-ink-muted text-xs tabular-nums">{count}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <details className="mt-2 text-xs">
                <summary className="text-accent cursor-pointer rounded underline underline-offset-2">
                  Ver las {sheet.headers.length} columnas
                </summary>
                <p className="text-ink-muted mt-1.5 break-words">{sheet.headers.join(' · ')}</p>
              </details>
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-2">
          {selected.length === 0 ? (
            <Callout tone="warn">
              Ningún registro cumple los criterios elegidos. Marca otro grupo o cambia el filtro.
            </Callout>
          ) : null}
          {error ? <Callout tone="danger">{error}</Callout> : null}
          {lastFile ? (
            <Callout tone="ok">
              Exportación completada: {plural(lastFile.rows, 'registro', 'registros')} en{' '}
              <strong>{lastFile.name}</strong>. Busca el archivo en tus descargas.
            </Callout>
          ) : null}
        </div>
      </div>

      <div className="bg-surface-sunken text-ink-muted flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg px-4 py-3 text-sm">
        <p>
          {selected.length === 1 ? 'Se exportará' : 'Se exportarán'}{' '}
          <strong className="text-ink tabular-nums">{selected.length.toLocaleString('es')}</strong>{' '}
          {selected.length === 1 ? 'registro' : 'registros'} de{' '}
          <strong className="text-ink tabular-nums">
            {selectedGroupCount.toLocaleString('es')}
          </strong>{' '}
          {selectedGroupCount === 1 ? 'grupo' : 'grupos'} en formato Excel (.xlsx).
        </p>
        {lastFile ? (
          <span className="text-ok inline-flex items-center gap-1.5 text-xs font-medium">
            <Icon name="checkCircle" size={14} />
            <span className="break-all">
              Archivo generado: <span className="font-mono">{lastFile.name}</span>
            </span>
          </span>
        ) : null}
      </div>
    </div>
  )
}
