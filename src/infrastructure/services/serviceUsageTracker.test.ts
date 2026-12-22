import { describe, expect, it, vi } from 'vitest'

import { DEFAULT_SERVICE_LIMITS } from '@/domain/services/serviceAvailability'

import {
  createServiceUsageTracker,
  parseUsageState,
  SERVICE_USAGE_STORAGE_KEY,
  type StorageLike,
} from './serviceUsageTracker'

function fakeStorage(initial: Record<string, string> = {}): StorageLike & {
  data: Map<string, string>
} {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
    removeItem: (key) => {
      data.delete(key)
    },
  }
}

const NOON = new Date(2026, 5, 15, 12, 0, 0, 0).getTime()

describe('ServiceUsageTracker', () => {
  it('cuenta cada peticion real y persiste el contador para recargar', () => {
    const storage = fakeStorage()
    const tracker = createServiceUsageTracker({ storage, now: () => NOON })

    expect(tracker.beginRequest('nominatim').allowed).toBe(true)
    expect(tracker.beginRequest('nominatim').allowed).toBe(true)
    expect(tracker.getAvailability('nominatim', NOON)).toMatchObject({
      count: 2,
      limit: 1000,
      remaining: 998,
      state: 'available',
    })

    const saved = storage.data.get(SERVICE_USAGE_STORAGE_KEY)
    expect(saved).toBeTruthy()

    // Nueva instancia sobre el mismo almacenamiento simula recargar la pagina.
    const reloaded = createServiceUsageTracker({ storage, now: () => NOON + 5000 })
    expect(reloaded.getAvailability('nominatim', NOON + 5000).count).toBe(2)
  })

  it('bloquea al llegar al limite diario y libera al dia siguiente', () => {
    const tracker = createServiceUsageTracker({
      storage: fakeStorage(),
      now: () => NOON,
      limits: { ...DEFAULT_SERVICE_LIMITS, photon: 2 },
    })

    expect(tracker.beginRequest('photon').allowed).toBe(true)
    expect(tracker.beginRequest('photon').allowed).toBe(true)
    const blocked = tracker.beginRequest('photon')
    expect(blocked.allowed).toBe(false)
    expect(blocked.availability).toMatchObject({
      state: 'waiting',
      waitKind: 'daily-limit',
      remaining: 0,
    })

    const nextDay = new Date(2026, 5, 16, 0, 0, 1).getTime()
    expect(tracker.beginRequest('photon', nextDay).allowed).toBe(true)
    expect(tracker.getAvailability('photon', nextDay).count).toBe(1)
  })

  it('respeta los limites editados en caliente', () => {
    const tracker = createServiceUsageTracker({ storage: fakeStorage(), now: () => NOON })
    for (let index = 0; index < 3; index += 1) tracker.beginRequest('overpass', NOON)
    expect(tracker.getAvailability('overpass', NOON).remaining).toBe(997)

    tracker.setLimits({ ...DEFAULT_SERVICE_LIMITS, overpass: 2 })
    expect(tracker.getLimits().overpass).toBe(2)
    expect(tracker.getAvailability('overpass', NOON)).toMatchObject({
      state: 'waiting',
      waitKind: 'daily-limit',
      remaining: 0,
    })
  })

  it('registra 429 con Retry-After y sin el, y un acierto limpia la espera', () => {
    const tracker = createServiceUsageTracker({ storage: fakeStorage(), now: () => NOON })
    const exact = tracker.recordRateLimit('nominatim', '30', NOON)
    expect(exact).toMatchObject({
      state: 'waiting',
      waitKind: 'retry-after',
      waitUntil: NOON + 30_000,
      estimated: false,
    })

    const estimated = tracker.recordRateLimit('nominatim', null, NOON + 31_000)
    expect(estimated).toMatchObject({
      state: 'waiting',
      waitKind: 'estimated',
      waitUntil: NOON + 31_000 + 60_000,
      estimated: true,
    })

    tracker.recordSuccess('nominatim', NOON + 32_000)
    expect(tracker.getAvailability('nominatim', NOON + 32_000).state).toBe('available')
  })

  it('marca saturacion de Overpass y la limpia con el estado disponible', () => {
    const tracker = createServiceUsageTracker({ storage: fakeStorage(), now: () => NOON })
    expect(tracker.recordSaturated('overpass', NOON)).toMatchObject({
      state: 'saturated',
      waitKind: 'saturated',
      waitUntil: null,
    })
    expect(tracker.beginRequest('overpass', NOON + 1000).allowed).toBe(false)

    tracker.applyOverpassStatus({ state: 'available' }, NOON + 2000)
    expect(tracker.getAvailability('overpass', NOON + 2000).state).toBe('available')
  })

  it('avisa a los suscriptores y deja de hacerlo al desuscribirse', () => {
    const tracker = createServiceUsageTracker({ storage: fakeStorage(), now: () => NOON })
    const listener = vi.fn()
    const unsubscribe = tracker.subscribe(listener)

    tracker.beginRequest('nominatim', NOON)
    expect(listener).toHaveBeenCalledTimes(1)

    unsubscribe()
    tracker.beginRequest('nominatim', NOON)
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('tolera almacenamiento corrupto o bloqueado', () => {
    expect(parseUsageState('no es json', NOON)).toMatchObject({
      counts: { nominatim: 0, photon: 0, overpass: 0 },
    })
    expect(parseUsageState('{"dayKey":"mal"}', NOON).counts.nominatim).toBe(0)

    const throwing: StorageLike = {
      getItem: () => {
        throw new Error('bloqueado')
      },
      setItem: () => {
        throw new Error('lleno')
      },
      removeItem: () => {
        throw new Error('bloqueado')
      },
    }
    const tracker = createServiceUsageTracker({ storage: throwing, now: () => NOON })
    expect(tracker.beginRequest('nominatim', NOON).allowed).toBe(true)
    expect(tracker.getAvailability('nominatim', NOON).count).toBe(1)
  })

  it('reset deja el estado vacio y sin persistencia', () => {
    const storage = fakeStorage()
    const tracker = createServiceUsageTracker({ storage, now: () => NOON })
    tracker.beginRequest('photon', NOON)
    tracker.reset()
    expect(storage.data.has(SERVICE_USAGE_STORAGE_KEY)).toBe(false)
    expect(tracker.getAvailability('photon', NOON).count).toBe(0)
  })
})
