import { describe, expect, it, vi } from 'vitest'

import type { AddressComponents, GeocodeQuery } from '../models/geocode'
import { emptyComponents } from '../models/geocode'

import {
  ProviderError,
  type GeocoderProvider,
  type ProviderCandidate,
  type SearchOptions,
} from './geocoderProvider'
import type { DiscoveredPlace, PlaceDiscoveryProvider } from './placeDiscovery'
import {
  describeQuickSearchError,
  QUICK_SEARCH_ATTRIBUTION,
  QUICK_SEARCH_LIMIT,
  QUICK_SEARCH_TEMPLATE_ID,
  quickSearch,
  QUICK_SEARCH_EMPTY_MESSAGE,
  type QuickSearchInput,
} from './quickSearch'

const COLOMBIA = { name: 'Colombia', code: 'CO' }
const NOW = '2026-12-22T10:00:00.000Z'

const CHAIN_INPUT: QuickSearchInput = {
  text: 'Starbucks Coffee',
  country: COLOMBIA,
  city: 'Bogotá',
  mode: 'chain',
}

const PLACE_INPUT: QuickSearchInput = {
  text: 'Starbucks Prado',
  country: COLOMBIA,
  city: 'Barranquilla',
  mode: 'place',
}

function components(overrides: Partial<AddressComponents> = {}): AddressComponents {
  return {
    ...emptyComponents(),
    city: 'Bogotá',
    region: 'Bogotá',
    country: 'Colombia',
    countryCode: 'CO',
    ...overrides,
  }
}

function candidate(overrides: Partial<ProviderCandidate> = {}): ProviderCandidate {
  return {
    latitude: 4.711,
    longitude: -74.0721,
    name: 'Starbucks Coffee',
    address: 'Carrera 7 # 71-21, Bogotá, Colombia',
    components: components({ street: 'Carrera 7', houseNumber: '71-21', postalCode: '110231' }),
    category: 'cafe',
    rank: 0,
    raw: {},
    ...overrides,
  }
}

function place(overrides: Partial<DiscoveredPlace> = {}): DiscoveredPlace {
  return {
    osmId: 'node/100',
    name: 'Starbucks Coffee Unicentro',
    brand: 'Starbucks Coffee',
    businessType: 'Cafetería',
    latitude: 4.717,
    longitude: -74.062,
    components: components({
      street: 'Carrera 15',
      houseNumber: '123',
      postalCode: '110111',
    }),
    enrichedAddress: false,
    tags: { name: 'Starbucks Coffee Unicentro', brand: 'Starbucks Coffee', amenity: 'cafe' },
    ...overrides,
  }
}

function fakeDiscovery(
  discoverImpl: (query: unknown, options?: unknown) => Promise<DiscoveredPlace[]>,
) {
  const discover = vi.fn(discoverImpl)
  const provider: PlaceDiscoveryProvider = { name: 'overpass', discover }
  return { provider, discover }
}

function fakeGeocoder(
  name: 'nominatim' | 'photon',
  searchImpl: (query: GeocodeQuery, options?: SearchOptions) => Promise<ProviderCandidate[]>,
) {
  const search = vi.fn((query: GeocodeQuery, options?: SearchOptions) => searchImpl(query, options))
  const provider: GeocoderProvider = { name, requestsPerSecond: 1, search }
  return { provider, search }
}

function neverCalledGeocoder(name: 'nominatim' | 'photon') {
  return fakeGeocoder(name, () => {
    throw new Error(`No se debía llamar a ${name}`)
  })
}

