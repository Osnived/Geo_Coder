import { describe, expect, it } from 'vitest'

import { FIXED_NOW, makeRecord, makeResult } from '@/test/factories'

import { createExcelBatch, type ImportBatch } from '../models/batch'
import { emptyFields } from '../models/fields'
import type { GeocodeAttempt } from '../models/geocode'
import type { EstablishmentRecord } from '../models/record'
import { RECORD_STATUSES, type RecordStatus } from '../models/status'

import { computeMetrics, describeErrorCode, extractErrorReference } from './metrics'

function record(
  id: string,
  status: RecordStatus,
  overrides: Partial<EstablishmentRecord> = {},
): EstablishmentRecord {
  return {
    ...makeRecord({ client: 'Cliente', location_name: 'Local', address: 'Calle' }),
    id,
    status,
    ...overrides,
  }
}

function batch(
  id: string,
  label: string,
  sheetName: string | null,
  importedCount: number,
): ImportBatch {
  return createExcelBatch({
    id,
    fileName: label,
    sheetName: sheetName ?? label,
    importedCount,
    createdAt: FIXED_NOW,
  })
}

function attemptWithError(
  error: GeocodeAttempt['error'],
  overrides: Partial<GeocodeAttempt> = {},
): GeocodeAttempt {
  return {
    provider: 'nominatim',
    query: {
      text: 'consulta',
      country: null,
      usedFields: [],
      strategy: 0,
      templateId: 't',
    },
    candidateCount: 0,
    bestConfidence: 0,
    error,
    ...overrides,
  }
}

function recordsWithStatuses(statuses: readonly RecordStatus[]): EstablishmentRecord[] {
  return statuses.map((status, index) => record(`r-${String(index)}`, status))
}

describe('computeMetrics sin registros', () => {
  it('devuelve ceros, porcentaje 0 sin NaN y ninguna distribucion inventada', () => {
    const metrics = computeMetrics({ records: [], batches: [] })

    expect(metrics.totalRecords).toBe(0)
    expect(metrics.confirmed).toBe(0)
    expect(metrics.confirmedPercentage).toBe(0)
    expect(Number.isNaN(metrics.confirmedPercentage)).toBe(false)
    expect(metrics.withCoordinates).toBe(0)
    expect(metrics.withCoordinatesPercentage).toBe(0)
    expect(Number.isNaN(metrics.withCoordinatesPercentage)).toBe(false)
    expect(metrics.pendingReview).toBe(0)
    expect(metrics.notFound).toBe(0)
    expect(metrics.pendingProcessing).toBe(0)
    expect(Object.values(metrics.statusCounts)).toEqual([0, 0, 0, 0, 0, 0, 0, 0])
    expect(metrics.statusBreakdown).toEqual([])
    expect(metrics.distribution).toEqual([])
    expect(metrics.groups).toEqual([])
    expect(metrics.errors).toEqual([])
  })
})

