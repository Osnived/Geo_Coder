import { describeBatch, summarizeBatches, type ImportBatch } from '../models/batch'
import type { GeocodeAttempt } from '../models/geocode'
import type { EstablishmentRecord } from '../models/record'
import { RECORD_STATUSES, STATUS_LABELS, type RecordStatus } from '../models/status'

/**
 * Metricas del resumen general, calculadas solo con los datos reales.
 *
 * Agrupacion semantica de los ocho estados (coincide con la especificacion de
 * diseno y con `isSuccess` de la politica de reintentos):
 *
 * - Confirmados: FOUND + MANUALLY_VERIFIED. Son los unicos que cuentan para el
 *   porcentaje de confirmados (la regla de exito de Procesamiento).
 * - Dudosos por revisar: LOW_CONFIDENCE + NEEDS_REVIEW.
 * - No encontrados: NOT_FOUND + ERROR.
 * - Pendientes de procesar: PENDING + SEARCHING.
 *
 * Cada registro cae exactamente en uno de los cuatro grupos.
 *
 * Ademas se calcula el concepto «con coordenadas»: cualquier registro que
 * tenga `result !== null`, aunque todavia no se haya revisado. No es lo mismo
 * que «confirmados»: un resultado dudoso puede tener coordenadas sin estar
 * confirmado.
 */

export const CONFIRMED_STATUSES: readonly RecordStatus[] = ['FOUND', 'MANUALLY_VERIFIED']
export const REVIEW_STATUSES: readonly RecordStatus[] = ['LOW_CONFIDENCE', 'NEEDS_REVIEW']
export const NOT_FOUND_STATUSES: readonly RecordStatus[] = ['NOT_FOUND', 'ERROR']
export const IN_PROGRESS_STATUSES: readonly RecordStatus[] = ['PENDING', 'SEARCHING']

export type SemanticStatusGroup = 'confirmed' | 'review' | 'notFound' | 'inProgress'

export interface StatusDistributionEntry {
  readonly key: SemanticStatusGroup
  readonly label: string
  readonly symbol: string
  readonly count: number
  /** Porcentaje redondeado a un decimal (0..100). */
  readonly percentage: number
  readonly statuses: readonly RecordStatus[]
}

export interface StatusBreakdownEntry {
  readonly status: RecordStatus
  readonly label: string
  readonly symbol: string
  readonly count: number
  /** Porcentaje redondeado a un decimal (0..100). */
  readonly percentage: number
}

export type BatchOutcomeStatus = 'ready' | 'pending' | 'review' | 'empty'

export interface GroupMetrics {
  readonly batchId: string
  /** Nombre visible del grupo, con la hoja cuando procede. */
  readonly name: string
  readonly total: number
  /** FOUND + MANUALLY_VERIFIED: la regla de exito de Procesamiento. */
  readonly confirmed: number
  /** Cualquier registro con `result !== null`, aunque falte revisarlo. */
  readonly withCoordinates: number
  readonly pendingReview: number
  readonly pendingProcessing: number
  readonly notFound: number
  /** Revisión + pendientes de procesar; no incluye los no encontrados. */
  readonly pending: number
  /** Porcentaje redondeado a un decimal (0..100). */
  readonly confirmedPercentage: number
  /** Porcentaje redondeado a un decimal (0..100). */
  readonly withCoordinatesPercentage: number
  readonly status: BatchOutcomeStatus
  readonly statusLabel: string
}

export interface ErrorGroup {
  readonly code: string
  readonly description: string
  readonly count: number
}

export interface RecentFailure {
  readonly code?: string | null
  readonly message?: string | null
}

export interface MetricsInput {
  readonly records: readonly EstablishmentRecord[]
  readonly batches: readonly ImportBatch[]
  readonly recentFailure?: RecentFailure | null
}

