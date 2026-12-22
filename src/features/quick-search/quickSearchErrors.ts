import {
  isRateLimitError,
  SERVICE_IDS,
  SERVICE_LABELS,
  type ServiceId,
} from '@/domain/services/serviceAvailability'
import { describeQuickSearchError, type QuickSearchError } from '@/domain/services/quickSearch'

/** Utilidades de presentacion de errores de la busqueda rapida. */

export function formatQuickSearchError(error: QuickSearchError): string {
  return describeQuickSearchError(error)
}

/** Quita errores repetidos (mismo proveedor, codigo y mensaje). */
export function uniqueQuickSearchErrors(errors: readonly QuickSearchError[]): QuickSearchError[] {
  const seen = new Set<string>()
  return errors.filter((error) => {
    const key = `${error.provider}|${error.reference ?? ''}|${error.message}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/**
 * Servicio afectado por un error: primero por el prefijo del codigo
 * (NOM/NOMR -> nominatim, PHO/PHOL -> photon, OVP -> overpass) y, si no hay
 * codigo, por el nombre del proveedor o su mensaje.
 */
export function affectedServiceForError(error: QuickSearchError): ServiceId | null {
  const reference = (error.reference ?? '').trim().toUpperCase()
  if (reference.startsWith('NOM')) return 'nominatim'
  if (reference.startsWith('PHO')) return 'photon'
  if (reference.startsWith('OVP')) return 'overpass'

  const provider = error.provider.trim().toLowerCase()
  if (provider === 'nominatim' || provider === 'nominatim-reverse') return 'nominatim'
  if (provider === 'photon' || provider === 'photon-places') return 'photon'
  if (provider === 'overpass') return 'overpass'

  const message = formatQuickSearchError(error).toLocaleLowerCase('es')
  for (const service of SERVICE_IDS) {
    if (message.includes(SERVICE_LABELS[service].toLocaleLowerCase('es'))) return service
  }
  return null
}

/** Primer error de limite de peticiones, si lo hay. */
export function findRateLimitError(errors: readonly QuickSearchError[]): QuickSearchError | null {
  return errors.find((error) => isRateLimitError(formatQuickSearchError(error))) ?? null
}