describe('búsqueda rápida en modo cadena', () => {
  it('usa primero Overpass por marca y no consulta los geocodificadores si encuentra locales', async () => {
    const { provider: discover, discover: discoverFn } = fakeDiscovery(() =>
      Promise.resolve([
        place(),
        place({
          osmId: 'node/101',
          name: 'Starbucks Coffee Norte',
          latitude: 4.73,
          longitude: -74.05,
        }),
      ]),
    )
    const nominatim = neverCalledGeocoder('nominatim')
    const photon = neverCalledGeocoder('photon')

    const outcome = await quickSearch(CHAIN_INPUT, {
      discover,
      nominatim: nominatim.provider,
      photon: photon.provider,
      now: () => NOW,
    })

    expect(discoverFn).toHaveBeenCalledTimes(1)
    expect(discoverFn).toHaveBeenCalledWith({ brand: 'Starbucks Coffee', country: COLOMBIA }, {})
    expect(nominatim.search).not.toHaveBeenCalled()
    expect(photon.search).not.toHaveBeenCalled()

    expect(outcome.source).toBe('overpass')
    expect(outcome.incomplete).toBe(false)
    expect(outcome.warning).toBeNull()
    expect(outcome.errors).toEqual([])
    expect(outcome.attempted).toEqual(['overpass'])
    expect(outcome.searchedAt).toBe(NOW)

    expect(outcome.results).toHaveLength(2)
    expect(outcome.results[0]).toMatchObject({
      name: 'Starbucks Coffee Unicentro',
      address: 'Carrera 15 123, Bogotá, Bogotá, 110111, Colombia',
      city: 'Bogotá',
      region: 'Bogotá',
      postalCode: '110111',
      latitude: 4.717,
      longitude: -74.062,
      source: 'overpass',
      sourceLabel: 'Overpass · OpenStreetMap',
      businessType: 'Cafetería',
      osmId: 'node/100',
      tags: { amenity: 'cafe' },
    })
  })

  it('valida la marca y no llama a ningún proveedor si no es válida', async () => {
    const { provider: discover, discover: discoverFn } = fakeDiscovery(() => Promise.resolve([]))
    const nominatim = neverCalledGeocoder('nominatim')
    const photon = neverCalledGeocoder('photon')

    const outcome = await quickSearch(
      { text: 'Starbucks"; out;', country: COLOMBIA, mode: 'chain' },
      { discover, nominatim: nominatim.provider, photon: photon.provider, now: () => NOW },
    )

    expect(discoverFn).not.toHaveBeenCalled()
    expect(nominatim.search).not.toHaveBeenCalled()
    expect(photon.search).not.toHaveBeenCalled()
    expect(outcome.results).toEqual([])
    expect(outcome.source).toBeNull()
    expect(outcome.attempted).toEqual([])
    expect(outcome.errors).toHaveLength(1)
    expect(outcome.errors[0]?.provider).toBe('validación')
    expect(outcome.errors[0]?.message).toContain('marca')
    expect(outcome.errors[0]?.message).toContain('2 a 60')
  })

  it('rechaza una búsqueda vacía sin consultar proveedores', async () => {
    const { provider: discover, discover: discoverFn } = fakeDiscovery(() => Promise.resolve([]))

    const outcome = await quickSearch(
      { text: '   ', country: COLOMBIA, mode: 'chain' },
      { discover, now: () => NOW },
    )

    expect(discoverFn).not.toHaveBeenCalled()
    expect(outcome.errors[0]?.message).toBe(QUICK_SEARCH_EMPTY_MESSAGE)
  })

  it('si Overpass falla, busca por nombre en Nominatim y avisa de lista incompleta', async () => {
    const { provider: discover } = fakeDiscovery(() =>
      Promise.reject(
        new ProviderError('overpass', 'BAD_RESPONSE', 'Respuesta 504 del proveedor.', true, {
          status: 504,
        }),
      ),
    )
    const nominatim = fakeGeocoder('nominatim', () =>
      Promise.resolve([
        candidate({ raw: { osm_type: 'node', osm_id: 123 } }),
        candidate({ latitude: 4.72, longitude: -74.07, name: 'Starbucks Coffee Chapinero' }),
      ]),
    )
    const photon = neverCalledGeocoder('photon')

    const outcome = await quickSearch(CHAIN_INPUT, {
      discover,
      nominatim: nominatim.provider,
      photon: photon.provider,
      now: () => NOW,
    })

    expect(photon.search).not.toHaveBeenCalled()
    expect(nominatim.search).toHaveBeenCalledTimes(1)
    const [query, options] = nominatim.search.mock.calls[0]!
    expect(query).toEqual({
      text: 'Starbucks Coffee, Bogotá',
      country: COLOMBIA,
      usedFields: [],
      strategy: 0,
      templateId: QUICK_SEARCH_TEMPLATE_ID,
    })
    expect(options?.limit).toBe(QUICK_SEARCH_LIMIT)

    expect(outcome.source).toBe('nominatim')
    expect(outcome.incomplete).toBe(true)
    expect(outcome.warning).toContain('La lista puede estar incompleta')
    expect(outcome.warning).toContain('Overpass')
    expect(outcome.warning).toContain('Nominatim')
    expect(outcome.attempted).toEqual(['overpass', 'nominatim'])
    expect(outcome.errors).toEqual([
      {
        provider: 'overpass',
        message: 'Respuesta 504 del proveedor.',
        reference: 'OVP-504',
      },
    ])
    expect(describeQuickSearchError(outcome.errors[0]!)).toContain('código OVP-504')
    expect(outcome.results).toHaveLength(2)
    expect(outcome.results[0]).toMatchObject({
      name: 'Starbucks Coffee',
      source: 'nominatim',
      sourceLabel: 'Nominatim · OpenStreetMap',
      address: 'Carrera 7 # 71-21, Bogotá, Colombia',
      city: 'Bogotá',
      osmId: 'node/123',
    })
  })

  it('si Overpass no devuelve locales, prueba Nominatim y lo explica en el aviso', async () => {
    const { provider: discover } = fakeDiscovery(() => Promise.resolve([]))
    const nominatim = fakeGeocoder('nominatim', () => Promise.resolve([candidate()]))
    const photon = neverCalledGeocoder('photon')

    const outcome = await quickSearch(CHAIN_INPUT, {
      discover,
      nominatim: nominatim.provider,
      photon: photon.provider,
      now: () => NOW,
    })

    expect(outcome.source).toBe('nominatim')
    expect(outcome.incomplete).toBe(true)
    expect(outcome.warning).toContain('La lista puede estar incompleta')
    expect(outcome.warning).toContain('no encontró locales')
    expect(outcome.warning).toContain('Nominatim')
    expect(outcome.errors).toEqual([])
  })

  it('si Overpass y Nominatim fallan, usa Photon filtrando por país y avisa', async () => {
    const { provider: discover } = fakeDiscovery(() => Promise.reject(new Error('Sin respuesta')))
    const nominatim = fakeGeocoder('nominatim', () =>
      Promise.reject(new ProviderError('nominatim', 'RATE_LIMITED', 'Demasiadas peticiones.')),
    )
    const photon = fakeGeocoder('photon', () =>
      Promise.resolve([
        candidate({
          name: 'Starbucks México',
          latitude: 19.43,
          longitude: -99.13,
          components: components({
            country: 'México',
            countryCode: 'MX',
            city: 'Ciudad de México',
          }),
        }),
        candidate({
          name: 'Starbucks Colombia',
          latitude: 4.65,
          longitude: -74.05,
          components: components({ country: 'Colombia', countryCode: 'CO' }),
        }),
        candidate({
          name: 'Starbucks Sin País',
          latitude: 4.66,
          longitude: -74.06,
          components: components({ country: '', countryCode: '' }),
        }),
      ]),
    )

    const outcome = await quickSearch(CHAIN_INPUT, {
      discover,
      nominatim: nominatim.provider,
      photon: photon.provider,
      now: () => NOW,
    })

    const [query] = photon.search.mock.calls[0]!
    expect(query.text).toBe('Starbucks Coffee, Bogotá, Colombia')
    expect(query.country).toBe(COLOMBIA)
    expect(query.templateId).toBe(QUICK_SEARCH_TEMPLATE_ID)

    expect(outcome.source).toBe('photon')
    expect(outcome.incomplete).toBe(true)
    expect(outcome.warning).toContain('La lista puede estar incompleta')
    expect(outcome.warning).toContain('Photon')
    expect(outcome.warning).toContain('país')
    expect(outcome.results.map((result) => result.name)).toEqual([
      'Starbucks Colombia',
      'Starbucks Sin País',
    ])
    expect(outcome.results.every((result) => result.source === 'photon')).toBe(true)
    expect(outcome.results[0]?.sourceLabel).toBe('Photon · OpenStreetMap')
    expect(outcome.attempted).toEqual(['overpass', 'nominatim', 'photon'])
    expect(outcome.errors).toEqual([
      { provider: 'overpass', message: 'Sin respuesta' },
      {
        provider: 'nominatim',
        message: 'Demasiadas peticiones.',
        reference: 'NOM-429',
      },
    ])
  })

  it('si todos fallan devuelve vacío, errores con código y un aviso claro', async () => {
    const { provider: discover } = fakeDiscovery(() =>
      Promise.reject(
        new ProviderError('overpass', 'BAD_RESPONSE', 'Respuesta 504 del proveedor.', true, {
          status: 504,
        }),
      ),
    )
    const nominatim = fakeGeocoder('nominatim', () =>
      Promise.reject(
        new ProviderError('nominatim', 'RATE_LIMITED', 'El proveedor rechazó la petición.'),
      ),
    )
    const photon = fakeGeocoder('photon', () =>
      Promise.reject(new ProviderError('photon', 'NETWORK', 'No se pudo contactar con photon.')),
    )

    const outcome = await quickSearch(CHAIN_INPUT, {
      discover,
      nominatim: nominatim.provider,
      photon: photon.provider,
      now: () => NOW,
    })

    expect(outcome.results).toEqual([])
    expect(outcome.source).toBeNull()
    expect(outcome.incomplete).toBe(true)
    expect(outcome.warning).toContain('Starbucks Coffee')
    expect(outcome.warning).toContain('Colombia')
    expect(outcome.attempted).toEqual(['overpass', 'nominatim', 'photon'])
    expect(outcome.errors.map((error) => error.reference)).toEqual([
      'OVP-504',
      'NOM-429',
      'PHO-RED',
    ])
  })
})