describe('computeMetrics agrupacion de los ocho estados', () => {
  it('reparte cada estado en el grupo semantico que le corresponde', () => {
    const metrics = computeMetrics({
      records: recordsWithStatuses([
        'FOUND',
        'FOUND',
        'MANUALLY_VERIFIED',
        'LOW_CONFIDENCE',
        'LOW_CONFIDENCE',
        'NEEDS_REVIEW',
        'NOT_FOUND',
        'ERROR',
        'ERROR',
        'PENDING',
        'SEARCHING',
        'SEARCHING',
      ]),
      batches: [],
    })

    expect(metrics.totalRecords).toBe(12)
    expect(metrics.statusCounts).toEqual({
      PENDING: 1,
      SEARCHING: 2,
      FOUND: 2,
      LOW_CONFIDENCE: 2,
      NEEDS_REVIEW: 1,
      NOT_FOUND: 1,
      ERROR: 2,
      MANUALLY_VERIFIED: 1,
    })

    // Confirmados = FOUND + MANUALLY_VERIFIED (3)
    expect(metrics.confirmed).toBe(3)
    expect(metrics.confirmedPercentage).toBe(25)
    // Ninguno tiene resultado guardado: con coordenadas = 0, distinto de confirmados.
    expect(metrics.withCoordinates).toBe(0)
    expect(metrics.withCoordinatesPercentage).toBe(0)
    // Dudosos por revisar = LOW_CONFIDENCE + NEEDS_REVIEW (3), sin no encontrados
    expect(metrics.pendingReview).toBe(3)
    // No encontrados = NOT_FOUND + ERROR (3)
    expect(metrics.notFound).toBe(3)
    // Pendientes de procesar = PENDING + SEARCHING (3)
    expect(metrics.pendingProcessing).toBe(3)

    expect(metrics.distribution.map((entry) => entry.key)).toEqual([
      'confirmed',
      'review',
      'notFound',
      'inProgress',
    ])
    expect(metrics.distribution.map((entry) => entry.count)).toEqual([3, 3, 3, 3])
    expect(metrics.distribution.map((entry) => entry.percentage)).toEqual([25, 25, 25, 25])

    // El desglose fino conserva los ocho estados con datos reales.
    expect(metrics.statusBreakdown).toHaveLength(8)
    expect(metrics.statusBreakdown.map((entry) => entry.status)).toEqual([...RECORD_STATUSES])
  })

  it('no incluye grupos ni estados con cero registros', () => {
    const metrics = computeMetrics({
      records: recordsWithStatuses(['FOUND', 'MANUALLY_VERIFIED']).map((entry) => ({
        ...entry,
        result: makeResult(),
      })),
      batches: [],
    })

    expect(metrics.distribution).toHaveLength(1)
    expect(metrics.distribution[0]).toMatchObject({
      key: 'confirmed',
      label: 'Confirmados',
      symbol: '✓',
      count: 2,
      percentage: 100,
    })
    expect(metrics.withCoordinates).toBe(2)
    expect(metrics.withCoordinatesPercentage).toBe(100)
    expect(metrics.distribution.some((entry) => entry.key === 'review')).toBe(false)
    expect(metrics.distribution.some((entry) => entry.key === 'notFound')).toBe(false)
    expect(metrics.distribution.some((entry) => entry.key === 'inProgress')).toBe(false)
    expect(metrics.statusBreakdown.map((entry) => entry.status)).toEqual([
      'FOUND',
      'MANUALLY_VERIFIED',
    ])
    // Los recuentos de los estados ausentes siguen existiendo y valen 0.
    expect(metrics.statusCounts.ERROR).toBe(0)
  })
})

describe('computeMetrics porcentaje de confirmados', () => {
  it('redondea a un decimal con los registros confirmados sobre el total', () => {
    const twoOfThree = computeMetrics({
      records: recordsWithStatuses(['FOUND', 'FOUND', 'LOW_CONFIDENCE']),
      batches: [],
    })
    expect(twoOfThree.confirmedPercentage).toBe(66.7)

    const oneOfThree = computeMetrics({
      records: recordsWithStatuses(['FOUND', 'NOT_FOUND', 'ERROR']),
      batches: [],
    })
    expect(oneOfThree.confirmedPercentage).toBe(33.3)

    const oneOfEight = computeMetrics({
      records: recordsWithStatuses(['FOUND', ...Array(7).fill('NOT_FOUND')]),
      batches: [],
    })
    expect(oneOfEight.confirmedPercentage).toBe(12.5)

    const oneOfSix = computeMetrics({
      records: recordsWithStatuses(['FOUND', ...Array(5).fill('PENDING')]),
      batches: [],
    })
    expect(oneOfSix.confirmedPercentage).toBe(16.7)
  })

  it('solo cuentan los confirmados, no los dudosos ni los pendientes de procesar', () => {
    const metrics = computeMetrics({
      records: recordsWithStatuses(['MANUALLY_VERIFIED', 'NEEDS_REVIEW', 'SEARCHING']),
      batches: [],
    })

    expect(metrics.confirmed).toBe(1)
    expect(metrics.confirmedPercentage).toBe(33.3)
    expect(metrics.withCoordinates).toBe(0)
  })
})

