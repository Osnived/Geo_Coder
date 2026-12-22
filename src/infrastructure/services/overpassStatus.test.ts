import { describe, expect, it, vi } from 'vitest'

import { createServiceUsageTracker } from './serviceUsageTracker'
import { OVERPASS_STATUS_URL, refreshOverpassStatus } from './overpassStatus'

const NOON = new Date(2026, 5, 15, 12, 0, 0, 0).getTime()

function tracker() {
  const memory = new Map<string, string>()
  return createServiceUsageTracker({
    storage: {
      getItem: (key) => memory.get(key) ?? null,
      setItem: (key, value) => {
        memory.set(key, value)
      },
      removeItem: (key) => {
        memory.delete(key)
      },
    },
    now: () => NOON,
  })
}

function textResponse(text: string, status = 200): Response {
  return new Response(text, { status, headers: { 'Content-Type': 'text/plain' } })
}

describe('refreshOverpassStatus', () => {
  it('consulta el endpoint de estado una sola vez y deja Overpass disponible', async () => {
    const usage = tracker()
    usage.recordSaturated('overpass', NOON)
    const fetcher = vi.fn((_input: RequestInfo | URL) =>
      Promise.resolve(textResponse('2 slots available now.')),
    )

    const result = await refreshOverpassStatus({ tracker: usage, now: () => NOON, fetcher })

    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher.mock.calls[0]?.[0]).toBe(OVERPASS_STATUS_URL)
    expect(result).toMatchObject({ ok: true, saturated: false, status: { state: 'available' } })
    expect(usage.getAvailability('overpass', NOON).state).toBe('available')
  })

  it('aplica la hora exacta de espera que devuelve el texto', async () => {
    const usage = tracker()
    const iso = new Date(NOON + 30_000).toISOString()
    const fetcher = vi.fn(() =>
      Promise.resolve(textResponse(`Slot available after: ${iso}, in 30 seconds.`)),
    )

    await refreshOverpassStatus({ tracker: usage, now: () => NOON, fetcher })

    expect(usage.getAvailability('overpass', NOON)).toMatchObject({
      state: 'waiting',
      waitKind: 'overpass-status',
      waitUntil: NOON + 30_000,
      estimated: false,
    })
  })

  it('un 502/504 deja Overpass saturado sin hora conocida', async () => {
    const usage = tracker()
    const fetcher = vi.fn(() => Promise.resolve(textResponse('error', 502)))

    const result = await refreshOverpassStatus({ tracker: usage, now: () => NOON, fetcher })

    expect(result).toMatchObject({ ok: true, saturated: true })
    expect(usage.getAvailability('overpass', NOON)).toMatchObject({
      state: 'saturated',
      waitUntil: null,
    })
  })

  it('informa fallos de red o respuestas no reconocidas', async () => {
    const usage = tracker()
    const rejected = await refreshOverpassStatus({
      tracker: usage,
      now: () => NOON,
      fetcher: vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    })
    expect(rejected.ok).toBe(false)
    expect(rejected.error).toContain('No se pudo comprobar')

    const unknown = await refreshOverpassStatus({
      tracker: usage,
      now: () => NOON,
      fetcher: vi.fn(() => Promise.resolve(textResponse('otra cosa'))),
    })
    expect(unknown.ok).toBe(false)
    expect(unknown.error).toContain('No se reconoció')
  })

  it('no manda el body de la consulta anterior ni datos de registros', async () => {
    const usage = tracker()
    const fetcher = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.method ?? 'GET').toBe('GET')
      return Promise.resolve(textResponse('1 slot available now.'))
    })
    await refreshOverpassStatus({ tracker: usage, now: () => NOON, fetcher })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})