describe('búsqueda rápida en modo local concreto', () => {
  it('busca en Nominatim con nombre y ciudad, sin llamar a Overpass, y ordena por semejanza', async () => {
    const { provider: discover, discover: discoverFn } = fakeDiscovery(() => Promise.resolve([]))
    const nominatim = fakeGeocoder('nominatim', () =>
      Promise.resolve([
        candidate({
          name: 'Café La Esquina',
          latitude: 10.98,
          longitude: -74.8,
          rank: 0,
          raw: { osm_type: 'node', osm_id: 1 },
        }),
        candidate({
          name: 'Starbucks Centro',
          latitude: 10.99,
          longitude: -74.79,
          rank: 1,
          raw: { osm_type: 'node', osm_id: 2 },
        }),
        candidate({
          name: 'Starbucks Prado',
          latitude: 11.0057,
          longitude: -74.8139,
          rank: 2,
          raw: { osm_type: 'node', osm_id: 3 },
        }),
      ]),
    )
    const photon = neverCalledGeocoder('photon')

    const outcome = await quickSearch(PLACE_INPUT, {
      discover,
      nominatim: nominatim.provider,
      photon: photon.provider,
      now: () => NOW,
    })

    expect(discoverFn).not.toHaveBeenCalled()
    expect(photon.search).not.toHaveBeenCalled()
    expect(nominatim.search).toHaveBeenCalledTimes(1)
    const [query, options] = nominatim.search.mock.calls[0]!
    expect(query).toMatchObject({
      text: 'Starbucks Prado, Barranquilla',
      country: COLOMBIA,
      templateId: QUICK_SEARCH_TEMPLATE_ID,
    })
    expect(options?.limit).toBe(QUICK_SEARCH_LIMIT)

    expect(outcome.source).toBe('nominatim')
    expect(outcome.incomplete).toBe(false)
    expect(outcome.warning).toBeNull()
    expect(outcome.attempted).toEqual(['nominatim'])
    expect(outcome.results.map((result) => result.name)).toEqual([
      'Starbucks Prado',
      'Starbucks Centro',
      'Café La Esquina',
    ])
  })

  it('mantiene el orden original cuando dos candidatos empatan en semejanza', async () => {
    const { provider: nominatim } = fakeGeocoder('nominatim', () =>
      Promise.resolve([
        candidate({
          name: 'Starbucks Norte',
          latitude: 11.01,
          rank: 0,
          raw: { osm_type: 'node', osm_id: 10 },
        }),
        candidate({
          name: 'Starbucks Sur',
          latitude: 10.99,
          rank: 1,
          raw: { osm_type: 'node', osm_id: 11 },
        }),
      ]),
    )

    const outcome = await quickSearch(
      { text: 'Starbucks', country: COLOMBIA, mode: 'place' },
      { nominatim, now: () => NOW },
    )

    expect(outcome.results.map((result) => result.name)).toEqual([
      'Starbucks Norte',
      'Starbucks Sur',
    ])
  })

  it('si Nominatim falla, usa Photon como respaldo, filtra por país y ordena por semejanza', async () => {
    const nominatim = fakeGeocoder('nominatim', () =>
      Promise.reject(
        new ProviderError('nominatim', 'RATE_LIMITED', 'El proveedor rechazó la petición.'),
      ),
    )
    const photon = fakeGeocoder('photon', () =>
      Promise.resolve([
        candidate({
          name: 'Starbucks Prado México',
          latitude: 19.4,
          longitude: -99.1,
          components: components({ country: 'México', countryCode: 'MX' }),
          raw: {},
        }),
        candidate({
          name: 'Otro Lugar',
          latitude: 11.0,
          longitude: -74.8,
          components: components({ country: 'Colombia', countryCode: 'CO' }),
          raw: {},
        }),
        candidate({
          name: 'Starbucks Prado',
          latitude: 11.0057,
          longitude: -74.8139,
          components: components({ country: 'Colombia', countryCode: 'CO' }),
          raw: {},
        }),
      ]),
    )

    const outcome = await quickSearch(PLACE_INPUT, {
      nominatim: nominatim.provider,
      photon: photon.provider,
      now: () => NOW,
    })

    expect(outcome.source).toBe('photon')
    expect(outcome.incomplete).toBe(true)
    expect(outcome.warning).toContain('La lista puede estar incompleta')
    expect(outcome.warning).toContain('Photon')
    expect(outcome.results.map((result) => result.name)).toEqual(['Starbucks Prado', 'Otro Lugar'])
    expect(outcome.attempted).toEqual(['nominatim', 'photon'])
    expect(outcome.errors).toEqual([
      {
        provider: 'nominatim',
        message: 'El proveedor rechazó la petición.',
        reference: 'NOM-429',
      },
    ])
  })

  it('si ambos fallan devuelve vacío con los errores y sin llamar a Overpass', async () => {
    const { provider: discover, discover: discoverFn } = fakeDiscovery(() => Promise.resolve([]))
    const nominatim = fakeGeocoder('nominatim', () =>
      Promise.reject(
        new ProviderError('nominatim', 'NETWORK', 'No se pudo contactar con nominatim.'),
      ),
    )
    const photon = fakeGeocoder('photon', () =>
      Promise.reject(new ProviderError('photon', 'TIMEOUT', 'El proveedor no respondió a tiempo.')),
    )

    const outcome = await quickSearch(PLACE_INPUT, {
      discover,
      nominatim: nominatim.provider,
      photon: photon.provider,
      now: () => NOW,
    })

    expect(discoverFn).not.toHaveBeenCalled()
    expect(outcome.results).toEqual([])
    expect(outcome.source).toBeNull()
    expect(outcome.incomplete).toBe(true)
    expect(outcome.errors.map((error) => error.reference)).toEqual(['NOM-RED', 'PHO-TIMEOUT'])
    expect(outcome.attempted).toEqual(['nominatim', 'photon'])
    expect(outcome.warning).toContain('No se encontraron resultados')
  })
})

