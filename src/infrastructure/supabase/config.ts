/**
 * Lectura de la configuracion publica de Supabase.
 *
 * Solo se usan la URL del proyecto y la clave publicable. Nunca una clave
 * secreta ni de servicio: todo esto acaba en el navegador.
 */

export interface SupabaseEnv {
  readonly VITE_SUPABASE_URL?: string | undefined
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string | undefined
}

export interface SupabaseConfig {
  readonly url: string
  readonly key: string
}

export function readSupabaseConfig(env: SupabaseEnv): SupabaseConfig | null {
  const url = typeof env.VITE_SUPABASE_URL === 'string' ? env.VITE_SUPABASE_URL.trim() : ''
  const key =
    typeof env.VITE_SUPABASE_PUBLISHABLE_KEY === 'string'
      ? env.VITE_SUPABASE_PUBLISHABLE_KEY.trim()
      : ''

  if (url === '' || key === '') return null
  return { url, key }
}
