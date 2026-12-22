import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * Cliente de Supabase para Geocoder.
 *
 * El proyecto se comparte con otras aplicaciones: todo lo propio vive en el
 * schema `geocoder` y la sesion se persiste para sobrevivir a recargar.
 */

export const GEOCODER_SCHEMA = 'geocoder'

export interface GeocoderClientOptions {
  readonly db: { readonly schema: string }
  readonly auth: {
    readonly persistSession: boolean
    readonly autoRefreshToken: boolean
    readonly detectSessionInUrl: boolean
  }
}

export type SupabaseClientFactory = (
  url: string,
  key: string,
  options: GeocoderClientOptions,
) => SupabaseClient

const defaultFactory: SupabaseClientFactory = (url, key, options) =>
  createClient(url, key, options) as unknown as SupabaseClient

export function createGeocoderClient(
  url: string,
  key: string,
  factory: SupabaseClientFactory = defaultFactory,
): SupabaseClient {
  return factory(url, key, {
    db: { schema: GEOCODER_SCHEMA },
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  })
}
