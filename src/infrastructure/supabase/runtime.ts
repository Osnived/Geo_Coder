import type { AuthPort } from '@/domain/services/auth'
import type { ProviderErrorLogger } from '@/domain/services/errorLog'

import { createAuthAdapter } from './authAdapter'
import { createGeocoderClient } from './client'
import { readSupabaseConfig, type SupabaseEnv } from './config'
import { createSupabaseErrorLogger } from './errorLogger'

/**
 * Cliente de Supabase compartido por autenticacion y registro de errores.
 *
 * Se crea uno solo para que ambos usen la misma sesion persistida. Sin las
 * variables de entorno no se crea cliente: el adaptador devuelve AUTH-CONFIG
 * y el logger no hace nada.
 */
export interface SupabaseRuntime {
  readonly auth: AuthPort
  readonly errorLogger: ProviderErrorLogger
}

export function createSupabaseRuntime(env: SupabaseEnv): SupabaseRuntime {
  const config = readSupabaseConfig(env)
  const client = config === null ? null : createGeocoderClient(config.url, config.key)
  return {
    auth: createAuthAdapter(client),
    errorLogger: createSupabaseErrorLogger(client),
  }
}
