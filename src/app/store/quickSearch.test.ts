import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { emptyComponents, type AddressComponents } from '@/domain/models/geocode'
import { makeRecord } from '@/test/factories'
import {
  ProviderError,
  type GeocoderProvider,
  type ProviderCandidate,
} from '@/domain/services/geocoderProvider'
import {
  DISCOVERY_NOTE,
  type DiscoveredPlace,
  type PlaceDiscoveryProvider,
} from '@/domain/services/placeDiscovery'
import {
  QUICK_SEARCH_ATTRIBUTION,
  QUICK_SEARCH_NOTE,
  type QuickSearchInput,
} from '@/domain/services/quickSearch'
import { createInMemoryRepository } from '@/infrastructure/storage'

import { setDiscoveryProvider } from './discovery'
import { setProviders } from './geocoder'
import { runQuickSearch, saveQuickSearchResults } from './quickSearch'
import { getRepository, setRepository } from './repository'
import { useAppStore } from './useAppStore'

const COLOMBIA = { name: 'Colombia', code: 'CO' }
const NOW = '2026-12-22T10:00:00.000Z'
const INITIAL = useAppStore.getState()

const CHAIN_INPUT: QuickSearchInput = {
  text: 'Starbucks Coffee',
  country: COLOMBIA,
  city: 'Bogotá',
  mode: 'chain',
}

function components(overrides: Partial<AddressComponents> = {}): AddressComponents {
  return {
    ...emptyComponents(),
    city: 'Bogotá',
    region: 'Bogotá',
    postalCode: '110111',
    country: 'Colombia',
    countryCode: 'CO',
    ...overrides,
  }
}

const PLACE: DiscoveredPlace = {
  osmId: 'node/100',
  name: 'Starbucks Coffee Unicentro',
  brand: 'Starbucks Coffee',
  businessType: 'Cafetería',
  latitude: 4.717,
  longitude: -74.062,
  components: components({ street: 'Carrera 15', houseNumber: '123' }),
  enrichedAddress: false,
  tags: {
    name: 'Starbucks Coffee Unicentro',
    brand: 'Starbucks Coffee',
    amenity: 'cafe',
  },
}

function fakeDiscovery(discoverImpl: () => Promise<DiscoveredPlace[]>): PlaceDiscoveryProvider {
  return { name: 'overpass', discover: vi.fn(discoverImpl) }
}

function fakeNominatim(candidates: ProviderCandidate[]): GeocoderProvider {
  return {
    name: 'nominatim',
    requestsPerSecond: 1,
    search: vi.fn(() => Promise.resolve(candidates)),
  }
}

const CANDIDATE: ProviderCandidate = {
  latitude: 4.711,
  longitude: -74.0721,
  name: 'Starbucks Coffee',
  address: 'Carrera 7 # 71-21, Bogotá, Colombia',
  components: components({ street: 'Carrera 7', houseNumber: '71-21', postalCode: '110231' }),
  category: 'cafe',
  rank: 0,
  raw: { osm_type: 'node', osm_id: 123 },
}

function sequentialIds(prefix = 'id'): () => string {
  let counter = 0
  return () => {
    counter += 1
    return `${prefix}-${String(counter)}`
  }
}

beforeEach(() => {
  setRepository(createInMemoryRepository())
  useAppStore.setState({
    ...INITIAL,
    records: [],
    batches: [],
    activeManualBatchId: null,
    country: null,
  })
  setDiscoveryProvider(null)
  setProviders(null)
})

afterEach(() => {
  setDiscoveryProvider(null)
  setProviders(null)
})

describe('runQuickSearch', () => {
  it('consulta el proveedor de descubrimiento configurado y devuelve los resultados', async () => {
    const discover = vi.fn(() => Promise.resolve([PLACE]))
    setDiscoveryProvider({ name: 'overpass', discover })

    const outcome = await runQuickSearch(CHAIN_INPUT)

    expect(discover).toHaveBeenCalledTimes(1)
    expect(outcome.source).toBe('overpass')
    expect(outcome.results).toHaveLength(1)
    expect(outcome.results[0]?.name).toBe('Starbucks Coffee Unicentro')
  })

  it('si Overpass falla, usa el respaldo de geocodificadores configurado', async () => {
    setDiscoveryProvider(
      fakeDiscovery(() =>
        Promise.reject(
          new ProviderError('overpass', 'BAD_RESPONSE', 'Respuesta 504 del proveedor.', true, {
            status: 504,
          }),
        ),
      ),
    )
    setProviders([fakeNominatim([CANDIDATE]), fakeNominatim([])])

    const outcome = await runQuickSearch(CHAIN_INPUT)

    expect(outcome.source).toBe('nominatim')
    expect(outcome.incomplete).toBe(true)
    expect(outcome.warning).toContain('La lista puede estar incompleta')
    expect(outcome.errors[0]?.reference).toBe('OVP-504')
    expect(outcome.results[0]?.name).toBe('Starbucks Coffee')
  })
})

