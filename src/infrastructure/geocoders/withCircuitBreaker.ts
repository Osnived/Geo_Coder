import { ProviderError, type GeocoderProvider } from '@/domain/services/geocoderProvider'

/**
 * Corta las peticiones a un proveedor que acaba de fallar por indisponibilidad.
 *
 * Sin esto, con Nominatim caido cada registro del lote pagaria de nuevo los
 * reintentos y la espera antes de pasar al proveedor de emergencia. Tras un
 * fallo de red, bloqueo, limite o tiempo agotado, durante `cooldownMs` las
 * llamadas fallan al instante con el mismo error y la cascada sigue adelante.
 */

const UNAVAILABLE_CODES: readonly string[] = ['NETWORK', 'FORBIDDEN', 'RATE_LIMITED', 'TIMEOUT']

export interface CircuitBreakerOptions {
  readonly cooldownMs: number
  readonly now?: () => number
}

export function withCircuitBreaker(
  provider: GeocoderProvider,
  options: CircuitBreakerOptions,
): GeocoderProvider {
  const now = options.now ?? (() => Date.now())
  let openUntil = 0
  let lastError: ProviderError | null = null

  return {
    name: provider.name,
    requestsPerSecond: provider.requestsPerSecond,

    async search(query, searchOptions) {
      if (lastError && now() < openUntil) throw lastError

      try {
        const result = await provider.search(query, searchOptions)
        lastError = null
        return result
      } catch (error) {
        if (error instanceof ProviderError && UNAVAILABLE_CODES.includes(error.code)) {
          lastError = error
          openUntil = now() + options.cooldownMs
        }
        throw error
      }
    },
  }
}
