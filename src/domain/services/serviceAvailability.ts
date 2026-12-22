/**
 * Disponibilidad y limite diario propio de la aplicacion por servicio externo.
 *
 * El dominio no conoce localStorage ni fetch: modela los contadores, las
 * esperas y las transiciones puras para poder probarlas con reloj fijo.
 *
 * El limite diario es una referencia de la app, no un cupo del proveedor: el
 * proveedor puede limitar antes porque cuenta por red y no por esta aplicacion.
 */

export const SERVICE_IDS = ['nominatim', 'photon', 'overpass'] as const
export type ServiceId = (typeof SERVICE_IDS)[number]

export const SERVICE_LABELS: Readonly<Record<ServiceId, string>> = {
  nominatim: 'Nominatim',
  photon: 'Photon',
  overpass: 'Overpass',
}

export interface ServiceLimits {
  readonly nominatim: number
  readonly photon: number
  readonly overpass: number
}

export const DEFAULT_SERVICE_LIMITS: ServiceLimits = {
  nominatim: 1000,
  photon: 1000,
  overpass: 1000,
}

export const MIN_SERVICE_LIMIT = 1
export const MAX_SERVICE_LIMIT = 100_000

/** Espera inicial de un 429 sin Retry-After legible y tope al duplicarla. */
export const ESTIMATED_RETRY_BASE_MS = 60_000
export const ESTIMATED_RETRY_MAX_MS = 15 * 60_000

export type WaitKind =
  | 'daily-limit'
  | 'retry-after'
  | 'estimated'
  | 'overpass-status'
  | 'saturated'

export interface PersistedWait {
  readonly kind: Exclude<WaitKind, 'daily-limit'>
  readonly setAt: number
  /** `null` solo para `saturated`: el servidor esta saturado y no da hora. */
  readonly until: number | null
  /** True cuando la espera es una estimacion de la app, no una hora del proveedor. */
  readonly estimated: boolean
}

export interface ServiceUsageState {
  /** Dia local YYYY-MM-DD al que pertenecen los contadores. */
  readonly dayKey: string
  readonly counts: Readonly<Record<ServiceId, number>>
  readonly waits: Readonly<Partial<Record<ServiceId, PersistedWait>>>
  /** Cuantas veces seguidas se respondio 429 sin Retry-After legible. */
  readonly estimated429Counts: Readonly<Record<ServiceId, number>>
}

export type ServiceAvailabilityState = 'available' | 'waiting' | 'saturated'

export interface ServiceAvailability {
  readonly service: ServiceId
  readonly state: ServiceAvailabilityState
  readonly count: number
  readonly limit: number
  readonly remaining: number
  /** 0..100, acotado para la barra. */
  readonly usedPercentage: number
  readonly waitKind: WaitKind | null
  readonly waitUntil: number | null
  readonly estimated: boolean
  readonly dayKey: string
}

export type OverpassStatus =
  | { readonly state: 'available' }
  | { readonly state: 'waiting'; readonly availableAt: number; readonly seconds: number }

