import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { emptyComponents, type AddressComponents } from '@/domain/models/geocode'
import {
  NOOP_ERROR_LOGGER,
  type ProviderErrorLogger,
  type ProviderErrorLogInput,
} from '@/domain/services/errorLog'
import { ProviderError, type GeocoderProvider } from '@/domain/services/geocoderProvider'
import type { DiscoveredPlace } from '@/domain/services/placeDiscovery'
import type { ReverseGeocoder, ReversePoint } from '@/domain/services/reverseGeocoder'
import { DEFAULT_RETRY_SETTINGS } from '@/domain/services/retryPolicy'
import { createInMemoryRepository } from '@/infrastructure/storage'

import { setDiscoveryProvider, setReverseGeocoder } from '@/app/store/discovery'
import { setProviders } from '@/app/store/geocoder'
import { setRepository } from '@/app/store/repository'
import { setErrorLogger, useAppStore } from '@/app/store/useAppStore'

function makeLogger() {
  const log = vi.fn((_input: ProviderErrorLogInput) => Promise.resolve())
  const logger: ProviderErrorLogger = { log }
  return { logger, log }
}

function place(
  osmId: string,
  name: string,
  components: Partial<AddressComponents> = {},
): DiscoveredPlace {
  return {
    osmId,
    name,
    brand: 'Soriana',
    businessType: 'Supermercado',
    latitude: 19.5,
    longitude: -99.1,
    components: { ...emptyComponents(), ...components },
    enrichedAddress: false,
    tags: { name },
  }
}

function fakeReverse(
  reverse: (point: ReversePoint, signal?: AbortSignal) => Promise<AddressComponents | null>,
) {
  const spy = vi.fn((point: ReversePoint, options?: { signal?: AbortSignal }) =>
    reverse(point, options?.signal),
  )
  const service: ReverseGeocoder = { name: 'fake-reverse', minIntervalMs: 0, reverse: spy }
  setReverseGeocoder(service)
  return spy
}

const INITIAL = useAppStore.getState()

beforeEach(() => {
  setRepository(createInMemoryRepository())
  useAppStore.setState({
    ...INITIAL,
    records: [],
    batches: [],
    isHydrated: false,
    activeManualBatchId: null,
    country: null,
    requireCountry: true,
    useFallbackProvider: false,
    retry: DEFAULT_RETRY_SETTINGS,
    discoveryStatus: 'idle',
    discoveryQuery: null,
    discoveredPlaces: [],
    discoveryError: null,
    discoveryErrorDetail: null,
    discoveryRetry: null,
    discoveryProgress: { done: 0, total: 0 },
    geocoding: INITIAL.geocoding,
    ai: INITIAL.ai,
  })
  setProviders(null)
  setDiscoveryProvider(null)
  setReverseGeocoder(null)
  setErrorLogger(null)
})

afterEach(() => {
  setProviders(null)
  setDiscoveryProvider(null)
  setReverseGeocoder(null)
  setErrorLogger(NOOP_ERROR_LOGGER)
  vi.restoreAllMocks()
})

