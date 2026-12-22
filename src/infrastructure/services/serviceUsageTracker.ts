import {
  applyOverpassStatus,
  applyRateLimit,
  applySaturated,
  clampServiceLimits,
  computeServiceAvailability,
  computeServiceAvailabilityMap,
  DEFAULT_SERVICE_LIMITS,
  emptyUsageState,
  incrementUsage,
  recordSuccess,
  rolloverUsage,
  SERVICE_IDS,
  type OverpassStatus,
  type ServiceAvailability,
  type ServiceId,
  type ServiceLimits,
  type ServiceUsageState,
} from '@/domain/services/serviceAvailability'

/**
 * Contador local de peticiones y esperas por servicio.
 *
 * Vive en localStorage para sobrevivir a recargar la pagina y ser sincrono:
 * cada peticion real necesita consultar y anotar el cupo antes de salir a la
 * red. En tests se inyecta un almacenamiento en memoria.
 */

export const SERVICE_USAGE_STORAGE_KEY = 'geocoder.serviceUsage.v1'

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface BeginRequestResult {
  readonly allowed: boolean
  readonly availability: ServiceAvailability
}

export interface ServiceUsageTracker {
  getLimits(): ServiceLimits
  setLimits(limits: ServiceLimits): void
  getState(): ServiceUsageState
  getAvailability(service: ServiceId, now?: number): ServiceAvailability
  getSnapshot(now?: number): Readonly<Record<ServiceId, ServiceAvailability>>
  beginRequest(service: ServiceId, now?: number): BeginRequestResult
  recordRateLimit(
    service: ServiceId,
    retryAfterHeader: string | null | undefined,
    now?: number,
  ): ServiceAvailability
  recordSuccess(service: ServiceId, now?: number): void
  recordSaturated(service: ServiceId, now?: number): ServiceAvailability
  applyOverpassStatus(status: OverpassStatus, now?: number): void
  subscribe(listener: () => void): () => void
  reset(): void
}

function defaultNow(): number {
  return Date.now()
}

function memoryStorage(): StorageLike {
  const map = new Map<string, string>()
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value)
    },
    removeItem: (key) => {
      map.delete(key)
    },
  }
}

function browserStorage(): StorageLike {
  try {
    if (typeof localStorage !== 'undefined') {
      const probe = '__geocoder_probe__'
      localStorage.setItem(probe, '1')
      localStorage.removeItem(probe)
      return localStorage
    }
  } catch {
    // Modo privado o almacenamiento bloqueado: se degrada a memoria.
  }
  return memoryStorage()
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

/** Normaliza lo leido del almacenamiento sin confiar en su forma. */
export function parseUsageState(raw: string | null, now: number): ServiceUsageState {
  if (!raw) return emptyUsageState(now)
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return emptyUsageState(now)
    const record = parsed as Record<string, unknown>
    const dayKey = typeof record.dayKey === 'string' ? record.dayKey : ''
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) return emptyUsageState(now)

    const rawCounts = (record.counts ?? {}) as Record<string, unknown>
    const rawEstimated = (record.estimated429Counts ?? {}) as Record<string, unknown>
    const rawWaits = (record.waits ?? {}) as Record<string, unknown>
    const counts = {} as Record<ServiceId, number>
    const estimated429Counts = {} as Record<ServiceId, number>
    for (const service of SERVICE_IDS) {
      counts[service] = isFiniteNumber(rawCounts[service]) ? Math.floor(rawCounts[service]) : 0
      estimated429Counts[service] = isFiniteNumber(rawEstimated[service])
        ? Math.floor(rawEstimated[service])
        : 0
    }

    const waits: Partial<Record<ServiceId, NonNullable<ServiceUsageState['waits'][ServiceId]>>> = {}
    for (const service of SERVICE_IDS) {
      const rawWait = rawWaits[service]
      if (typeof rawWait !== 'object' || rawWait === null) continue
      const wait = rawWait as Record<string, unknown>
      const kind = wait.kind
      if (
        kind !== 'retry-after' &&
        kind !== 'estimated' &&
        kind !== 'overpass-status' &&
        kind !== 'saturated'
      ) {
        continue
      }
      const setAt = isFiniteNumber(wait.setAt) ? wait.setAt : now
      const until = wait.until === null ? null : isFiniteNumber(wait.until) ? wait.until : null
      if (kind !== 'saturated' && until === null) continue
      waits[service] = {
        kind,
        setAt,
        until,
        estimated: kind === 'estimated' || wait.estimated === true,
      }
    }

    return { dayKey, counts, waits, estimated429Counts }
  } catch {
    return emptyUsageState(now)
  }
}

