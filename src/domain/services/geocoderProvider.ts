import { emptyComponents, type AddressComponents, type GeocodeQuery } from '../models/geocode'

export { emptyComponents }
export type { AddressComponents }

/**
 * Puerto de geocodificacion (spec seccion 10).
 *
 * El resto de la aplicacion trabaja contra esta interfaz, nunca contra
 * Nominatim, Photon o Google. Las implementaciones viven en `src/providers/`.
 */

/** Candidato crudo del proveedor, todavia sin puntuar por la aplicacion. */
export interface ProviderCandidate {
  readonly latitude: number
  readonly longitude: number
  /** Nombre principal segun el proveedor. */
  readonly name: string
  /** Direccion completa formateada por el proveedor. */
  readonly address: string
  readonly components: AddressComponents
  /**
   * Tipo de lugar segun el proveedor ("supermarket", "restaurant", "house"...).
   * Sirve como senal debil de coincidencia de tipo.
   */
  readonly category: string
  /** Posicion en la lista devuelta por el proveedor. 0 es la primera. */
  readonly rank: number
  /** Respuesta cruda, para trazabilidad (spec principio 7). */
  readonly raw: unknown
}

export type ProviderErrorCode =
  'RATE_LIMITED' | 'FORBIDDEN' | 'TIMEOUT' | 'NETWORK' | 'BAD_RESPONSE' | 'ABORTED'

/** Prefijo de cada proveedor en los codigos de referencia. */
const REFERENCE_PREFIX: Readonly<Record<string, string>> = {
  overpass: 'OVP',
  nominatim: 'NOM',
  'nominatim-reverse': 'NOMR',
  photon: 'PHO',
  'photon-places': 'PHOL',
}

export interface ProviderErrorInfo {
  /** Estado HTTP, si el proveedor llego a responder. */
  readonly status?: number
  /** Detalle tecnico para soporte: servidor, respuesta y duracion. */
  readonly detail?: string
}

export class ProviderError extends Error {
  readonly code: ProviderErrorCode
  readonly provider: string
  /** True si reintentar tiene sentido. */
  readonly retryable: boolean
  readonly status: number | undefined
  readonly detail: string | undefined

  constructor(
    provider: string,
    code: ProviderErrorCode,
    message: string,
    retryable = false,
    info: ProviderErrorInfo = {},
  ) {
    super(message)
    this.name = 'ProviderError'
    this.provider = provider
    this.code = code
    this.retryable = retryable
    this.status = info.status
    this.detail = info.detail
  }

  /** Codigo corto y estable para reportar el fallo, p. ej. "OVP-502". */
  get reference(): string {
    const prefix = REFERENCE_PREFIX[this.provider] ?? 'GEO'
    const suffix: Record<ProviderErrorCode, string> = {
      RATE_LIMITED: '429',
      FORBIDDEN: String(this.status ?? 403),
      TIMEOUT: 'TIMEOUT',
      NETWORK: 'RED',
      BAD_RESPONSE: this.status !== undefined && this.status >= 400 ? String(this.status) : 'RESP',
      ABORTED: 'CANCEL',
    }
    return `${prefix}-${suffix[this.code]}`
  }
}

/** Mensaje para la persona, con el codigo de referencia al final. */
export function describeProviderError(error: ProviderError): string {
  return `${error.message} (código ${error.reference})`
}

export interface SearchOptions {
  readonly signal?: AbortSignal
  /** Maximo de candidatos a pedir. */
  readonly limit?: number
}

export interface GeocoderProvider {
  /** Identificador estable que se guarda en el resultado. */
  readonly name: string
  /** Peticiones por segundo que admite la politica del proveedor. */
  readonly requestsPerSecond: number
  search(query: GeocodeQuery, options?: SearchOptions): Promise<ProviderCandidate[]>
}
