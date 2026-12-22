import { afterEach, describe, expect, it, vi } from 'vitest'

import { getServiceUsageTracker } from '@/infrastructure/services/serviceUsageTracker'

import { fetchJson } from './http'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fetchJson con disponibilidad de servicios', () => {
  it('cuenta cada peticion real por servicio', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('[]', { status: 200 }))),
    )

    await fetchJson('https://nominatim.openstreetmap.org/search?q=a', {
      provider: 'nominatim',
      timeoutMs: 1000,
    })
    await fetchJson('https://photon.komoot.io/api/?q=a', {
      provider: 'photon',
      timeoutMs: 1000,
    })

    const tracker = getServiceUsageTracker()
    expect(tracker.getAvailability('nominatim').count).toBe(1)
    expect(tracker.getAvailability('photon').count).toBe(1)
    expect(tracker.getAvailability('overpass').count).toBe(0)
  })

  it('no llama a fetch si el servicio esta en espera', async () => {
    const fetchSpy = vi.fn(() => Promise.resolve(new Response('[]', { status: 200 })))
    vi.stubGlobal('fetch', fetchSpy)
    getServiceUsageTracker().recordRateLimit('nominatim', '60')

    await expect(
      fetchJson('https://nominatim.openstreetmap.org/search?q=a', {
        provider: 'nominatim',
        timeoutMs: 1000,
      }),
    ).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      retryable: false,
      reference: 'NOM-429',
    })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('lee Retry-After de un 429 y lo guarda como espera exacta', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response('{}', { status: 429, headers: { 'Retry-After': '120' } }),
        ),
      ),
    )

    await expect(
      fetchJson('https://photon.komoot.io/api/?q=a', {
        provider: 'photon',
        timeoutMs: 1000,
      }),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED' })

    const wait = getServiceUsageTracker().getAvailability('photon')
    expect(wait).toMatchObject({ state: 'waiting', waitKind: 'retry-after', estimated: false })
    expect(wait.waitUntil).not.toBeNull()
  })

  it('sin cabecera legible guarda una espera estimada de 60 s', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('{}', { status: 429 }))),
    )
    const before = Date.now()
    await expect(
      fetchJson('https://nominatim.openstreetmap.org/search?q=a', {
        provider: 'nominatim',
        timeoutMs: 1000,
      }),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED' })

    const wait = getServiceUsageTracker().getAvailability('nominatim')
    expect(wait).toMatchObject({ waitKind: 'estimated', estimated: true })
    expect(wait.waitUntil).toBeGreaterThanOrEqual(before + 59_000)
    expect(wait.waitUntil).toBeLessThanOrEqual(before + 61_000)
  })

  it('bloquea por limite diario local sin gastar la peticion', async () => {
    const tracker = getServiceUsageTracker()
    tracker.setLimits({ nominatim: 1, photon: 1000, overpass: 1000 })
    const fetchSpy = vi.fn(() => Promise.resolve(new Response('[]', { status: 200 })))
    vi.stubGlobal('fetch', fetchSpy)

    await fetchJson('https://nominatim.openstreetmap.org/search?q=a', {
      provider: 'nominatim',
      timeoutMs: 1000,
    })
    expect(tracker.getAvailability('nominatim').count).toBe(1)

    await expect(
      fetchJson('https://nominatim.openstreetmap.org/search?q=b', {
        provider: 'nominatim',
        timeoutMs: 1000,
      }),
    ).rejects.toMatchObject({
      reference: 'NOM-429',
      message: expect.stringContaining('Límite diario de referencia de la app') as string,
    })
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })
})
