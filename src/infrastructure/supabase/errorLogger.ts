import type { SupabaseClient } from '@supabase/supabase-js'

import {
  sanitizeErrorLogInput,
  type ProviderErrorLogger,
  type ProviderErrorLogInput,
} from '@/domain/services/errorLog'

import { GEOCODER_SCHEMA } from './client'

/**
 * Logger de errores de proveedores contra `geocoder.error_logs`.
 *
 * Solo envia los cuatro campos tecnicos del error, ya recortados. Cualquier
 * fallo del insert se ignora: el registro de errores nunca debe interrumpir
 * una busqueda ni el procesamiento.
 */

export function createSupabaseErrorLogger(client: SupabaseClient | null): ProviderErrorLogger {
  if (!client) {
    return { log: () => Promise.resolve() }
  }

  return {
    async log(input: ProviderErrorLogInput): Promise<void> {
      try {
        const entry = sanitizeErrorLogInput(input)
        await client.schema(GEOCODER_SCHEMA).from('error_logs').insert({
          reference: entry.reference,
          provider: entry.provider,
          message: entry.message,
          detail: entry.detail,
        })
      } catch {
        // Ignorado a proposito: el registro de errores es best-effort.
      }
    },
  }
}
