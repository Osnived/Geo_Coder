import type { Country } from '../models/country'
import type { AddressComponents, GeocodeQuery } from '../models/geocode'
import { similarity } from '../rules/similarity'

import { ProviderError, type GeocoderProvider, type ProviderCandidate } from './geocoderProvider'
import {
  businessTypeFor,
  formatAddress,
  parseBrand,
  type DiscoveredPlace,
  type PlaceDiscoveryProvider,
} from './placeDiscovery'

/**
 * Busqueda rapida: una cadena o un local concreto en un pais, sin pasar por
 * carga de archivos ni por el procesamiento por lotes.
 *
 * - Cadena: primero Overpass por marca (la lista completa de la marca). Si
 *   falla o no devuelve nada, se busca por nombre en Nominatim y, si tampoco,
 *   en Photon filtrando por pais. En esos caso la lista puede estar incompleta
 *   y se avisa.
 * - Local concreto: Nominatim por nombre y, si falla o no da nada, Photon como
 *   respaldo. Los resultados se ordenan del mas parecido al menos.
 *
 * Las dependencias se inyectan: este modulo no conoce red, React ni el store.
 */

export type QuickSearchMode = 'chain' | 'place'

export type QuickSearchSource = 'overpass' | 'nominatim' | 'photon'

export interface QuickSearchInput {
  readonly text: string
  readonly country: Country
  readonly city?: string | undefined
  readonly mode: QuickSearchMode
}

export interface QuickSearchResult {
  readonly id: string
  readonly name: string
  readonly address: string
  readonly city: string
  readonly region: string
  readonly postalCode: string
  readonly components: AddressComponents
  readonly latitude: number
  readonly longitude: number
  readonly source: QuickSearchSource
  /** Texto legible de la fuente, p. ej. "Overpass · OpenStreetMap". */
  readonly sourceLabel: string
  readonly businessType?: string | undefined
  /** Etiquetas originales de OpenStreetMap, cuando la fuente las trae. */
  readonly tags?: Readonly<Record<string, string>> | undefined
  /** Identificador de OSM ("node/123"), cuando se conoce. */
  readonly osmId?: string | undefined
}

export interface QuickSearchError {
  readonly provider: string
  /** Mensaje del proveedor, sin el codigo de referencia. */
  readonly message: string
  /** Codigo corto estable, p. ej. "OVP-504", si el error lo trae. */
  readonly reference?: string | undefined
}

export interface QuickSearchOutcome {
  readonly results: readonly QuickSearchResult[]
  /** Fuente que aporto los resultados, o null si no hubo ninguno. */
  readonly source: QuickSearchSource | null
  /** True si se recurrio a un respaldo y la lista puede no ser completa. */
  readonly incomplete: boolean
  /** Aviso para la persona sobre la lista; null si no hace falta. */
  readonly warning: string | null
  /** Proveedores consultados, en orden. */
  readonly attempted: readonly string[]
  /** Fallos de proveedores o de validacion, en orden de intento. */
  readonly errors: readonly QuickSearchError[]
  readonly searchedAt: string
}

export interface QuickSearchDeps {
  readonly discover?: PlaceDiscoveryProvider | undefined
  readonly nominatim?: GeocoderProvider | undefined
  readonly photon?: GeocoderProvider | undefined
  readonly now?: (() => string) | undefined
  readonly signal?: AbortSignal | undefined
  readonly onRetry?: ((attempt: number, total: number) => void) | undefined
}

/** Maximo de candidatos por consulta a los geocodificadores. */
export const QUICK_SEARCH_LIMIT = 25

/** Plantilla comun de las consultas de la busqueda rapida. */
export const QUICK_SEARCH_TEMPLATE_ID = 'quick-search'

export const QUICK_SEARCH_SOURCE_LABELS: Readonly<Record<QuickSearchSource, string>> = {
  overpass: 'Overpass · OpenStreetMap',
  nominatim: 'Nominatim · OpenStreetMap',
  photon: 'Photon · OpenStreetMap',
}