export function createServiceUsageTracker(
  options: {
    readonly storage?: StorageLike | null
    readonly now?: () => number
    readonly limits?: ServiceLimits
    readonly key?: string
  } = {},
): ServiceUsageTracker {
  const now = options.now ?? defaultNow
  const storage = options.storage === undefined ? browserStorage() : options.storage
  const key = options.key ?? SERVICE_USAGE_STORAGE_KEY
  let limits = clampServiceLimits(options.limits ?? DEFAULT_SERVICE_LIMITS)
  const listeners = new Set<() => void>()

  const initialNow = now()
  let state = parseUsageState(
    storage ? (() => {
      try {
        return storage.getItem(key)
      } catch {
        return null
      }
    })() : null,
    initialNow,
  )

  const persist = () => {
    if (!storage) return
    try {
      storage.setItem(key, JSON.stringify(state))
    } catch {
      // Si el almacenamiento se llena o bloquea, el contador sigue en memoria.
    }
  }

  const notify = () => {
    for (const listener of listeners) listener()
  }

  const replace = (next: ServiceUsageState, persistChange = true) => {
    state = next
    if (persistChange) persist()
    notify()
  }

  return {
    getLimits: () => limits,

    setLimits: (next) => {
      limits = clampServiceLimits(next)
      notify()
    },

    getState: () => state,

    getAvailability: (service, at) =>
      computeServiceAvailability({
        service,
        state,
        limits,
        now: at ?? now(),
      }),

    getSnapshot: (at) =>
      computeServiceAvailabilityMap({ state, limits, now: at ?? now() }),

    beginRequest: (service, at) => {
      const currentNow = at ?? now()
      const availability = computeServiceAvailability({
        service,
        state,
        limits,
        now: currentNow,
      })
      if (availability.state !== 'available') return { allowed: false, availability }

      const rolled = rolloverUsage(state, currentNow)
      state = incrementUsage(rolled, service, currentNow)
      persist()
      notify()
      return { allowed: true, availability }
    },

    recordRateLimit: (service, retryAfterHeader, at) => {
      const currentNow = at ?? now()
      replace(applyRateLimit(state, service, retryAfterHeader, currentNow))
      return computeServiceAvailability({ service, state, limits, now: currentNow })
    },

    recordSuccess: (service, at) => {
      const currentNow = at ?? now()
      const next = recordSuccess(state, service, currentNow)
      if (next !== state) replace(next)
    },

    recordSaturated: (service, at) => {
      const currentNow = at ?? now()
      replace(applySaturated(state, service, currentNow))
      return computeServiceAvailability({ service, state, limits, now: currentNow })
    },

    applyOverpassStatus: (status, at) => {
      const currentNow = at ?? now()
      const previous = state
      const next = applyOverpassStatus(previous, status, currentNow)
      if (next !== previous) replace(next)
    },

    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    reset: () => {
      limits = DEFAULT_SERVICE_LIMITS
      state = emptyUsageState(now())
      try {
        storage?.removeItem(key)
      } catch {
        // Ignorado: el estado en memoria ya quedo vacio.
      }
      notify()
    },
  }
}

let globalTracker: ServiceUsageTracker | null = null

export function getServiceUsageTracker(): ServiceUsageTracker {
  globalTracker ??= createServiceUsageTracker()
  return globalTracker
}

/** Solo para tests: reinicia el contador global y limpia su persistencia. */
export function resetServiceUsageTrackerForTests(): void {
  globalTracker?.reset()
  globalTracker = null
}

export function setServiceUsageTrackerForTests(tracker: ServiceUsageTracker | null): void {
  globalTracker = tracker
}
