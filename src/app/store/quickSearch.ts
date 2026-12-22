import { createDiscoveryBatch } from '@/domain/models/batch'
import type { NormalizedFields } from '@/domain/models/fields'
import type { AddressComponents, GeocodeResult } from '@/domain/models/geocode'
import { createRecord, type EstablishmentRecord } from '@/domain/models/record'
import { DISCOVERY_NOTE, formatAddress, streetLine } from '@/domain/services/placeDiscovery'
import {
  QUICK_SEARCH_ATTRIBUTION,
  QUICK_SEARCH_NOTE,
  quickSearch,
  type QuickSearchInput,
  type QuickSearchOutcome,
  type QuickSearchResult,
} from '@/domain/services/quickSearch'
import { newId, nowIso } from '@/shared/id'

import { getDiscoveryProvider } from './discovery'
import { getProviders } from './geocoder'
import { getRepository } from './repository'
import { useAppStore } from './useAppStore'

/**
 * Orquestacion de la busqueda rapida: proveedores reales con su cache,
 * limitador y codigos de error, y guardado de los resultados elegidos como un
 * grupo nuevo de OpenStreetMap.
 */

/** Ejecuta la busqueda rapida contra los proveedores configurados en la app. */
export function runQuickSearch(
  input: QuickSearchInput,
  options: { readonly signal?: AbortSignal | undefined } = {},
): Promise<QuickSearchOutcome> {
  const [nominatim, photon] = getProviders(true)
  return quickSearch(input, {
    discover: getDiscoveryProvider(),
    ...(nominatim ? { nominatim } : {}),
    ...(photon ? { photon } : {}),
    now: nowIso,
    ...(options.signal ? { signal: options.signal } : {}),
  })
}

export interface QuickSearchRecordOptions {
  readonly batchId: string
  readonly newId: () => string
  readonly now: () => string
}

function cleanText(text: string): string {
  return text.trim().replace(/\s+/g, ' ')
}

function normalizeComponents(
  result: QuickSearchResult,
  input: QuickSearchInput,
): AddressComponents {
  return {
    ...result.components,
    country: result.components.country || input.country.name,
    countryCode: result.components.countryCode || input.country.code.toUpperCase(),
  }
}

function notesFor(result: QuickSearchResult): readonly string[] {
  return result.source === 'overpass'
    ? [DISCOVERY_NOTE, QUICK_SEARCH_ATTRIBUTION]
    : [QUICK_SEARCH_NOTE, QUICK_SEARCH_ATTRIBUTION]
}

function queryUsedFor(input: QuickSearchInput, result: QuickSearchResult): string {
  const text = cleanText(input.text)
  if (result.source === 'overpass') {
    return `OpenStreetMap: ${text}, ${input.country.name}`
  }
  const parts = [text, cleanText(input.city ?? '')].filter((part) => part !== '')
  return `${parts.join(', ')}, ${input.country.name} (${result.source})`
}

/**
 * Convierte resultados de la busqueda rapida en registros listos para guardar.
 *
 * Salen como `osm` (atribucion a OpenStreetMap), ya `FOUND` y con su resultado
 * completo, igual que los locales descubiertos por marca. No pasan por el
 * procesamiento por lotes.
 */
export function buildQuickSearchRecords(
  input: QuickSearchInput,
  results: readonly QuickSearchResult[],
  options: QuickSearchRecordOptions,
): EstablishmentRecord[] {
  const searchedText = cleanText(input.text)

  return results.map((result) => {
    const timestamp = options.now()
    const components = normalizeComponents(result, input)
    const brand = result.source === 'overpass' ? (result.tags?.brand ?? '').trim() : ''

    const fields: NormalizedFields = {
      client: brand || searchedText,
      business_type: result.businessType ?? '',
      location_name: result.name,
      address: streetLine(components) || result.address,
      city: result.city,
      region: result.region,
      postal_code: result.postalCode,
      country: input.country.name,
    }

    const resolved: GeocodeResult = {
      latitude: result.latitude,
      longitude: result.longitude,
      matchedName: result.name,
      matchedAddress: result.address || formatAddress(components),
      provider: result.source,
      confidence: 1,
      queryUsed: queryUsedFor(input, result),
      manuallyVerified: false,
      components,
      candidates: [],
      attempts: [],
      notes: notesFor(result),
      resolvedAt: timestamp,
    }

    const original: Record<string, unknown> = {}
    if (result.osmId) original['OSM id'] = result.osmId
    if (result.tags) {
      for (const [key, value] of Object.entries(result.tags)) {
        if (key !== 'OSM id') original[key] = value
      }
    }
    if (Object.keys(original).length === 0) {
      original.Fuente = result.sourceLabel
    }

    const record = createRecord({
      id: options.newId(),
      source: 'osm',
      batchId: options.batchId,
      fields,
      original,
      timestamp,
    })

    return { ...record, status: 'FOUND' as const, result: resolved }
  })
}

export interface SaveQuickSearchOptions {
  readonly newId?: (() => string) | undefined
  readonly now?: (() => string) | undefined
}

/**
 * Guarda los resultados elegidos como un grupo nuevo de OpenStreetMap.
 *
 * Persiste el grupo y los registros en el repositorio y los anade al estado
 * global para que aparezcan en Datos, Metricas, Mapa y Exportar. Devuelve
 * cuantos registros guardo (0 si la seleccion estaba vacia).
 */
export async function saveQuickSearchResults(
  input: QuickSearchInput,
  results: readonly QuickSearchResult[],
  options: SaveQuickSearchOptions = {},
): Promise<number> {
  if (results.length === 0) return 0

  const createdAt = (options.now ?? nowIso)()
  const makeId = options.newId ?? newId
  const batchId = makeId()
  const records = buildQuickSearchRecords(input, results, {
    batchId,
    newId: makeId,
    now: () => createdAt,
  })

  const batch = createDiscoveryBatch({
    id: batchId,
    brand: cleanText(input.text),
    countryName: input.country.name,
    importedCount: records.length,
    createdAt,
  })

  const repository = getRepository()
  await repository.saveBatch(batch)
  await repository.addMany(records)

  useAppStore.setState((state) => ({
    records: [...state.records, ...records],
    batches: [...state.batches, batch],
  }))

  return records.length
}