/** Atribucion que acompana a todo resultado guardado desde la busqueda rapida. */
export const QUICK_SEARCH_ATTRIBUTION =
  'Datos © colaboradores de OpenStreetMap, licencia ODbL (https://www.openstreetmap.org/copyright).'

/** Nota para resultados geocodificados por nombre: no se verificaron a mano. */
export const QUICK_SEARCH_NOTE =
  'Resultado de la búsqueda rápida en OpenStreetMap; no se confirmó manualmente.'

export const QUICK_SEARCH_EMPTY_MESSAGE =
  'Escribe el nombre de una cadena o de un local antes de buscar.'

export const QUICK_SEARCH_INVALID_BRAND_MESSAGE =
  'La marca debe tener de 2 a 60 caracteres: letras, números, espacios, apóstrofes o guiones. Para buscar un local concreto con otro nombre, elige «Local concreto».'

/** Mensaje visible de un error, con su codigo de referencia si lo tiene. */
export function describeQuickSearchError(error: QuickSearchError): string {
  return error.reference ? `${error.message} (código ${error.reference})` : error.message
}

function toQuickSearchError(error: unknown, fallbackProvider: string): QuickSearchError {
  if (error instanceof ProviderError) {
    return {
      provider: error.provider || fallbackProvider,
      message: error.message,
      reference: error.reference,
    }
  }
  if (error instanceof Error) {
    return { provider: fallbackProvider, message: error.message }
  }
  return { provider: fallbackProvider, message: 'Error desconocido del proveedor.' }
}

function isAbortError(error: unknown, signal: AbortSignal | undefined): boolean {
  if (signal?.aborted === true) return true
  if (error instanceof ProviderError) return error.code === 'ABORTED'
  return error instanceof Error && error.name === 'AbortError'
}

function readProperty(source: unknown, key: string): unknown {
  if (typeof source !== 'object' || source === null) return undefined
  return (source as Readonly<Record<string, unknown>>)[key]
}

/** Identificador de OSM a partir del crudo del proveedor, si lo trae. */
function osmIdFromRaw(raw: unknown): string | undefined {
  const candidates = [raw, readProperty(raw, 'properties')]
  for (const source of candidates) {
    const type = readProperty(source, 'osm_type')
    const id = readProperty(source, 'osm_id')
    if (
      typeof type === 'string' &&
      type !== '' &&
      (typeof id === 'string' || typeof id === 'number') &&
      String(id) !== ''
    ) {
      return `${type}/${String(id)}`
    }
  }
  return undefined
}

function hasAddressParts(components: AddressComponents): boolean {
  return Boolean(
    components.street ||
    components.houseNumber ||
    components.city ||
    components.region ||
    components.postalCode,
  )
}

function resultId(
  source: QuickSearchSource,
  osmId: string | undefined,
  latitude: number,
  longitude: number,
): string {
  return osmId ? `${source}:${osmId}` : `${source}:${latitude.toFixed(5)},${longitude.toFixed(5)}`
}

function fromDiscoveredPlace(place: DiscoveredPlace, country: Country): QuickSearchResult {
  const components: AddressComponents = {
    ...place.components,
    country: place.components.country || country.name,
    countryCode: place.components.countryCode || country.code.toUpperCase(),
  }
  // Si la fuente solo trae el pais, no se inventa una direccion con el nombre
  // del pais a secas.
  const address = hasAddressParts(place.components) ? formatAddress(components) : ''

  return {
    id: resultId('overpass', place.osmId, place.latitude, place.longitude),
    name: place.name.trim() || place.brand.trim(),
    address,
    city: components.city,
    region: components.region,
    postalCode: components.postalCode,
    components,
    latitude: place.latitude,
    longitude: place.longitude,
    source: 'overpass',
    sourceLabel: QUICK_SEARCH_SOURCE_LABELS.overpass,
    businessType: place.businessType || undefined,
    tags: place.tags,
    osmId: place.osmId,
  }
}