describe('saveQuickSearchResults', () => {
  it('crea un grupo osm y registros FOUND, los persiste y los añade al estado', async () => {
    const discover = vi.fn(() => Promise.resolve([PLACE]))
    setDiscoveryProvider({ name: 'overpass', discover })
    const outcome = await runQuickSearch(CHAIN_INPUT)

    const existing = makeRecord({ location_name: 'Existente' })
    useAppStore.setState({ records: [existing], batches: [] })

    const count = await saveQuickSearchResults(CHAIN_INPUT, outcome.results, {
      newId: sequentialIds('quick'),
      now: () => NOW,
    })

    expect(count).toBe(1)
    const state = useAppStore.getState()
    expect(state.records).toHaveLength(2)
    expect(state.records[0]).toBe(existing)
    expect(state.batches).toHaveLength(1)

    const batch = state.batches[0]!
    expect(batch).toMatchObject({
      id: 'quick-1',
      label: 'Starbucks Coffee · Colombia',
      source: 'osm',
      importedCount: 1,
      createdAt: NOW,
    })

    const record = state.records[1]!
    expect(record).toMatchObject({
      id: 'quick-2',
      source: 'osm',
      batchId: batch.id,
      status: 'FOUND',
      createdAt: NOW,
      updatedAt: NOW,
      fields: {
        client: 'Starbucks Coffee',
        business_type: 'Cafetería',
        location_name: 'Starbucks Coffee Unicentro',
        address: 'Carrera 15 123',
        city: 'Bogotá',
        region: 'Bogotá',
        postal_code: '110111',
        country: 'Colombia',
      },
      original: {
        'OSM id': 'node/100',
        name: 'Starbucks Coffee Unicentro',
        brand: 'Starbucks Coffee',
        amenity: 'cafe',
      },
    })
    expect(record.result).toMatchObject({
      latitude: 4.717,
      longitude: -74.062,
      matchedName: 'Starbucks Coffee Unicentro',
      matchedAddress: 'Carrera 15 123, Bogotá, Bogotá, 110111, Colombia',
      provider: 'overpass',
      confidence: 1,
      queryUsed: 'OpenStreetMap: Starbucks Coffee, Colombia',
      manuallyVerified: false,
      candidates: [],
      attempts: [],
      resolvedAt: NOW,
    })
    expect(record.result?.components).toMatchObject({
      street: 'Carrera 15',
      houseNumber: '123',
      city: 'Bogotá',
      country: 'Colombia',
      countryCode: 'CO',
    })
    expect(record.result?.notes).toContain(DISCOVERY_NOTE)
    expect(record.result?.notes).toContain(QUICK_SEARCH_ATTRIBUTION)
    expect(record.result?.notes.join(' ')).toContain('OpenStreetMap')
    expect(record.result?.notes.join(' ')).toContain('ODbL')

    const repository = getRepository()
    expect(await repository.loadBatches()).toEqual([batch])
    const persisted = await repository.loadAll()
    expect(persisted).toHaveLength(1)
    expect(persisted[0]).toMatchObject({
      id: record.id,
      source: 'osm',
      batchId: batch.id,
      status: 'FOUND',
      fields: record.fields,
    })
    expect(persisted[0]?.result).toMatchObject(record.result ?? {})
  })

  it('guarda solo los resultados elegidos y respeta el recuento real', async () => {
    setDiscoveryProvider(
      fakeDiscovery(() =>
        Promise.resolve([
          PLACE,
          {
            ...PLACE,
            osmId: 'node/101',
            name: 'Starbucks Coffee Norte',
            latitude: 4.75,
            longitude: -74.05,
          },
        ]),
      ),
    )
    const outcome = await runQuickSearch(CHAIN_INPUT)
    expect(outcome.results).toHaveLength(2)

    const count = await saveQuickSearchResults(CHAIN_INPUT, outcome.results.slice(0, 1), {
      newId: sequentialIds('sel'),
      now: () => NOW,
    })

    expect(count).toBe(1)
    const state = useAppStore.getState()
    expect(state.records).toHaveLength(1)
    expect(state.records[0]?.fields.location_name).toBe('Starbucks Coffee Unicentro')
    expect(state.batches[0]?.importedCount).toBe(1)
  })

  it('con un respaldo de geocodificación usa la nota y el proveedor de esa fuente', async () => {
    setDiscoveryProvider(fakeDiscovery(() => Promise.resolve([])))
    setProviders([fakeNominatim([CANDIDATE]), fakeNominatim([])])
    const outcome = await runQuickSearch(CHAIN_INPUT)
    expect(outcome.source).toBe('nominatim')

    const count = await saveQuickSearchResults(CHAIN_INPUT, outcome.results, {
      newId: sequentialIds('geo'),
      now: () => NOW,
    })

    expect(count).toBe(1)
    const record = useAppStore.getState().records[0]!
    expect(record.source).toBe('osm')
    expect(record.fields.client).toBe('Starbucks Coffee')
    expect(record.fields.address).toBe('Carrera 7 71-21')
    expect(record.result?.provider).toBe('nominatim')
    expect(record.result?.notes).toContain(QUICK_SEARCH_NOTE)
    expect(record.result?.notes).toContain(QUICK_SEARCH_ATTRIBUTION)
    expect(record.result?.queryUsed).toBe('Starbucks Coffee, Bogotá, Colombia (nominatim)')
    expect(record.original).toEqual({ 'OSM id': 'node/123' })
  })

  it('no guarda nada si la selección está vacía', async () => {
    const count = await saveQuickSearchResults(CHAIN_INPUT, [], {
      newId: sequentialIds('x'),
      now: () => NOW,
    })

    expect(count).toBe(0)
    expect(useAppStore.getState().records).toEqual([])
    expect(useAppStore.getState().batches).toEqual([])
    expect(await getRepository().loadAll()).toEqual([])
  })
})