describe('deduplicación y cancelación', () => {
  it('quita repetidos de la misma fuente sin perder el orden de relevancia', async () => {
    const { provider: nominatim } = fakeGeocoder('nominatim', () =>
      Promise.resolve([
        candidate({
          name: 'Starbucks Prado',
          latitude: 11.0057,
          longitude: -74.8139,
          raw: { osm_type: 'node', osm_id: 3 },
        }),
        candidate({
          name: 'Starbucks Prado repetido',
          latitude: 11.0057,
          longitude: -74.8139,
          raw: { osm_type: 'node', osm_id: 3 },
        }),
        candidate({
          name: 'Starbucks Prado por coordenadas',
          latitude: 11.0057,
          longitude: -74.8139,
          raw: { osm_type: 'way', osm_id: 9 },
        }),
        candidate({
          name: 'Starbucks Norte',
          latitude: 11.01,
          longitude: -74.8,
          raw: { osm_type: 'node', osm_id: 4 },
        }),
      ]),
    )

    const outcome = await quickSearch(PLACE_INPUT, {
      nominatim,
      now: () => NOW,
    })

    expect(outcome.results.map((result) => result.name)).toEqual([
      'Starbucks Prado',
      'Starbucks Norte',
    ])
  })

  it('si la señal ya está cancelada no consulta ningún proveedor', async () => {
    const controller = new AbortController()
    controller.abort()
    const { provider: discover, discover: discoverFn } = fakeDiscovery(() =>
      Promise.resolve([place()]),
    )
    const nominatim = neverCalledGeocoder('nominatim')

    const outcome = await quickSearch(CHAIN_INPUT, {
      discover,
      nominatim: nominatim.provider,
      signal: controller.signal,
      now: () => NOW,
    })

    expect(discoverFn).not.toHaveBeenCalled()
    expect(nominatim.search).not.toHaveBeenCalled()
    expect(outcome.results).toEqual([])
    expect(outcome.warning).toBeNull()
    expect(outcome.errors).toEqual([])
  })

  it('pasa la señal de cancelación a los proveedores', async () => {
    const controller = new AbortController()
    const { provider: discover, discover: discoverFn } = fakeDiscovery(() =>
      Promise.resolve([place()]),
    )

    await quickSearch(CHAIN_INPUT, {
      discover,
      signal: controller.signal,
      now: () => NOW,
    })

    expect(discoverFn).toHaveBeenCalledWith(
      { brand: 'Starbucks Coffee', country: COLOMBIA },
      expect.objectContaining({ signal: controller.signal }),
    )
  })

  it('expone la atribución a OpenStreetMap', () => {
    expect(QUICK_SEARCH_ATTRIBUTION).toContain('OpenStreetMap')
    expect(QUICK_SEARCH_ATTRIBUTION).toContain('ODbL')
  })
})
