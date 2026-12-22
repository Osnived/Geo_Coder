import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'

import { ERROR_LOG_LIMITS } from '@/domain/services/errorLog'

import { createSupabaseErrorLogger } from './errorLogger'

function makeClient(insertImpl?: (row: unknown) => Promise<unknown>) {
  const insert = vi.fn(
    insertImpl ?? (() => Promise.resolve({ error: null, status: 201, statusText: 'Created' })),
  )
  const from = vi.fn((_table: string) => ({ insert }))
  const schema = vi.fn((_schema: string) => ({ from }))
  const client = { schema } as unknown as SupabaseClient
  return { client, insert, from, schema }
}

describe('createSupabaseErrorLogger', () => {
  it('inserta en geocoder.error_logs solo los cuatro campos del error', async () => {
    const fake = makeClient()
    const logger = createSupabaseErrorLogger(fake.client)

    await logger.log({
      reference: 'NOM-429',
      provider: 'nominatim',
      message: 'Demasiadas peticiones.',
      detail: 'HTTP 429',
    })

    expect(fake.schema).toHaveBeenCalledWith('geocoder')
    expect(fake.from).toHaveBeenCalledWith('error_logs')
    expect(fake.insert).toHaveBeenCalledWith({
      reference: 'NOM-429',
      provider: 'nominatim',
      message: 'Demasiadas peticiones.',
      detail: 'HTTP 429',
    })
  })

  it('recorta cada campo a la longitud máxima de la columna', async () => {
    const fake = makeClient()
    const logger = createSupabaseErrorLogger(fake.client)

    await logger.log({
      reference: `R${'1'.repeat(50)}`,
      provider: 'P'.repeat(90),
      message: 'M'.repeat(900),
      detail: 'D'.repeat(3000),
    })

    const row = fake.insert.mock.calls[0]?.[0] as Record<string, string | null>
    expect(row.reference).toHaveLength(ERROR_LOG_LIMITS.reference)
    expect(row.provider).toHaveLength(ERROR_LOG_LIMITS.provider)
    expect(row.message).toHaveLength(ERROR_LOG_LIMITS.message)
    expect(row.detail).toHaveLength(ERROR_LOG_LIMITS.detail)
    expect(Object.keys(row).sort()).toEqual(['detail', 'message', 'provider', 'reference'])
  })

  it('guarda detail nulo cuando no se aporta', async () => {
    const fake = makeClient()
    const logger = createSupabaseErrorLogger(fake.client)

    await logger.log({ reference: 'OVP-429', provider: 'overpass', message: 'Límite.' })

    expect(fake.insert).toHaveBeenCalledWith({
      reference: 'OVP-429',
      provider: 'overpass',
      message: 'Límite.',
      detail: null,
    })
  })

  it('ignora silenciosamente errores del insert', async () => {
    const fake = makeClient(() =>
      Promise.resolve({ error: { message: 'permiso denegado', code: '42501' } }),
    )
    const logger = createSupabaseErrorLogger(fake.client)

    await expect(
      logger.log({ reference: 'OVP-429', provider: 'overpass', message: 'Límite.' }),
    ).resolves.toBeUndefined()
  })

  it('ignora silenciosamente excepciones del insert', async () => {
    const fake = makeClient(() => Promise.reject(new Error('sin red')))
    const logger = createSupabaseErrorLogger(fake.client)

    await expect(
      logger.log({ reference: 'OVP-429', provider: 'overpass', message: 'Límite.' }),
    ).resolves.toBeUndefined()
  })

  it('sin cliente no intenta nada', async () => {
    const logger = createSupabaseErrorLogger(null)

    await expect(
      logger.log({ reference: 'OVP-429', provider: 'overpass', message: 'Límite.' }),
    ).resolves.toBeUndefined()
  })
})