export interface Metrics {
  readonly totalRecords: number
  /** FOUND + MANUALLY_VERIFIED. */
  readonly confirmed: number
  /** 0 cuando no hay registros, nunca NaN. */
  readonly confirmedPercentage: number
  /** Registros con `result !== null`, aunque falten revisar. */
  readonly withCoordinates: number
  /** 0 cuando no hay registros, nunca NaN. */
  readonly withCoordinatesPercentage: number
  readonly pendingReview: number
  readonly notFound: number
  readonly pendingProcessing: number
  /** Recuento real de los ocho estados, incluidos los que estan a cero. */
  readonly statusCounts: Readonly<Record<RecordStatus, number>>
  /** Solo los estados con al menos un registro, en el orden de RECORD_STATUSES. */
  readonly statusBreakdown: readonly StatusBreakdownEntry[]
  /** Grupos semanticos con al menos un registro; los vacios no se inventan. */
  readonly distribution: readonly StatusDistributionEntry[]
  readonly groups: readonly GroupMetrics[]
  readonly errors: readonly ErrorGroup[]
}

const GROUP_DEFINITIONS: readonly {
  readonly key: SemanticStatusGroup
  readonly label: string
  readonly symbol: string
  readonly statuses: readonly RecordStatus[]
}[] = [
  {
    key: 'confirmed',
    label: 'Confirmados',
    symbol: '✓',
    statuses: CONFIRMED_STATUSES,
  },
  {
    key: 'review',
    label: 'Dudosos (revisión)',
    symbol: '!',
    statuses: REVIEW_STATUSES,
  },
  {
    key: 'notFound',
    label: 'No encontrados',
    symbol: '✕',
    statuses: NOT_FOUND_STATUSES,
  },
  {
    key: 'inProgress',
    label: 'Pendientes de procesar',
    symbol: '◔',
    statuses: IN_PROGRESS_STATUSES,
  },
]

const STATUS_SYMBOLS: Readonly<Record<RecordStatus, string>> = {
  PENDING: '◔',
  SEARCHING: '◔',
  FOUND: '✓',
  LOW_CONFIDENCE: '!',
  NEEDS_REVIEW: '!',
  NOT_FOUND: '✕',
  ERROR: '✕',
  MANUALLY_VERIFIED: '✓',
}

const BATCH_STATUS_LABELS: Readonly<Record<BatchOutcomeStatus, string>> = {
  ready: 'Listo',
  pending: 'Pendiente de procesar',
  review: 'Requiere revisión',
  empty: 'Sin registros',
}

const PROVIDER_NAMES: Readonly<Record<string, string>> = {
  OVP: 'Overpass',
  NOM: 'Nominatim',
  NOMR: 'Nominatim',
  PHO: 'Photon',
  PHOL: 'Photon',
  GEO: 'Geocoder',
}

function percentage(count: number, total: number): number {
  if (total <= 0 || count <= 0) return 0
  return Math.round((count / total) * 1000) / 10
}

/**
 * Extrae la referencia entre parentesis de un mensaje de proveedor:
 * "... (código NOM-429)". Devuelve null si no hay una referencia explicita:
 * nunca se inventa un codigo.
 */
export function extractErrorReference(message: string): string | null {
  const match = /\(\s*c[oó]digo\s+([^)\s]+)\s*\)/i.exec(message)
  const code = match?.[1]?.trim().toUpperCase() ?? ''
  return code === '' ? null : code
}

function describeSuffix(suffix: string): string {
  switch (suffix) {
    case '429':
    case 'RATE_LIMITED':
      return 'Demasiadas peticiones al proveedor'
    case '401':
    case '403':
    case 'FORBIDDEN':
      return 'Acceso denegado por el proveedor'
    case '404':
      return 'El proveedor no encontró el recurso solicitado'
    case 'TIMEOUT':
    case '504':
      return 'El proveedor no respondió a tiempo'
    case 'RED':
    case 'NETWORK':
      return 'Sin conexión con el proveedor'
    case 'RESP':
    case 'BAD_RESPONSE':
      return 'El proveedor devolvió una respuesta inesperada'
    case 'CANCEL':
    case 'ABORTED':
      return 'Petición cancelada'
    case 'UNKNOWN':
      return 'Error desconocido del proveedor'
    case '500':
      return 'Error interno del proveedor'
    case '502':
      return 'El proveedor devolvió una respuesta no válida'
    case '503':
      return 'El servicio del proveedor no está disponible'
    default:
      break
  }

  if (/^\d+$/.test(suffix)) {
    const status = Number(suffix)
    if (status >= 400 && status < 500) return 'El proveedor rechazó la solicitud'
    if (status >= 500 && status < 600) return 'El proveedor no está disponible'
    return 'El proveedor respondió con un error'
  }

  return 'Error del proveedor'
}