describe('computeMetrics confirmados frente a con coordenadas', () => {
  it('separa los confirmados (2/5) de los que tienen coordenadas (4/5) en global, grupos y distribucion', () => {
    const batchId = 'g-cinco'
    const batches: ImportBatch[] = [batch(batchId, 'Cinco.xlsx', 'Hoja1', 5)]
    const records: EstablishmentRecord[] = [
      record('r1', 'FOUND', { batchId, result: makeResult() }),
      record('r2', 'MANUALLY_VERIFIED', { batchId, result: makeResult() }),
      record('r3', 'LOW_CONFIDENCE', { batchId, result: makeResult() }),
      record('r4', 'NEEDS_REVIEW', { batchId, result: makeResult() }),
      record('r5', 'NOT_FOUND', { batchId, result: null }),
    ]

    const metrics = computeMetrics({ records, batches })

    expect(metrics.totalRecords).toBe(5)
    expect(metrics.confirmed).toBe(2)
    expect(metrics.confirmedPercentage).toBe(40)
    expect(metrics.withCoordinates).toBe(4)
    expect(metrics.withCoordinatesPercentage).toBe(80)
    expect(metrics.pendingReview).toBe(2)
    expect(metrics.notFound).toBe(1)

    expect(
      metrics.distribution.map((entry) => [entry.key, entry.label, entry.count, entry.percentage]),
    ).toEqual([
      ['confirmed', 'Confirmados', 2, 40],
      ['review', 'Dudosos (revisión)', 2, 40],
      ['notFound', 'No encontrados', 1, 20],
    ])
    expect(metrics.distribution.some((entry) => entry.label === 'Ubicados')).toBe(false)

    expect(metrics.groups).toEqual([
      expect.objectContaining({
        batchId,
        total: 5,
        confirmed: 2,
        confirmedPercentage: 40,
        withCoordinates: 4,
        withCoordinatesPercentage: 80,
        pendingReview: 2,
        notFound: 1,
      }),
    ])
  })
})

describe('computeMetrics resultado por grupo', () => {
  const manual: ImportBatch = {
    id: 'g-manual',
    label: 'Manual — 01/09/2026 10:00',
    source: 'manual',
    sheetName: null,
    importedCount: 3,
    createdAt: FIXED_NOW,
  }

  const batches: ImportBatch[] = [
    batch('g-norte', 'Norte.xlsx', 'Hoja1', 4),
    manual,
    batch('g-vacio', 'Vacío.xlsx', 'Hoja1', 2),
    batch('g-fallos', 'Fallos.xlsx', 'Hoja1', 1),
    batch('g-listo', 'Listo.xlsx', 'Hoja1', 1),
  ]

  const records: EstablishmentRecord[] = [
    record('r1', 'FOUND', { batchId: 'g-norte', result: makeResult() }),
    record('r2', 'MANUALLY_VERIFIED', { batchId: 'g-norte', result: makeResult() }),
    record('r3', 'LOW_CONFIDENCE', { batchId: 'g-norte', result: makeResult() }),
    record('r4', 'NOT_FOUND', { batchId: 'g-norte' }),
    record('r5', 'FOUND', { batchId: 'g-manual', result: makeResult() }),
    record('r6', 'PENDING', { batchId: 'g-manual' }),
    record('r7', 'LOW_CONFIDENCE', { batchId: 'g-manual', result: makeResult() }),
    record('r8', 'ERROR', { batchId: 'g-fallos' }),
    record('r9', 'MANUALLY_VERIFIED', { batchId: 'g-listo', result: makeResult() }),
    record('r10', 'NOT_FOUND', { batchId: 'huerfano' }),
  ]

  it('calcula recuentos y estado a partir de los registros reales de cada grupo', () => {
    const metrics = computeMetrics({ records, batches })
    const byId = new Map(metrics.groups.map((group) => [group.batchId, group]))

    expect(metrics.groups.map((group) => group.batchId)).toEqual([
      'g-norte',
      'g-manual',
      'g-vacio',
      'g-fallos',
      'g-listo',
      'huerfano',
    ])

    expect(byId.get('g-norte')).toMatchObject({
      name: 'Norte.xlsx · Hoja1',
      total: 4,
      confirmed: 2,
      withCoordinates: 3,
      pendingReview: 1,
      pendingProcessing: 0,
      notFound: 1,
      pending: 1,
      confirmedPercentage: 50,
      withCoordinatesPercentage: 75,
      status: 'review',
      statusLabel: 'Requiere revisión',
    })

    // Pendientes suma revisión y procesamiento; el estado manda por procesamiento.
    expect(byId.get('g-manual')).toMatchObject({
      name: 'Manual — 01/09/2026 10:00',
      total: 3,
      confirmed: 1,
      withCoordinates: 2,
      pendingReview: 1,
      pendingProcessing: 1,
      notFound: 0,
      pending: 2,
      confirmedPercentage: 33.3,
      withCoordinatesPercentage: 66.7,
      status: 'pending',
      statusLabel: 'Pendiente de procesar',
    })

    // Un grupo con todos los registros borrados sigue visible, sin datos inventados.
    expect(byId.get('g-vacio')).toMatchObject({
      name: 'Vacío.xlsx · Hoja1',
      total: 0,
      confirmed: 0,
      withCoordinates: 0,
      pending: 0,
      confirmedPercentage: 0,
      withCoordinatesPercentage: 0,
      status: 'empty',
      statusLabel: 'Sin registros',
    })

    // Un error cuenta como no encontrado y exige revisión aunque no haya dudosos.
    expect(byId.get('g-fallos')).toMatchObject({
      total: 1,
      confirmed: 0,
      withCoordinates: 0,
      pendingReview: 0,
      pending: 0,
      notFound: 1,
      confirmedPercentage: 0,
      withCoordinatesPercentage: 0,
      status: 'review',
    })

    expect(byId.get('g-listo')).toMatchObject({
      total: 1,
      confirmed: 1,
      withCoordinates: 1,
      pending: 0,
      confirmedPercentage: 100,
      withCoordinatesPercentage: 100,
      status: 'ready',
      statusLabel: 'Listo',
    })

    // Los registros sin grupo guardado caen en el grupo heredado del dominio.
    expect(byId.get('huerfano')).toMatchObject({
      name: 'Registros anteriores',
      total: 1,
      confirmed: 0,
      withCoordinates: 0,
      notFound: 1,
      pending: 0,
      confirmedPercentage: 0,
      withCoordinatesPercentage: 0,
      status: 'review',
    })
  })

  it('no inventa grupos cuando no hay lotes ni registros', () => {
    expect(computeMetrics({ records: [], batches: [] }).groups).toEqual([])
  })
})