function fromCandidate(candidate: ProviderCandidate, source: QuickSearchSource): QuickSearchResult {
  const components = candidate.components
  const osmId = osmIdFromRaw(candidate.raw)
  const name = candidate.name.trim() || (candidate.address.split(',')[0] ?? '').trim()
  const formatted = hasAddressParts(components) ? formatAddress(components) : ''
  const category = candidate.category.trim()

  return {
    id: resultId(source, osmId, candidate.latitude, candidate.longitude),
    name,
    address: candidate.address.trim() || formatted,
    city: components.city,
    region: components.region,
    postalCode: components.postalCode,
    components,
    latitude: candidate.latitude,
    longitude: candidate.longitude,
    source,
    sourceLabel: QUICK_SEARCH_SOURCE_LABELS[source],
    businessType: category !== '' ? businessTypeFor(category) : undefined,
    tags: undefined,
    osmId,
  }
}

/**
 * Quita repetidos de la misma fuente: mismo identificador de OSM o mismas
 * coordenadas. Conserva la primera aparicion, que es la de mayor relevancia.
 */
export function dedupeQuickSearchResults(
  results: readonly QuickSearchResult[],
): QuickSearchResult[] {
  const seenIds = new Set<string>()
  const seenPoints = new Set<string>()
  const unique: QuickSearchResult[] = []

  for (const result of results) {
    const pointKey = `${result.source}|${result.latitude.toFixed(5)},${result.longitude.toFixed(5)}`
    const idKey = result.osmId ? `${result.source}|${result.osmId}` : null
    if (seenPoints.has(pointKey)) continue
    if (idKey !== null && seenIds.has(idKey)) continue

    seenPoints.add(pointKey)
    if (idKey !== null) seenIds.add(idKey)
    unique.push(result)
  }

  return unique
}

/**
 * Ordena por semejanza descendente con el texto buscado. En empate conserva el
 * orden original (el ranking del proveedor).
 */
export function sortByQuickSearchSimilarity(
  searchedText: string,
  results: readonly QuickSearchResult[],
): QuickSearchResult[] {
  return results
    .map((result, index) => ({
      result,
      index,
      score: similarity(searchedText, result.name !== '' ? result.name : result.address),
    }))
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .map((entry) => entry.result)
}

/** Solo se descarta un candidato de Photon si su pais se conoce y no coincide. */
function matchesCountry(candidate: ProviderCandidate, country: Country): boolean {
  const candidateCode = candidate.components.countryCode.trim().toUpperCase()
  if (candidateCode === '') return true
  return candidateCode === country.code.trim().toUpperCase()
}

function queryText(parts: readonly string[]): string {
  return parts
    .map((part) => part.trim())
    .filter((part) => part !== '')
    .join(', ')
}

function searchQuery(text: string, country: Country, strategy: number): GeocodeQuery {
  return {
    text,
    country,
    usedFields: [],
    strategy,
    templateId: QUICK_SEARCH_TEMPLATE_ID,
  }
}

function emptyOutcome(
  attempted: readonly string[],
  errors: readonly QuickSearchError[],
  searchedAt: string,
  searchedText: string,
  countryName: string,
): QuickSearchOutcome {
  const incomplete = errors.length > 0
  return {
    results: [],
    source: null,
    incomplete,
    warning: incomplete
      ? `No se encontraron resultados en los buscadores consultados para «${searchedText}» en ${countryName}.`
      : `No se encontró ningún local ni cadena que coincida con «${searchedText}» en ${countryName}.`,
    attempted,
    errors,
    searchedAt,
  }
}

function cancelledOutcome(
  attempted: readonly string[],
  errors: readonly QuickSearchError[],
  searchedAt: string,
): QuickSearchOutcome {
  return {
    results: [],
    source: null,
    incomplete: false,
    warning: null,
    attempted,
    errors,
    searchedAt,
  }
}

/**
 * Valida la entrada y devuelve el mensaje de error, o null si es valida.
 *
 * En modo cadena el texto debe pasar `parseBrand`; en modo local concreto basta
 * con que no este vacio.
 */
export function validateQuickSearchInput(input: QuickSearchInput): string | null {
  const text = input.text.trim()
  if (text === '') return QUICK_SEARCH_EMPTY_MESSAGE
  if (input.mode === 'chain' && parseBrand(text) === null) {
    return QUICK_SEARCH_INVALID_BRAND_MESSAGE
  }
  return null
}

