import { ProviderError } from '@/domain/services/geocoderProvider'
import {
  describeWait,
  formatLocalTime,
  mapProviderToService,
  SERVICE_LABELS,
  type ServiceAvailability,
  type ServiceId,
} from '@/domain/services/serviceAvailability'
import { getServiceUsageTracker } from '@/infrastructure/services/serviceUsageTracker'

/** Utilidades HTTP compartidas por los proveedores. */

export interface FetchJsonOptions {
  readonly provider: string
  readonly timeoutMs: number
  readonly signal?: AbortSignal | undefined
}

function combineSignals(
  timeoutMs: number,
  external: AbortSignal | undefined,
): { signal: AbortSignal; cancel: () => void } {
  const controller = new AbortController()
  const timer = setTimeout(() => {
    controller.abort(new DOMException('timeout', 'TimeoutError'))
  }, timeoutMs)

  const onAbort = () => {
    controller.abort(external?.reason)
  }
  if (external) {
    if (external.aborted) onAbort()
    else external.addEventListener('abort', onAbort, { once: true })
  }

  return {
    signal: controller.signal,
    cancel: () => {
      clearTimeout(timer)
      external?.removeEventListener('abort', onAbort)
    },
  }
}


function blockedMessage(service: ServiceId, availability: ServiceAvailability): string {
  const label = SERVICE_LABELS[service]
  if (availability.state === 'saturated') {
    return `${label} está saturado en este momento. Comprueba el estado del servicio antes de reintentar.`
  }
  if (availability.waitUntil === null) return `${label} está en espera.`
  const clock = formatLocalTime(availability.waitUntil)
  if (availability.waitKind === 'daily-limit') {
    return `Límite diario de referencia de la app alcanzado para ${label}. Vuelve a estar disponible a las ${clock}.`
  }
  if (availability.estimated) {
    return `${label} está en espera por una estimación de la app. Vuelve a intentarlo a las ${clock}.`
  }
  return `${label} está en espera hasta las ${clock}.`
}

/**
 * GET JSON con tiempo de espera y errores tipados.
 *
 * Nota sobre Nominatim: su politica pide identificar la aplicacion mediante
 * `User-Agent`, cabecera que los navegadores no permiten fijar. Desde el
 * navegador la identificacion viaja en `Referer`, que se envia solo. Por eso
 * aqui no se intenta poner `User-Agent`: seria ignorado.
 */
export async function fetchJson<T>(url: string, options: FetchJsonOptions): Promise<T> {
  const { signal, cancel } = combineSignals(options.timeoutMs, options.signal)
  const startedAt = Date.now()
  const host = new URL(url).host
  // Sin la consulta en el detalle: puede llevar datos de los registros.
  const info = (outcome: string, status?: number) => ({
    detail: `${host} · ${outcome} · ${((Date.now() - startedAt) / 1000).toFixed(1)} s`,
    ...(status === undefined ? {} : { status }),
  })

  try {
    const service = mapProviderToService(options.provider)
    const tracker = getServiceUsageTracker()
    if (service !== null) {
      const decision = tracker.beginRequest(service)
      if (!decision.allowed) {
        throw new ProviderError(
          options.provider,
          'RATE_LIMITED',
          blockedMessage(service, decision.availability),
          false,
          {
            status: 429,
            detail: `Límite local de la app · ${describeWait(decision.availability)}`,
          },
        )
      }
    }

    const response = await fetch(url, {
      signal,
      headers: { Accept: 'application/json' },
      // Sin credenciales: son APIs publicas.
      credentials: 'omit',
    })

    if (response.status === 429) {
      if (service !== null) {
        tracker.recordRateLimit(service, response.headers.get('retry-after'))
      }
      throw new ProviderError(
        options.provider,
        'RATE_LIMITED',
        'El proveedor rechazo la peticion por exceso de solicitudes.',
        true,
        info('HTTP 429', 429),
      )
    }
    if (response.status === 403) {
      throw new ProviderError(
        options.provider,
        'FORBIDDEN',
        'El proveedor bloqueo la peticion. Revisa su politica de uso.',
        false,
        info('HTTP 403', 403),
      )
    }
    if (!response.ok) {
      throw new ProviderError(
        options.provider,
        'BAD_RESPONSE',
        `Respuesta ${String(response.status)} del proveedor.`,
        response.status >= 500,
        info(`HTTP ${String(response.status)}`, response.status),
      )
    }

    if (service !== null) tracker.recordSuccess(service)
    const body = await response.text()
    try {
      return JSON.parse(body) as T
    } catch {
      // Un 200 que no es JSON (pagina de error o de un proxy) no es un fallo de red.
      throw new ProviderError(
        options.provider,
        'BAD_RESPONSE',
        'El proveedor respondio algo que no se pudo leer.',
        true,
        info(`HTTP ${String(response.status)} sin JSON`, response.status),
      )
    }
  } catch (error) {
    if (error instanceof ProviderError) throw error

    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new ProviderError(
        options.provider,
        'TIMEOUT',
        'El proveedor no respondio a tiempo.',
        true,
        info('tiempo de espera agotado'),
      )
    }
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ProviderError(options.provider, 'ABORTED', 'Peticion cancelada.')
    }
    // Un TypeError de fetch ("NetworkError...", "Failed to fetch") no distingue
    // entre sin conexion, bloqueo CORS o un bloqueador de contenido, asi que se
    // explican las causas probables en lugar de mostrar el texto crudo.
    const offline = typeof navigator !== 'undefined' && !navigator.onLine
    throw new ProviderError(
      options.provider,
      'NETWORK',
      offline
        ? `Sin conexion a internet: no se pudo contactar con ${options.provider}.`
        : `No se pudo contactar con ${options.provider}. Puede estar bloqueando las peticiones por exceso de uso, o un bloqueador de anuncios o la red lo impide.`,
      true,
      info(error instanceof Error ? `${error.name}: ${error.message}` : 'fallo sin detalle'),
    )
  } finally {
    cancel()
  }
}

export function buildUrl(base: string, params: Record<string, string | undefined>): string {
  const url = new URL(base)
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') url.searchParams.set(key, value)
  }
  return url.toString()
}
