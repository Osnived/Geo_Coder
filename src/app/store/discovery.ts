import type { PlaceDiscoveryProvider } from '@/domain/services/placeDiscovery'
import type { ReverseGeocoder } from '@/domain/services/reverseGeocoder'
import { createIndexedDbCache, createMemoryCache } from '@/infrastructure/geocoders/cache'
import { withDiscoveryCache } from '@/infrastructure/geocoders/withDiscoveryCache'
import { isIndexedDbAvailable } from '@/infrastructure/storage'
import { createNominatimReverseGeocoder } from '@/providers/nominatim/NominatimReverseProvider'
import { createOverpassProvider } from '@/providers/overpass/OverpassProvider'

/**
 * Proveedores de descubrimiento de locales activos.
 *
 * Las busquedas que salen bien se guardan un dia. Sin limitador propio: cada
 * busqueda la pide el usuario a mano. El ritmo de la geocodificacion inversa lo marca `minIntervalMs` del proveedor.
 */

const DISCOVERY_CACHE_MS = 24 * 60 * 60 * 1000

let provider: PlaceDiscoveryProvider | null = null
let reverse: ReverseGeocoder | null = null

export function getDiscoveryProvider(): PlaceDiscoveryProvider {
  if (!provider) {
    const options = { maxAgeMs: DISCOVERY_CACHE_MS }
    const cache = isIndexedDbAvailable()
      ? createIndexedDbCache(undefined, options)
      : createMemoryCache(options)
    provider = withDiscoveryCache(createOverpassProvider(), cache)
  }
  return provider
}

export function getReverseGeocoder(): ReverseGeocoder {
  reverse ??= createNominatimReverseGeocoder()
  return reverse
}

/** Solo para tests: sustituye los proveedores de descubrimiento. */
export function setDiscoveryProvider(next: PlaceDiscoveryProvider | null): void {
  provider = next
}

export function setReverseGeocoder(next: ReverseGeocoder | null): void {
  reverse = next
}