describe('registro de errores de proveedores en el store', () => {
  it('registra los intentos fallidos de geocodificación tras obtener el resultado', async () => {
    const { logger, log } = makeLogger()
    setErrorLogger(logger)

    const failing: GeocoderProvider = {
      name: 'nominatim',
      requestsPerSecond: 1,
      search: vi.fn(() =>
        Promise.reject(
          new ProviderError('nominatim', 'BAD_RESPONSE', 'Respuesta inválida', false, {
            status: 502,
            detail: 'HTTP 502',
          }),
        ),
      ),
    }
    setProviders([failing])
    useAppStore.setState({ retry: { minimumSuccessPercentage: 0, maxRetries: 0 } })

    await useAppStore.getState().addManualRecord({
      client: 'Olímpica',
      location_name: 'Olímpica Prado',
      address: 'Carrera 52',
      city: 'Barranquilla',
    })
    await useAppStore.getState().runGeocoding()

    expect(useAppStore.getState().records[0]?.status).toBe('ERROR')
    expect(log).toHaveBeenCalled()
    for (const [entry] of log.mock.calls) {
      expect(entry.reference).toBe('NOM-502')
      expect(entry.provider).toBe('nominatim')
      expect(entry.message).toContain('Respuesta inválida')
      expect(entry.detail).toBe('HTTP 502')
    }
  })

  it('no registra intentos fallidos que no son de un proveedor', async () => {
    const { logger, log } = makeLogger()
    setErrorLogger(logger)
    setProviders([
      {
        name: 'nominatim',
        requestsPerSecond: 1,
        search: vi.fn(() => Promise.reject(new Error('fallo inesperado'))),
      },
    ])
    useAppStore.setState({ retry: { minimumSuccessPercentage: 0, maxRetries: 0 } })

    await useAppStore.getState().addManualRecord({
      client: 'Olímpica',
      location_name: 'Olímpica Prado',
      city: 'Barranquilla',
    })
    await useAppStore.getState().runGeocoding()

    expect(log).not.toHaveBeenCalled()
  })

  it('registra el error de proveedor al buscar locales', async () => {
    const { logger, log } = makeLogger()
    setErrorLogger(logger)
    setDiscoveryProvider({
      name: 'fake',
      discover: () =>
        Promise.reject(new ProviderError('overpass', 'RATE_LIMITED', 'Demasiadas peticiones.')),
    })

    await useAppStore.getState().searchPlaces('Soriana', 'MX')

    expect(useAppStore.getState().discoveryStatus).toBe('error')
    expect(log).toHaveBeenCalledWith({
      reference: 'OVP-429',
      provider: 'overpass',
      message: 'Demasiadas peticiones.',
      detail: null,
    })
  })

  it('registra el error de proveedor al completar direcciones de locales', async () => {
    const { logger, log } = makeLogger()
    setErrorLogger(logger)
    setDiscoveryProvider({
      name: 'fake',
      discover: () => Promise.resolve([place('node/1', 'Soriana')]),
    })
    fakeReverse(() =>
      Promise.reject(
        new ProviderError('nominatim-reverse', 'TIMEOUT', 'Tiempo agotado', true, {
          detail: 'timeout 10s',
        }),
      ),
    )

    await useAppStore.getState().searchPlaces('Soriana', 'MX')

    expect(log).toHaveBeenCalledWith({
      reference: 'NOMR-TIMEOUT',
      provider: 'nominatim-reverse',
      message: 'Tiempo agotado',
      detail: 'timeout 10s',
    })
  })

  it('recorta los campos antes de pasarlos al logger', async () => {
    const { logger, log } = makeLogger()
    setErrorLogger(logger)
    setDiscoveryProvider({
      name: 'fake',
      discover: () =>
        Promise.reject(
          new ProviderError('overpass', 'BAD_RESPONSE', 'M'.repeat(700), false, {
            detail: 'D'.repeat(2500),
          }),
        ),
    })

    await useAppStore.getState().searchPlaces('Soriana', 'MX')

    const [entry] = log.mock.calls[0] ?? []
    expect(entry?.message).toHaveLength(500)
    expect(entry?.detail).toHaveLength(2000)
  })

  it('ignora silenciosamente los fallos del logger', async () => {
    setErrorLogger({
      log: vi.fn(() => Promise.reject(new Error('fallo de registro'))),
    })
    setDiscoveryProvider({
      name: 'fake',
      discover: () =>
        Promise.reject(new ProviderError('overpass', 'RATE_LIMITED', 'Demasiadas peticiones.')),
    })

    await expect(useAppStore.getState().searchPlaces('Soriana', 'MX')).resolves.toBeUndefined()
    expect(useAppStore.getState().discoveryError).toContain('OVP-429')
  })

  it('sin sesión el logger por defecto no hace nada', async () => {
    setErrorLogger(null)
    setDiscoveryProvider({
      name: 'fake',
      discover: () => Promise.reject(new Error('sin proveedor')),
    })

    await expect(useAppStore.getState().searchPlaces('Soriana', 'MX')).resolves.toBeUndefined()
    expect(useAppStore.getState().discoveryStatus).toBe('error')
  })
})
