import { describe, expect, it } from 'vitest'

import {
  applyOverpassStatus,
  applyRateLimit,
  applySaturated,
  clampServiceLimits,
  computeServiceAvailability,
  DEFAULT_SERVICE_LIMITS,
  emptyUsageState,
  estimatedRetryDelayMs,
  formatCountdown,
  incrementUsage,
  isRateLimitError,
  localDayKey,
  mapProviderToService,
  nextLocalMidnight,
  parseOverpassStatus,
  parseRetryAfter,
  recordSuccess,
  rolloverUsage,
  type ServiceLimits,
} from './serviceAvailability'

// 15 de junio de 2026, 12:00 hora local.
const NOON = new Date(2026, 5, 15, 12, 0, 0, 0).getTime()
const LIMITS: ServiceLimits = DEFAULT_SERVICE_LIMITS

describe('dia local y medianoche', () => {
  it('usa el dia del calendario local y calcula la proxima medianoche', () => {
    expect(localDayKey(NOON)).toBe('2026-06-15')
    const midnight = nextLocalMidnight(NOON)
    const date = new Date(midnight)
    expect(date.getDate()).toBe(16)
    expect(date.getHours()).toBe(0)
    expect(date.getMinutes()).toBe(0)
    expect(date.getSeconds()).toBe(0)
    expect(date.getMilliseconds()).toBe(0)
  })
})

describe('mapeo de proveedores a servicios', () => {
  it('agrupa variantes bajo el servicio comun', () => {
    expect(mapProviderToService('nominatim')).toBe('nominatim')
    expect(mapProviderToService('nominatim-reverse')).toBe('nominatim')
    expect(mapProviderToService('photon')).toBe('photon')
    expect(mapProviderToService('photon-places')).toBe('photon')
    expect(mapProviderToService('overpass')).toBe('overpass')
    expect(mapProviderToService('otro')).toBeNull()
  })
})

describe('Retry-After', () => {
  it('acepta segundos', () => {
    expect(parseRetryAfter('120', NOON)).toBe(120_000)
    expect(parseRetryAfter('0', NOON)).toBe(0)
  })

  it('acepta una fecha HTTP', () => {
    const header = new Date(NOON + 45_000).toUTCString()
    expect(parseRetryAfter(header, NOON)).toBe(45_000)
  })

  it('devuelve null si no viene, no es legible o ya paso', () => {
    expect(parseRetryAfter(null, NOON)).toBeNull()
    expect(parseRetryAfter('', NOON)).toBeNull()
    expect(parseRetryAfter('basura', NOON)).toBeNull()
    expect(parseRetryAfter(new Date(NOON - 10_000).toUTCString(), NOON)).toBe(0)
  })
})

describe('espera estimada por 429 repetido', () => {
  it('empieza en 60 s, duplica y se corta en 15 min', () => {
    expect(estimatedRetryDelayMs(0)).toBe(60_000)
    expect(estimatedRetryDelayMs(1)).toBe(120_000)
    expect(estimatedRetryDelayMs(2)).toBe(240_000)
    expect(estimatedRetryDelayMs(3)).toBe(480_000)
    expect(estimatedRetryDelayMs(4)).toBe(900_000)
    expect(estimatedRetryDelayMs(10)).toBe(900_000)
  })

  it('usa Retry-After cuando es legible', () => {
    const next = applyRateLimit(emptyUsageState(NOON), 'nominatim', '90', NOON)
    const availability = computeServiceAvailability({
      service: 'nominatim',
      state: next,
      limits: LIMITS,
      now: NOON,
    })
    expect(availability).toMatchObject({
      state: 'waiting',
      waitKind: 'retry-after',
      estimated: false,
      waitUntil: NOON + 90_000,
    })
  })

  it('duplica la estimacion si el 429 se repite sin Retry-After', () => {
    const now = NOON
    const first = applyRateLimit(emptyUsageState(now), 'photon', null, now)
    expect(
      computeServiceAvailability({
        service: 'photon',
        state: first,
        limits: LIMITS,
        now: now + 1,
      }),
    ).toMatchObject({ waitKind: 'estimated', estimated: true, waitUntil: now + 60_000 })

    // Pasada la espera, un segundo 429 estimado dura 120 s.
    const later = now + 61_000
    const second = applyRateLimit(first, 'photon', null, later)
    expect(
      computeServiceAvailability({
        service: 'photon',
        state: second,
        limits: LIMITS,
        now: later + 1,
      }),
    ).toMatchObject({ waitUntil: later + 120_000, estimated: true })

    const thirdTime = later + 121_000
    const third = applyRateLimit(second, 'photon', undefined, thirdTime)
    expect(
      computeServiceAvailability({
        service: 'photon',
        state: third,
        limits: LIMITS,
        now: thirdTime + 1,
      }),
    ).toMatchObject({ waitUntil: thirdTime + 240_000 })
  })

  it('un acierto limpia la espera y reinicia el contador de 429 estimados', () => {
    const afterLimit = applyRateLimit(emptyUsageState(NOON), 'nominatim', null, NOON)
    const recovered = recordSuccess(afterLimit, 'nominatim', NOON + 1000)
    expect(
      computeServiceAvailability({
        service: 'nominatim',
        state: recovered,
        limits: LIMITS,
        now: NOON + 1000,
      }).state,
    ).toBe('available')
    expect(recovered.estimated429Counts.nominatim).toBe(0)
  })
})