describe('computeMetrics errores recientes', () => {
  it('agrupa los intentos fallidos guardados en record.attempts', () => {
    const metrics = computeMetrics({
      records: [
        record('r1', 'ERROR', {
          attempts: [
            attemptWithError({
              code: 'RATE_LIMITED',
              message: 'Exceso de solicitudes (código NOM-429)',
              reference: 'NOM-429',
            }),
            attemptWithError(
              { code: 'BAD_RESPONSE', message: 'Respuesta 504', reference: 'OVP-504' },
              {
                provider: 'overpass',
                query: {
                  text: 'otra consulta',
                  country: null,
                  usedFields: [],
                  strategy: 1,
                  templateId: 't',
                },
              },
            ),
            attemptWithError(null),
          ],
        }),
      ],
      batches: [],
    })

    expect(metrics.errors).toEqual([
      {
        code: 'NOM-429',
        description: 'Demasiadas peticiones al proveedor (Nominatim)',
        count: 1,
      },
      {
        code: 'OVP-504',
        description: 'El proveedor no respondió a tiempo (Overpass)',
        count: 1,
      },
    ])
  })

  it('agrupa los intentos fallidos guardados en record.result.attempts', () => {
    const metrics = computeMetrics({
      records: [
        record('r1', 'FOUND', {
          result: makeResult({
            attempts: [
              attemptWithError({
                code: 'NETWORK',
                message: 'Sin conexión',
                reference: 'PHO-RED',
              }),
            ],
          }),
        }),
      ],
      batches: [],
    })

    expect(metrics.errors).toEqual([
      {
        code: 'PHO-RED',
        description: 'Sin conexión con el proveedor (Photon)',
        count: 1,
      },
    ])
  })

  it('ignora los intentos sin error, aunque esten guardados en ambos sitios', () => {
    const successAttempt = attemptWithError(null)
    const metrics = computeMetrics({
      records: [
        record('r1', 'FOUND', {
          attempts: [successAttempt],
          result: makeResult({ attempts: [successAttempt] }),
        }),
      ],
      batches: [],
    })

    expect(metrics.errors).toEqual([])
  })

  it('deduplica los mismos intentos presentes en record.attempts y result.attempts', () => {
    const sharedAttempt = attemptWithError({
      code: 'NETWORK',
      message: 'Sin red (código PHO-RED)',
      reference: 'PHO-RED',
    })
    const copiedAttempt: GeocodeAttempt = {
      ...sharedAttempt,
      query: { ...sharedAttempt.query, usedFields: [...sharedAttempt.query.usedFields] },
    }

    const sameReference = computeMetrics({
      records: [
        record('r1', 'FOUND', {
          attempts: [sharedAttempt],
          result: makeResult({ attempts: [sharedAttempt] }),
        }),
      ],
      batches: [],
    })
    expect(sameReference.errors[0]?.count).toBe(1)

    const copiedContent = computeMetrics({
      records: [
        record('r1', 'FOUND', {
          attempts: [sharedAttempt],
          result: makeResult({ attempts: [copiedAttempt] }),
        }),
      ],
      batches: [],
    })
    expect(copiedContent.errors[0]?.count).toBe(1)
  })

  it('cuenta el mismo codigo una vez por cada intento fallido de registros distintos', () => {
    const failure = () =>
      attemptWithError({
        code: 'RATE_LIMITED',
        message: 'Exceso de solicitudes (código NOM-429)',
        reference: 'NOM-429',
      })

    const metrics = computeMetrics({
      records: [
        record('r1', 'ERROR', { attempts: [failure()] }),
        record('r2', 'ERROR', { attempts: [failure()] }),
      ],
      batches: [],
    })

    expect(metrics.errors).toEqual([
      {
        code: 'NOM-429',
        description: 'Demasiadas peticiones al proveedor (Nominatim)',
        count: 2,
      },
    ])
  })

  it('ordena por frecuencia descendente y, en empate, por codigo ascendente', () => {
    const metrics = computeMetrics({
      records: [
        record('r1', 'ERROR', {
          attempts: [
            attemptWithError({ code: 'RATE_LIMITED', message: 'x', reference: 'NOM-429' }),
          ],
        }),
        record('r2', 'ERROR', {
          attempts: [
            attemptWithError({ code: 'BAD_RESPONSE', message: 'x', reference: 'OVP-504' }),
          ],
        }),
        record('r3', 'ERROR', {
          attempts: [attemptWithError({ code: 'NETWORK', message: 'x', reference: 'PHO-RED' })],
        }),
        record('r4', 'ERROR', {
          attempts: [
            attemptWithError({ code: 'RATE_LIMITED', message: 'y', reference: 'NOM-429' }),
          ],
        }),
        record('r5', 'ERROR', {
          attempts: [
            attemptWithError({ code: 'RATE_LIMITED', message: 'z', reference: 'NOM-429' }),
          ],
        }),
        record('r6', 'ERROR', {
          attempts: [
            attemptWithError({ code: 'BAD_RESPONSE', message: 'y', reference: 'OVP-504' }),
          ],
        }),
        record('r7', 'ERROR', {
          attempts: [attemptWithError({ code: 'NETWORK', message: 'y', reference: 'PHO-RED' })],
        }),
      ],
      batches: [],
    })

    expect(metrics.errors.map((error) => [error.code, error.count])).toEqual([
      ['NOM-429', 3],
      ['OVP-504', 2],
      ['PHO-RED', 2],
    ])
  })

  it('extrae el codigo del mensaje si falta reference y no inventa si tampoco aparece', () => {
    const metrics = computeMetrics({
      records: [
        record('r1', 'ERROR', {
          attempts: [
            attemptWithError({
              code: 'RATE_LIMITED',
              message: 'Exceso de solicitudes (código NOM-429)',
            }),
            attemptWithError(
              {
                code: 'TIMEOUT',
                message: 'Sin respuesta a tiempo (codigo PHO-TIMEOUT)',
              },
              { provider: 'photon' },
            ),
            attemptWithError(
              {
                code: 'NETWORK',
                message: 'No se pudo conectar con el proveedor.',
              },
              { provider: 'photon' },
            ),
          ],
        }),
      ],
      batches: [],
    })

    expect(metrics.errors.map((error) => error.code)).toEqual(['NETWORK', 'NOM-429', 'PHO-TIMEOUT'])
    expect(metrics.errors.find((error) => error.code === 'PHO-TIMEOUT')?.description).toBe(
      'El proveedor no respondió a tiempo (Photon)',
    )
    expect(metrics.errors.find((error) => error.code === 'NETWORK')?.description).toBe(
      'Sin conexión con el proveedor',
    )
  })

  it('incluye el ultimo fallo de la sesion, con o sin codigo explicito', () => {
    const withCode = computeMetrics({
      records: [],
      batches: [],
      recentFailure: {
        code: 'OVP-502',
        message: 'Overpass devolvio una respuesta inesperada.',
      },
    })
    expect(withCode.errors).toEqual([
      {
        code: 'OVP-502',
        description: 'El proveedor devolvió una respuesta no válida (Overpass)',
        count: 1,
      },
    ])

    const fromMessage = computeMetrics({
      records: [],
      batches: [],
      recentFailure: {
        message: 'El proveedor no respondio a tiempo. (código NOM-TIMEOUT)',
      },
    })
    expect(fromMessage.errors.map((error) => error.code)).toEqual(['NOM-TIMEOUT'])

    const withoutCode = computeMetrics({
      records: [],
      batches: [],
      recentFailure: { message: 'Fallo sin codigo reconocible.' },
    })
    expect(withoutCode.errors).toEqual([])
  })

  it('suma el ultimo fallo de la sesion al mismo codigo que ya venia de los registros', () => {
    const metrics = computeMetrics({
      records: [
        record('r1', 'ERROR', {
          attempts: [
            attemptWithError({
              code: 'RATE_LIMITED',
              message: 'Exceso de solicitudes (código NOM-429)',
              reference: 'NOM-429',
            }),
          ],
        }),
      ],
      batches: [],
      recentFailure: {
        code: 'NOM-429',
        message: 'Exceso de solicitudes (código NOM-429)',
      },
    })

    expect(metrics.errors[0]).toMatchObject({ code: 'NOM-429', count: 2 })
  })

  it('no filtra nombres, direcciones ni textos de consulta en los errores', () => {
    const metrics = computeMetrics({
      records: [
        record('r1', 'ERROR', {
          fields: {
            ...emptyFields(),
            location_name: 'Local Privado',
            address: 'Calle Secreta 123',
          },
          attempts: [
            attemptWithError(
              {
                code: 'NETWORK',
                message: 'Sin red al buscar Local Privado en Calle Secreta 123 (código PHO-RED)',
                reference: 'PHO-RED',
              },
              {
                query: {
                  text: 'Local Privado Calle Secreta 123',
                  country: null,
                  usedFields: [],
                  strategy: 0,
                  templateId: 't',
                },
              },
            ),
          ],
        }),
      ],
      batches: [],
      recentFailure: {
        message: 'Fallo al buscar Local Privado en Calle Secreta 123 (código NOM-429)',
      },
    })

    const serialized = JSON.stringify(metrics.errors)
    expect(serialized).not.toContain('Local Privado')
    expect(serialized).not.toContain('Calle Secreta')
    expect(serialized).not.toContain('123')
    expect(metrics.errors.map((error) => error.code).sort()).toEqual(['NOM-429', 'PHO-RED'])
  })
})