interface SearchContext {
  readonly text: string
  readonly city: string
  readonly country: Country
  readonly deps: QuickSearchDeps
  readonly errors: QuickSearchError[]
  readonly attempted: string[]
  readonly now: () => string
}

async function searchChain(context: SearchContext): Promise<QuickSearchOutcome> {
  const { text, city, country, deps, errors, attempted, now } = context
  const { signal } = deps
  const cancelled = (): boolean => signal?.aborted === true

  // 1. Overpass: descubrimiento por marca.
  let overpassReason = 'no está disponible'
  if (deps.discover) {
    const providerName = deps.discover.name || 'overpass'
    attempted.push('overpass')
    try {
      const places = await deps.discover.discover(
        { brand: text, country },
        {
          ...(signal ? { signal } : {}),
          ...(deps.onRetry ? { onRetry: deps.onRetry } : {}),
        },
      )
      if (cancelled()) return cancelledOutcome(attempted, errors, now())
      const results = dedupeQuickSearchResults(
        places.map((place) => fromDiscoveredPlace(place, country)),
      )
      if (results.length > 0) {
        return {
          results,
          source: 'overpass',
          incomplete: false,
          warning: null,
          attempted,
          errors,
          searchedAt: now(),
        }
      }
      overpassReason = 'no encontró locales de esa marca'
    } catch (error) {
      if (isAbortError(error, signal)) return cancelledOutcome(attempted, errors, now())
      errors.push(toQuickSearchError(error, providerName))
      overpassReason = 'no respondió'
    }
  }

  // 2. Nominatim por nombre, acotado al pais con `countrycodes`.
  let nominatimReason = 'no está disponible'
  if (deps.nominatim) {
    const providerName = deps.nominatim.name || 'nominatim'
    attempted.push('nominatim')
    try {
      const candidates = await deps.nominatim.search(
        searchQuery(queryText([text, city]), country, 0),
        {
          limit: QUICK_SEARCH_LIMIT,
          ...(signal ? { signal } : {}),
        },
      )
      if (cancelled()) return cancelledOutcome(attempted, errors, now())
      const results = dedupeQuickSearchResults(
        candidates.map((candidate) => fromCandidate(candidate, 'nominatim')),
      )
      if (results.length > 0) {
        return {
          results,
          source: 'nominatim',
          incomplete: true,
          warning: `La lista puede estar incompleta: Overpass ${overpassReason} y se buscó por nombre en Nominatim (${country.name}).`,
          attempted,
          errors,
          searchedAt: now(),
        }
      }
      nominatimReason = 'no devolvió resultados'
    } catch (error) {
      if (isAbortError(error, signal)) return cancelledOutcome(attempted, errors, now())
      errors.push(toQuickSearchError(error, providerName))
      nominatimReason = 'no respondió'
    }
  }

  // 3. Photon por nombre, con el pais en el texto y filtro posterior por codigo.
  if (deps.photon) {
    const providerName = deps.photon.name || 'photon'
    attempted.push('photon')
    try {
      const candidates = await deps.photon.search(
        searchQuery(queryText([text, city, country.name]), country, 1),
        {
          limit: QUICK_SEARCH_LIMIT,
          ...(signal ? { signal } : {}),
        },
      )
      if (cancelled()) return cancelledOutcome(attempted, errors, now())
      const results = dedupeQuickSearchResults(
        candidates
          .filter((candidate) => matchesCountry(candidate, country))
          .map((candidate) => fromCandidate(candidate, 'photon')),
      )
      if (results.length > 0) {
        return {
          results,
          source: 'photon',
          incomplete: true,
          warning: `La lista puede estar incompleta: ni Overpass ni Nominatim devolvieron resultados (${nominatimReason}), así que se buscó por nombre en Photon y se filtró por país (${country.name}).`,
          attempted,
          errors,
          searchedAt: now(),
        }
      }
    } catch (error) {
      if (isAbortError(error, signal)) return cancelledOutcome(attempted, errors, now())
      errors.push(toQuickSearchError(error, providerName))
    }
  }

  return emptyOutcome(attempted, errors, now(), text, country.name)
}