/**
 * Descripcion legible de un codigo real de proveedor, p. ej. NOM-429 o
 * PHO-RED. Se deriva del prefijo (proveedor) y del sufijo (motivo); un codigo
 * desconocido recibe una descripcion generica, sin inventar la causa.
 */
export function describeErrorCode(code: string): string {
  const normalized = code.trim().toUpperCase()
  if (normalized === '') return 'Error del proveedor'

  const dash = normalized.lastIndexOf('-')
  const prefix = dash > 0 ? normalized.slice(0, dash) : ''
  const suffix = dash > 0 ? normalized.slice(dash + 1) : normalized

  const reason = describeSuffix(suffix)
  const provider = PROVIDER_NAMES[prefix]
  return provider ? `${reason} (${provider})` : reason
}

function errorCodeForAttempt(error: NonNullable<GeocodeAttempt['error']>): string | null {
  const reference = error.reference?.trim() ?? ''
  if (reference !== '') return reference.toUpperCase()

  const fromMessage = extractErrorReference(error.message)
  if (fromMessage !== null) return fromMessage

  const code = error.code?.trim() ?? ''
  return code === '' ? null : code.toUpperCase()
}

function recentFailureCode(failure: RecentFailure): string | null {
  const explicit = failure.code?.trim() ?? ''
  if (explicit !== '') return explicit.toUpperCase()
  return extractErrorReference(failure.message ?? '')
}

/**
 * Intenta fallidos de un registro, sin duplicar los que aparecen tanto en
 * `record.attempts` como en `record.result.attempts` (el store guarda la misma
 * busqueda en ambos sitios). La clave incluye proveedor, consulta y error para
 * no colapsar fallos realmente distintos.
 */
function failedAttemptsOf(record: EstablishmentRecord): GeocodeAttempt[] {
  const result: GeocodeAttempt[] = []
  const seenObjects = new Set<GeocodeAttempt>()
  const seenKeys = new Set<string>()

  const add = (attempts: readonly GeocodeAttempt[] | undefined): void => {
    if (!attempts) return
    for (const attempt of attempts) {
      if (!attempt.error) continue
      if (seenObjects.has(attempt)) continue
      seenObjects.add(attempt)

      const key = [
        attempt.provider,
        attempt.query.text,
        String(attempt.query.strategy),
        attempt.query.templateId,
        attempt.error.reference ?? '',
        attempt.error.code ?? '',
        attempt.error.message ?? '',
      ].join('\u0000')
      if (seenKeys.has(key)) continue
      seenKeys.add(key)
      result.push(attempt)
    }
  }

  add(record.attempts)
  add(record.result?.attempts)
  return result
}

function countStatuses(
  records: readonly EstablishmentRecord[],
): Readonly<Record<RecordStatus, number>> {
  const counts: Record<RecordStatus, number> = {
    PENDING: 0,
    SEARCHING: 0,
    FOUND: 0,
    LOW_CONFIDENCE: 0,
    NEEDS_REVIEW: 0,
    NOT_FOUND: 0,
    ERROR: 0,
    MANUALLY_VERIFIED: 0,
  }
  for (const record of records) {
    counts[record.status] += 1
  }
  return counts
}

function sumStatuses(
  counts: Readonly<Record<RecordStatus, number>>,
  statuses: readonly RecordStatus[],
): number {
  let total = 0
  for (const status of statuses) total += counts[status]
  return total
}

function countWithCoordinates(records: readonly EstablishmentRecord[]): number {
  return records.filter((record) => record.result !== null).length
}

