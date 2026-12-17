import { describe, expect, it, vi } from 'vitest'

import type { GeocodeQuery } from '@/domain/models/geocode'
import { ProviderError, type GeocoderProvider } from '@/domain/services/geocoderProvider'

import { withCircuitBreaker } from './withCircuitBreaker'

const QUERY: GeocodeQuery = {
  text: 'toks',
  country: null,
  usedFields: [],
  strategy: 0,
  templateId: 't',
}

describe('withCircuitBreaker', () => {
  it('tras un fallo de red no vuelve a llamar al proveedor durante el enfriamiento', async () => {
    let clock = 0
    const search = vi.fn(() => Promise.reject(new ProviderError('p', 'NETWORK', 'caido', true)))
    const provider: GeocoderProvider = { name: 'p', requestsPerSecond: 1, search }
    const breaker = withCircuitBreaker(provider, { cooldownMs: 1000, now: () => clock })

    await expect(breaker.search(QUERY)).rejects.toThrow('caido')
    await expect(breaker.search(QUERY)).rejects.toThrow('caido')
    expect(search).toHaveBeenCalledTimes(1)

    clock = 1500
    await expect(breaker.search(QUERY)).rejects.toThrow('caido')
    expect(search).toHaveBeenCalledTimes(2)
  })

  it('un error que no es de indisponibilidad no abre el circuito', async () => {
    const search = vi.fn(() => Promise.reject(new ProviderError('p', 'BAD_RESPONSE', 'x')))
    const breaker = withCircuitBreaker(
      { name: 'p', requestsPerSecond: 1, search },
      { cooldownMs: 1000, now: () => 0 },
    )
    await expect(breaker.search(QUERY)).rejects.toThrow()
    await expect(breaker.search(QUERY)).rejects.toThrow()
    expect(search).toHaveBeenCalledTimes(2)
  })
})
