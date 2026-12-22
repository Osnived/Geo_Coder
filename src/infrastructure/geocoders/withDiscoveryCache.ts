import type { PlaceDiscoveryProvider, DiscoveredPlace } from '@/domain/services/placeDiscovery'
import type { ProviderCandidate } from '@/domain/services/geocoderProvider'

import type { GeocodeCache } from './cache'

/**
 * Guarda las busquedas de locales que salieron bien, para no repetirlas contra un
 * servicio publico que a menudo esta saturado.
 *
 * Comparte la tabla con la cache de geocodificacion, que solo mira clave y edad.
 * Un fallo de la cache nunca impide buscar.
 */
export function withDiscoveryCache(
  provider: PlaceDiscoveryProvider,
  cache: GeocodeCache,
): PlaceDiscoveryProvider {
  return {
    name: provider.name,

    async discover(query, options) {
      const key = ['discovery', provider.name, query.country.code, query.brand].join('|')

      const saved = await cache.get(key).catch(() => null)
      if (saved) return saved as unknown as DiscoveredPlace[]

      const places = await provider.discover(query, options)
      // Vacio no se guarda: alguien puede mapear la marca en cualquier momento.
      if (places.length > 0) {
        await cache
          .set(key, provider.name, places as unknown as ProviderCandidate[])
          .catch(() => undefined)
      }
      return places
    },
  }
}