function buildGroups(
  batches: readonly ImportBatch[],
  records: readonly EstablishmentRecord[],
): GroupMetrics[] {
  const recordsByBatch = new Map<string, EstablishmentRecord[]>()
  for (const record of records) {
    const list = recordsByBatch.get(record.batchId)
    if (list) list.push(record)
    else recordsByBatch.set(record.batchId, [record])
  }

  return summarizeBatches(batches, records).map(({ batch }) => {
    const groupRecords = recordsByBatch.get(batch.id) ?? []
    const counts = countStatuses(groupRecords)

    const total = groupRecords.length
    const confirmed = sumStatuses(counts, CONFIRMED_STATUSES)
    const withCoordinates = countWithCoordinates(groupRecords)
    const pendingReview = sumStatuses(counts, REVIEW_STATUSES)
    const notFound = sumStatuses(counts, NOT_FOUND_STATUSES)
    const pendingProcessing = sumStatuses(counts, IN_PROGRESS_STATUSES)
    const pending = pendingReview + pendingProcessing

    let status: BatchOutcomeStatus
    if (total === 0) status = 'empty'
    else if (pendingProcessing > 0) status = 'pending'
    else if (pendingReview > 0 || notFound > 0) status = 'review'
    else status = 'ready'

    return {
      batchId: batch.id,
      name: describeBatch(batch),
      total,
      confirmed,
      withCoordinates,
      pendingReview,
      pendingProcessing,
      notFound,
      pending,
      confirmedPercentage: percentage(confirmed, total),
      withCoordinatesPercentage: percentage(withCoordinates, total),
      status,
      statusLabel: BATCH_STATUS_LABELS[status],
    }
  })
}

function buildErrors(
  records: readonly EstablishmentRecord[],
  recentFailure: RecentFailure | null | undefined,
): ErrorGroup[] {
  const counts = new Map<string, number>()

  const register = (code: string | null): void => {
    if (code === null || code === '') return
    counts.set(code, (counts.get(code) ?? 0) + 1)
  }

  for (const record of records) {
    for (const attempt of failedAttemptsOf(record)) {
      if (attempt.error) register(errorCodeForAttempt(attempt.error))
    }
  }

  if (recentFailure) register(recentFailureCode(recentFailure))

  return [...counts.entries()]
    .map(([code, count]) => ({ code, count, description: describeErrorCode(code) }))
    .sort((left, right) => {
      if (right.count !== left.count) return right.count - left.count
      if (left.code < right.code) return -1
      if (left.code > right.code) return 1
      return 0
    })
}

export function computeMetrics(input: MetricsInput): Metrics {
  const { records, batches, recentFailure } = input

  const totalRecords = records.length
  const statusCounts = countStatuses(records)

  const confirmed = sumStatuses(statusCounts, CONFIRMED_STATUSES)
  const withCoordinates = countWithCoordinates(records)
  const pendingReview = sumStatuses(statusCounts, REVIEW_STATUSES)
  const notFound = sumStatuses(statusCounts, NOT_FOUND_STATUSES)
  const pendingProcessing = sumStatuses(statusCounts, IN_PROGRESS_STATUSES)

  const statusBreakdown: StatusBreakdownEntry[] = []
  for (const status of RECORD_STATUSES) {
    const count = statusCounts[status]
    if (count === 0) continue
    statusBreakdown.push({
      status,
      label: STATUS_LABELS[status],
      symbol: STATUS_SYMBOLS[status],
      count,
      percentage: percentage(count, totalRecords),
    })
  }

  const distribution: StatusDistributionEntry[] = []
  for (const definition of GROUP_DEFINITIONS) {
    const count = sumStatuses(statusCounts, definition.statuses)
    if (count === 0) continue
    distribution.push({
      ...definition,
      count,
      percentage: percentage(count, totalRecords),
    })
  }

  return {
    totalRecords,
    confirmed,
    confirmedPercentage: percentage(confirmed, totalRecords),
    withCoordinates,
    withCoordinatesPercentage: percentage(withCoordinates, totalRecords),
    pendingReview,
    notFound,
    pendingProcessing,
    statusCounts,
    statusBreakdown,
    distribution,
    groups: buildGroups(batches, records),
    errors: buildErrors(records, recentFailure),
  }
}