function zeroCounts(): Record<ServiceId, number> {
  return { nominatim: 0, photon: 0, overpass: 0 }
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** Clave del dia local, no UTC: el limite se reinicia a la medianoche local. */
export function localDayKey(now: number): string {
  const date = new Date(now)
  return `${String(date.getFullYear())}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

/** Instante de la proxima medianoche local (00:00 del dia siguiente). */
export function nextLocalMidnight(now: number): number {
  const date = new Date(now)
  date.setHours(24, 0, 0, 0)
  return date.getTime()
}

export function emptyUsageState(now: number): ServiceUsageState {
  return {
    dayKey: localDayKey(now),
    counts: zeroCounts(),
    waits: {},
    estimated429Counts: zeroCounts(),
  }
}

/**
 * Si cambio el dia local, los contadores vuelven a cero. Las esperas se
 * conservan porque un 429 o un Overpass saturado pueden cruzar la medianoche.
 */
export function rolloverUsage(state: ServiceUsageState, now: number): ServiceUsageState {
  const dayKey = localDayKey(now)
  if (state.dayKey === dayKey) return state
  return {
    dayKey,
    counts: zeroCounts(),
    waits: state.waits,
    estimated429Counts: zeroCounts(),
  }
}

export function mapProviderToService(providerName: string): ServiceId | null {
  const normalized = providerName.trim().toLowerCase()
  if (normalized === 'nominatim' || normalized === 'nominatim-reverse') return 'nominatim'
  if (normalized === 'photon' || normalized === 'photon-places') return 'photon'
  if (normalized === 'overpass') return 'overpass'
  return null
}

export function clampServiceLimit(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  const rounded = Math.floor(value)
  if (rounded < MIN_SERVICE_LIMIT) return MIN_SERVICE_LIMIT
  if (rounded > MAX_SERVICE_LIMIT) return MAX_SERVICE_LIMIT
  return rounded
}

export function clampServiceLimits(limits: Partial<ServiceLimits> | null | undefined): ServiceLimits {
  return {
    nominatim: clampServiceLimit(limits?.nominatim, DEFAULT_SERVICE_LIMITS.nominatim),
    photon: clampServiceLimit(limits?.photon, DEFAULT_SERVICE_LIMITS.photon),
    overpass: clampServiceLimit(limits?.overpass, DEFAULT_SERVICE_LIMITS.overpass),
  }
}

/**
 * Retry-After en milisegundos a partir de su cabecera HTTP.
 *
 * Acepta segundos ("120") o fecha HTTP ("Wed, 21 Oct 2026 07:28:00 GMT"). Si
 * el navegador no la expone por CORS o no es legible, devuelve null para que
 * se use la espera estimada.
 */
export function parseRetryAfter(value: string | null | undefined, now: number): number | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  if (text === '') return null

  if (/^\d+(?:\.\d+)?$/.test(text)) {
    const seconds = Number(text)
    if (!Number.isFinite(seconds) || seconds < 0) return null
    return Math.round(seconds * 1000)
  }

  const timestamp = Date.parse(text)
  if (Number.isNaN(timestamp)) return null
  return Math.max(0, timestamp - now)
}

/** 60 s, 120 s, 240 s... con tope de 15 min segun cuantos 429 seguidos hubo. */
export function estimatedRetryDelayMs(previousEstimatedCount: number): number {
  const exponent = Math.max(0, Math.min(20, Math.floor(previousEstimatedCount)))
  return Math.min(ESTIMATED_RETRY_BASE_MS * 2 ** exponent, ESTIMATED_RETRY_MAX_MS)
}

export function applyRateLimit(
  state: ServiceUsageState,
  service: ServiceId,
  retryAfterHeader: string | null | undefined,
  now: number,
): ServiceUsageState {
  const current = rolloverUsage(state, now)
  const retryAfterMs = parseRetryAfter(retryAfterHeader, now)

  if (retryAfterMs !== null) {
    return {
      ...current,
      waits: {
        ...current.waits,
        [service]: {
          kind: 'retry-after',
          setAt: now,
          until: now + retryAfterMs,
          estimated: false,
        },
      },
      estimated429Counts: { ...current.estimated429Counts, [service]: 0 },
    }
  }

  const previous = current.estimated429Counts[service]
  return {
    ...current,
    waits: {
      ...current.waits,
      [service]: {
        kind: 'estimated',
        setAt: now,
        until: now + estimatedRetryDelayMs(previous),
        estimated: true,
      },
    },
    estimated429Counts: { ...current.estimated429Counts, [service]: previous + 1 },
  }
}

export function applySaturated(
  state: ServiceUsageState,
  service: ServiceId,
  now: number,
): ServiceUsageState {
  const current = rolloverUsage(state, now)
  return {
    ...current,
    waits: {
      ...current.waits,
      [service]: { kind: 'saturated', setAt: now, until: null, estimated: false },
    },
  }
}

export function applyOverpassStatus(
  state: ServiceUsageState,
  status: OverpassStatus,
  now: number,
): ServiceUsageState {
  const current = rolloverUsage(state, now)

  if (status.state === 'available') {
    const waits = { ...current.waits }
    delete waits.overpass
    return {
      ...current,
      waits,
      estimated429Counts: { ...current.estimated429Counts, overpass: 0 },
    }
  }

  return {
    ...current,
    waits: {
      ...current.waits,
      overpass: {
        kind: 'overpass-status',
        setAt: now,
        until: status.availableAt,
        estimated: false,
      },
    },
  }
}

export function recordSuccess(
  state: ServiceUsageState,
  service: ServiceId,
  now: number,
): ServiceUsageState {
  const current = rolloverUsage(state, now)
  const hasWait = current.waits[service] !== undefined
  const hadEstimated = current.estimated429Counts[service] > 0
  if (!hasWait && !hadEstimated) return current

  const waits = { ...current.waits }
  delete waits[service]
  return {
    ...current,
    waits,
    estimated429Counts: { ...current.estimated429Counts, [service]: 0 },
  }
}

export function incrementUsage(
  state: ServiceUsageState,
  service: ServiceId,
  now: number,
): ServiceUsageState {
  const current = rolloverUsage(state, now)
  return {
    ...current,
    counts: { ...current.counts, [service]: current.counts[service] + 1 },
  }
}

/**
 * Estado visible de un servicio en un instante dado.
 *
 * Prioridad: limite diario local (espera hasta la medianoche) > espera guardada
 * vigente > disponible.
 */
export function computeServiceAvailability(input: {
  readonly service: ServiceId
  readonly state: ServiceUsageState
  readonly limits: ServiceLimits
  readonly now: number
}): ServiceAvailability {
  const { service, limits, now } = input
  const state = rolloverUsage(input.state, now)
  const limit = clampServiceLimit(limits[service], DEFAULT_SERVICE_LIMITS[service])
  const count = state.counts[service]
  const remaining = Math.max(0, limit - count)
  const usedPercentage = limit <= 0 ? 100 : Math.min(100, (count / limit) * 100)

  if (count >= limit) {
    return {
      service,
      state: 'waiting',
      count,
      limit,
      remaining: 0,
      usedPercentage,
      waitKind: 'daily-limit',
      waitUntil: nextLocalMidnight(now),
      estimated: false,
      dayKey: state.dayKey,
    }
  }

  const wait = state.waits[service]
  if (wait) {
    if (wait.kind === 'saturated' || wait.until === null) {
      return {
        service,
        state: 'saturated',
        count,
        limit,
        remaining,
        usedPercentage,
        waitKind: 'saturated',
        waitUntil: null,
        estimated: false,
        dayKey: state.dayKey,
      }
    }
    if (wait.until > now) {
      return {
        service,
        state: 'waiting',
        count,
        limit,
        remaining,
        usedPercentage,
        waitKind: wait.kind,
        waitUntil: wait.until,
        estimated: wait.estimated,
        dayKey: state.dayKey,
      }
    }
  }

  return {
    service,
    state: 'available',
    count,
    limit,
    remaining,
    usedPercentage,
    waitKind: null,
    waitUntil: null,
    estimated: false,
    dayKey: state.dayKey,
  }
}

export function computeServiceAvailabilityMap(input: {
  readonly state: ServiceUsageState
  readonly limits: ServiceLimits
  readonly now: number
}): Readonly<Record<ServiceId, ServiceAvailability>> {
  const result = {} as Record<ServiceId, ServiceAvailability>
  for (const service of SERVICE_IDS) {
    result[service] = computeServiceAvailability({
      service,
      state: input.state,
      limits: input.limits,
      now: input.now,
    })
  }
  return result
}

/**
 * Lee la respuesta en texto de https://overpass-api.de/api/status.
 *
 * "N slots available now." -> disponible.
 * "Slot available after: <ISO>, in N seconds." -> espera exacta.
 * Cualquier otro texto devuelve null: no se inventa un estado.
 */
export function parseOverpassStatus(text: string, now: number): OverpassStatus | null {
  const slots = /(\d+)\s+slots?\s+available\s+now/i.exec(text)
  if (slots) {
    const available = Number(slots[1])
    if (Number.isFinite(available) && available > 0) return { state: 'available' }
  }

  const waiting =
    /Slot available after:\s*([^,\n]+),\s*in\s+(\d+)\s+seconds?\.?/i.exec(text)
  if (waiting) {
    const seconds = Number(waiting[2])
    const rawDate = waiting[1]?.trim() ?? ''
    const parsedDate = Date.parse(rawDate)
    if (!Number.isNaN(parsedDate)) {
      return { state: 'waiting', availableAt: parsedDate, seconds }
    }
    if (Number.isFinite(seconds)) {
      return { state: 'waiting', availableAt: now + seconds * 1000, seconds }
    }
  }

  return null
}

/** Hora local HH:MM:SS o HH:MM para mostrar al usuario. */
export function formatLocalTime(timestamp: number, includeSeconds = false): string {
  return new Date(timestamp).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
    hour12: false,
  })
}

/** Cuenta atras legible: "00:59", "1:02:03". Negativa o cero -> "00:00". */
export function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (hours > 0) return `${String(hours)}:${pad2(minutes)}:${pad2(seconds)}`
  return `${pad2(minutes)}:${pad2(seconds)}`
}

/**
 * True si un texto de error de proveedor corresponde a un limite de peticiones.
 * Reconoce los codigos existentes (NOM-429, PHO-429, OVP-429) y el mensaje base.
 */
export function isRateLimitError(message: string | null | undefined): boolean {
  if (!message) return false
  if (/\(c[oó]digo\s+[A-Z]+-429\)/i.test(message)) return true
  if (/\((?:NOM|NOMR|PHO|PHOL|OVP|GEO)-429\)/i.test(message)) return true
  return /demasiadas peticiones|exceso de solicitudes|l[ií]mite diario|est[aá] en espera/i.test(
    message,
  )
}

/** Descripcion corta reutilizable de una espera o saturacion. */
export function describeWait(availability: ServiceAvailability): string {
  if (availability.state === 'available') return 'Disponible ahora'
  if (availability.state === 'saturated') {
    return 'Servidor saturado; sin hora conocida'
  }
  if (availability.waitUntil === null) return 'En espera'
  const clock = formatLocalTime(availability.waitUntil)
  if (availability.waitKind === 'daily-limit') {
    return `Límite diario de la app alcanzado; vuelve a estar disponible a las ${clock}`
  }
  const prefix = availability.estimated ? 'Espera estimada' : 'En espera'
  return `${prefix}; vuelve a estar disponible a las ${clock}`
}
