import {
  parseOverpassStatus,
  type OverpassStatus,
} from '@/domain/services/serviceAvailability'

import { getServiceUsageTracker, type ServiceUsageTracker } from './serviceUsageTracker'

/**
 * Consulta puntual del estado de Overpass.
 *
 * Solo se llama al abrir el panel de estado o al pulsar "Comprobar"; nunca en
 * bucle. No consume el contador diario de consultas de busqueda de la app.
 */

export const OVERPASS_STATUS_URL = 'https://overpass-api.de/api/status'
const STATUS_TIMEOUT_MS = 10_000

export type StatusFetcher = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>

export interface OverpassStatusCheckResult {
  readonly ok: boolean
  readonly checkedAt: number
  readonly status: OverpassStatus | null
  readonly saturated: boolean
  readonly error: string | null
}

let statusFetcher: StatusFetcher = (input, init) => fetch(input, init)

export function setOverpassStatusFetcherForTests(next: StatusFetcher | null): void {
  statusFetcher = next ?? ((input, init) => fetch(input, init))
}

export function resetOverpassStatusFetcherForTests(): void {
  statusFetcher = (input, init) => fetch(input, init)
}

export async function refreshOverpassStatus(options: {
  readonly tracker?: ServiceUsageTracker
  readonly now?: () => number
  readonly fetcher?: StatusFetcher
  readonly signal?: AbortSignal
} = {}): Promise<OverpassStatusCheckResult> {
  const tracker = options.tracker ?? getServiceUsageTracker()
  const now = options.now ?? (() => Date.now())
  const fetcher = options.fetcher ?? statusFetcher
  const controller = new AbortController()
  const timer = setTimeout(() => {
    controller.abort(new DOMException('timeout', 'TimeoutError'))
  }, STATUS_TIMEOUT_MS)
  const onAbort = () => {
    controller.abort(options.signal?.reason)
  }
  if (options.signal) {
    if (options.signal.aborted) onAbort()
    else options.signal.addEventListener('abort', onAbort, { once: true })
  }

  try {
    const response = await fetcher(OVERPASS_STATUS_URL, {
      signal: controller.signal,
      headers: { Accept: 'text/plain' },
      credentials: 'omit',
    })
    const checkedAt = now()

    if (response.status === 502 || response.status === 504) {
      tracker.recordSaturated('overpass', checkedAt)
      return {
        ok: true,
        checkedAt,
        status: null,
        saturated: true,
        error: null,
      }
    }

    if (!response.ok) {
      return {
        ok: false,
        checkedAt,
        status: null,
        saturated: false,
        error: `El servidor de estado respondió ${String(response.status)}.`,
      }
    }

    const text = await response.text()
    const status = parseOverpassStatus(text, checkedAt)
    if (status) tracker.applyOverpassStatus(status, checkedAt)
    return {
      ok: status !== null,
      checkedAt,
      status,
      saturated: false,
      error: status === null ? 'No se reconoció el estado devuelto por Overpass.' : null,
    }
  } catch (error) {
    const checkedAt = now()
    const aborted = error instanceof DOMException && error.name === 'AbortError'
    return {
      ok: false,
      checkedAt,
      status: null,
      saturated: false,
      error: aborted
        ? 'No se pudo comprobar el estado: sin conexión o tiempo agotado.'
        : 'No se pudo comprobar el estado de Overpass.',
    }
  } finally {
    clearTimeout(timer)
    options.signal?.removeEventListener('abort', onAbort)
  }
}
