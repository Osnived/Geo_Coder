/**
 * Registro de errores de proveedores.
 *
 * El dominio solo conoce los tipos, los limites de las columnas de
 * `geocoder.error_logs` y el recorte. El puerto se implementa en
 * `infrastructure` y el store lo invoca sin bloquear el procesamiento.
 */

export const ERROR_LOG_LIMITS = {
  reference: 20,
  provider: 40,
  message: 500,
  detail: 2000,
} as const

export interface ProviderErrorLogInput {
  readonly reference: string
  readonly provider: string
  readonly message: string
  readonly detail?: string | null | undefined
}

/** Fila ya saneada, con las mismas columnas que la tabla. */
export interface ProviderErrorLogEntry {
  readonly reference: string
  readonly provider: string
  readonly message: string
  readonly detail: string | null
}

export interface ProviderErrorLogger {
  log(input: ProviderErrorLogInput): Promise<void>
}

export const NOOP_ERROR_LOGGER: ProviderErrorLogger = {
  log: () => Promise.resolve(),
}

/** Recorta al maximo permitido sin romper el limite de la columna. */
export function trimToMaxLength(value: string, max: number): string {
  return value.trim().slice(0, max)
}

/**
 * Deja cada campo dentro de su limite. `detail` vacio se guarda como `null`
 * porque la columna es opcional; los demas son obligatorios.
 */
export function sanitizeErrorLogInput(input: ProviderErrorLogInput): ProviderErrorLogEntry {
  const detail = trimToMaxLength(input.detail ?? '', ERROR_LOG_LIMITS.detail)

  return {
    reference: trimToMaxLength(input.reference, ERROR_LOG_LIMITS.reference),
    provider: trimToMaxLength(input.provider, ERROR_LOG_LIMITS.provider),
    message: trimToMaxLength(input.message, ERROR_LOG_LIMITS.message),
    detail: detail === '' ? null : detail,
  }
}