describe('estado de Overpass', () => {
  it('lee "N slots available now"', () => {
    expect(parseOverpassStatus('2 slots available now.\n', NOON)).toEqual({ state: 'available' })
    expect(parseOverpassStatus('1 slot available now.', NOON)).toEqual({ state: 'available' })
  })

  it('lee "Slot available after" con fecha ISO y segundos', () => {
    const iso = new Date(NOON + 30_000).toISOString()
    expect(
      parseOverpassStatus(`Slot available after: ${iso}, in 30 seconds.\n`, NOON),
    ).toEqual({ state: 'waiting', availableAt: NOON + 30_000, seconds: 30 })
  })

  it('usa los segundos si la fecha no es parseable', () => {
    expect(parseOverpassStatus('Slot available after: raro, in 45 seconds.', NOON)).toEqual({
      state: 'waiting',
      availableAt: NOON + 45_000,
      seconds: 45,
    })
  })

  it('devuelve null si no reconoce el texto o hay 0 slots', () => {
    expect(parseOverpassStatus('texto desconocido', NOON)).toBeNull()
    expect(parseOverpassStatus('0 slots available now.', NOON)).toBeNull()
  })

  it('un 502/504 deja el servicio saturado sin hora conocida', () => {
    const next = applySaturated(emptyUsageState(NOON), 'overpass', NOON)
    expect(
      computeServiceAvailability({
        service: 'overpass',
        state: next,
        limits: LIMITS,
        now: NOON + 10_000,
      }),
    ).toMatchObject({ state: 'saturated', waitKind: 'saturated', waitUntil: null })
  })

  it('el estado disponible de Overpass limpia la saturacion y la espera', () => {
    const saturated = applySaturated(emptyUsageState(NOON), 'overpass', NOON)
    const available = applyOverpassStatus(saturated, { state: 'available' }, NOON + 1000)
    expect(
      computeServiceAvailability({
        service: 'overpass',
        state: available,
        limits: LIMITS,
        now: NOON + 1000,
      }).state,
    ).toBe('available')

    const waiting = applyOverpassStatus(
      available,
      { state: 'waiting', availableAt: NOON + 30_000, seconds: 30 },
      NOON + 1000,
    )
    expect(
      computeServiceAvailability({
        service: 'overpass',
        state: waiting,
        limits: LIMITS,
        now: NOON + 2000,
      }),
    ).toMatchObject({
      state: 'waiting',
      waitKind: 'overpass-status',
      waitUntil: NOON + 30_000,
      estimated: false,
    })
  })
})

describe('limite diario local', () => {
  it('cuenta peticiones y bloquea al llegar al limite hasta la medianoche', () => {
    let state = emptyUsageState(NOON)
    for (let index = 0; index < 3; index += 1) state = incrementUsage(state, 'nominatim', NOON)

    const availability = computeServiceAvailability({
      service: 'nominatim',
      state,
      limits: { ...LIMITS, nominatim: 3 },
      now: NOON,
    })
    expect(availability).toMatchObject({
      state: 'waiting',
      count: 3,
      limit: 3,
      remaining: 0,
      waitKind: 'daily-limit',
      waitUntil: nextLocalMidnight(NOON),
      estimated: false,
    })

    // Al dia siguiente vuelve a estar disponible con el contador a cero.
    const tomorrow = nextLocalMidnight(NOON) + 1000
    expect(
      computeServiceAvailability({
        service: 'nominatim',
        state,
        limits: { ...LIMITS, nominatim: 3 },
        now: tomorrow,
      }),
    ).toMatchObject({ state: 'available', count: 0, remaining: 3 })
  })

  it('conserva las esperas al cambiar de dia pero reinicia contadores', () => {
    const atNight = new Date(2026, 5, 15, 23, 59, 0).getTime()
    const state = incrementUsage(applyRateLimit(emptyUsageState(atNight), 'photon', '120', atNight), 'photon', atNight)
    const nextDay = new Date(2026, 5, 16, 0, 0, 5).getTime()
    const rolled = rolloverUsage(state, nextDay)
    expect(rolled.dayKey).toBe('2026-06-16')
    expect(rolled.counts.photon).toBe(0)
    expect(rolled.waits.photon?.kind).toBe('retry-after')
  })

  it('acota los limites editables y usa los valores por defecto si faltan', () => {
    expect(clampServiceLimits({})).toEqual(DEFAULT_SERVICE_LIMITS)
    expect(clampServiceLimits({ nominatim: 0, photon: 999_999, overpass: 50 })).toEqual({
      nominatim: 1,
      photon: 100_000,
      overpass: 50,
    })
    expect(clampServiceLimits({ nominatim: Number.NaN })).toEqual(DEFAULT_SERVICE_LIMITS)
  })
})

describe('formato y deteccion de errores de limite', () => {
  it('formatea cuentas atras', () => {
    expect(formatCountdown(0)).toBe('00:00')
    expect(formatCountdown(-50)).toBe('00:00')
    expect(formatCountdown(59_100)).toBe('01:00')
    expect(formatCountdown(3_600_000 + 62_000)).toBe('1:01:02')
  })

  it('reconoce mensajes de limite existentes', () => {
    expect(isRateLimitError('Exceso (código NOM-429)')).toBe(true)
    expect(isRateLimitError('Exceso (código OVP-429)')).toBe(true)
    expect(isRateLimitError('Límite diario de referencia de la app alcanzado para Photon.')).toBe(
      true,
    )
    expect(isRateLimitError('No se encontró (código NOM-404)')).toBe(false)
    expect(isRateLimitError(null)).toBe(false)
  })
})
