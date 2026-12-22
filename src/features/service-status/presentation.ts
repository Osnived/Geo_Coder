import type { ServiceId } from '@/domain/services/serviceAvailability'

/** Entero con separador de miles español: 1234 -> "1.234". */
export function formatCount(value: number): string {
  return String(Math.trunc(value)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

const ERROR_CODE_TO_SERVICE: Readonly<Record<string, ServiceId>> = {
  NOM: 'nominatim',
  NOMR: 'nominatim',
  PHO: 'photon',
  PHOL: 'photon',
  OVP: 'overpass',
}

/**
 * Servicio al que se refiere un mensaje de error por el prefijo de su código.
 *
 * NOM/NOMR -> Nominatim, PHO/PHOL -> Photon, OVP -> Overpass. Si el mensaje no
 * trae un código reconocible devuelve null para no resaltar un servicio al azar.
 */
export function serviceFromError(message: string | null | undefined): ServiceId | null {
  if (!message) return null
  const match = /\b(NOMR|NOM|PHOL|PHO|OVP)\b/i.exec(message)
  if (!match) return null
  const code = match[1]?.toUpperCase() ?? ''
  return ERROR_CODE_TO_SERVICE[code] ?? null
}
