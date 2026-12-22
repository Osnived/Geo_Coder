import { describe, expect, it } from 'vitest'

import { readSupabaseConfig } from './config'
import { createSupabaseRuntime } from './runtime'

describe('configuración de Supabase', () => {
  it('lee URL y clave publicable recortando espacios', () => {
    expect(
      readSupabaseConfig({
        VITE_SUPABASE_URL: ' https://proyecto.supabase.co ',
        VITE_SUPABASE_PUBLISHABLE_KEY: ' pk_publica ',
      }),
    ).toEqual({ url: 'https://proyecto.supabase.co', key: 'pk_publica' })
  })

  it('devuelve null si falta cualquiera de las dos variables', () => {
    expect(readSupabaseConfig({})).toBeNull()
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: 'https://proyecto.supabase.co' })).toBeNull()
    expect(readSupabaseConfig({ VITE_SUPABASE_PUBLISHABLE_KEY: 'pk' })).toBeNull()
    expect(
      readSupabaseConfig({ VITE_SUPABASE_URL: '  ', VITE_SUPABASE_PUBLISHABLE_KEY: 'pk' }),
    ).toBeNull()
  })

  it('sin configuración el runtime no sale a la red y devuelve AUTH-CONFIG', async () => {
    const runtime = createSupabaseRuntime({})

    expect(await runtime.auth.restoreSession()).toBeNull()
    expect(await runtime.auth.signIn('ana@empresa.es', 'secreta')).toMatchObject({
      ok: false,
      error: { code: 'AUTH-CONFIG' },
    })
    await expect(
      runtime.errorLogger.log({
        reference: 'OVP-429',
        provider: 'overpass',
        message: 'Límite.',
      }),
    ).resolves.toBeUndefined()
  })
})