async function searchPlace(context: SearchContext): Promise<QuickSearchOutcome> {
  const { text, city, country, deps, errors, attempted, now } = context
  const { signal } = deps
  const cancelled = (): boolean => signal?.aborted === true

  // 1. Nominatim por nombre y ciudad, acotado al pais.
  let nominatimReason = 'no está disponible'
  if (deps.nominatim) {
    const providerName = deps.nominatim.name || 'nominatim'
    attempted.push('nominatim')
    try {
      const candidates = await deps.nominatim.search(
        searchQuery(queryText([text, city]), country, 0),
        {
          limit: QUICK_SEARCH_LIMIT,
          ...(signal ? { signal } : {}),
        },
      )
      if (cancelled()) return cancelledOutcome(attempted, errors, now())
      const results = sortByQuickSearchSimilarity(
        text,
        dedupeQuickSearchResults(
          candidates.map((candidate) => fromCandidate(candidate, 'nominatim')),
        ),
      )
      if (results.length > 0) {
        return {
          results,
          source: 'nominatim',
          incomplete: false,
          warning: null,
          attempted,
          errors,
          searchedAt: now(),
        }
      }
      nominatimReason = 'no devolvió resultados'
    } catch (error) {
      if (isAbortError(error, signal)) return cancelledOutcome(attempted, errors, now())
      errors.push(toQuickSearchError(error, providerName))
      nominatimReason = 'no respondió'
    }
  }

  // 2. Photon como respaldo, con filtro por pais y orden por semejanza.
  if (deps.photon) {
    const providerName = deps.photon.name || 'photon'
    attempted.push('photon')
    try {
      const candidates = await deps.photon.search(
        searchQuery(queryText([text, city, country.name]), country, 1),
        {
          limit: QUICK_SEARCH_LIMIT,
          ...(signal ? { signal } : {}),
        },
      )
      if (cancelled()) return cancelledOutcome(attempted, errors, now())
      const results = sortByQuickSearchSimilarity(
        text,
        dedupeQuickSearchResults(
          candidates
            .filter((candidate) => matchesCountry(candidate, country))
            .map((candidate) => fromCandidate(candidate, 'photon')),
        ),
      )
      if (results.length > 0) {
        return {
          results,
          source: 'photon',
          incomplete: true,
          warning: `La lista puede estar incompleta: se usó Photon como respaldo porque Nominatim ${nominatimReason}, y se filtró por país (${country.name}).`,
          attempted,
          errors,
          searchedAt: now(),
        }
      }
    } catch (error) {
      if (isAbortError(error, signal)) return cancelledOutcome(attempted, errors, now())
      errors.push(toQuickSearchError(error, providerName))
    }
  }

  return emptyOutcome(attempted, errors, now(), text, country.name)
}

/**
 * Ejecuta la busqueda rapida completa. Nunca lanza por fallos de proveedores:
 * los devuelve en `errors` junto con lo que se haya podido encontrar.
 */
export async function quickSearch(
  input: QuickSearchInput,
  deps: QuickSearchDeps = {},
): Promise<QuickSearchOutcome> {
  const now = deps.now ?? (() => new Date().toISOString())
  const validation = validateQuickSearchInput(input)
  if (validation !== null) {
    return {
      results: [],
      source: null,
      incomplete: false,
      warning: null,
      attempted: [],
      errors: [{ provider: 'validación', message: validation }],
      searchedAt: now(),
    }
  }
  if (deps.signal?.aborted === true) {
    return cancelledOutcome([], [], now())
  }

  const cleanText = input.text.trim().replace(/\s+/g, ' ')
  const text = input.mode === 'chain' ? (parseBrand(cleanText) ?? cleanText) : cleanText
  const context: SearchContext = {
    text,
    city: (input.city ?? '').trim(),
    country: input.country,
    deps,
    errors: [],
    attempted: [],
    now,
  }

  return input.mode === 'chain' ? searchChain(context) : searchPlace(context)
}