describe('extractErrorReference', () => {
  it('lee la referencia entre parentesis aunque cambie la tilde o los espacios', () => {
    expect(extractErrorReference('Fallo (código NOM-429)')).toBe('NOM-429')
    expect(extractErrorReference('Fallo (codigo OVP-503)')).toBe('OVP-503')
    expect(extractErrorReference('Fallo ( código pho-red )')).toBe('PHO-RED')
  })

  it('devuelve null si no hay una referencia explicita', () => {
    expect(extractErrorReference('Fallo sin codigo')).toBeNull()
    expect(extractErrorReference('')).toBeNull()
  })
})

describe('describeErrorCode', () => {
  it('traduce los sufijos reales de error a una descripcion legible', () => {
    expect(describeErrorCode('NOM-429')).toBe('Demasiadas peticiones al proveedor (Nominatim)')
    expect(describeErrorCode('NOM-403')).toBe('Acceso denegado por el proveedor (Nominatim)')
    expect(describeErrorCode('NOM-TIMEOUT')).toBe('El proveedor no respondió a tiempo (Nominatim)')
    expect(describeErrorCode('PHO-RED')).toBe('Sin conexión con el proveedor (Photon)')
    expect(describeErrorCode('OVP-RESP')).toBe(
      'El proveedor devolvió una respuesta inesperada (Overpass)',
    )
    expect(describeErrorCode('OVP-504')).toBe('El proveedor no respondió a tiempo (Overpass)')
  })

  it('describe codigos sin prefijo conocido sin inventar proveedor ni causa', () => {
    expect(describeErrorCode('429')).toBe('Demasiadas peticiones al proveedor')
    expect(describeErrorCode('XYZ-999')).toBe('El proveedor respondió con un error')
    expect(describeErrorCode('XYZ-DESCONOCIDO')).toBe('Error del proveedor')
    expect(describeErrorCode('')).toBe('Error del proveedor')
  })
})
