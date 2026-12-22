import { describe, expect, it } from 'vitest'

import {
  ERROR_LOG_LIMITS,
  sanitizeErrorLogInput,
  trimToMaxLength,
  type ProviderErrorLogInput,
} from './errorLog'

describe('trimToMaxLength', () => {
  it('recorta a la longitud maxima y quita espacios de los extremos', () => {
    expect(trimToMaxLength('  hola  ', 10)).toBe('hola')
    expect(trimToMaxLength('abcde', 3)).toBe('abc')
  })
})

describe('sanitizeErrorLogInput', () => {
  const base: ProviderErrorLogInput = {
    reference: 'NOM-429',
    provider: 'nominatim',
    message: 'Demasiadas peticiones.',
    detail: 'HTTP 429',
  }

  it('conserva los campos que ya caben', () => {
    expect(sanitizeErrorLogInput(base)).toEqual(base)
  })

  it('recorta cada campo a su limite real', () => {
    const entry = sanitizeErrorLogInput({
      reference: `  ${'R'.repeat(60)}  `,
      provider: 'P'.repeat(80),
      message: 'M'.repeat(900),
      detail: 'D'.repeat(2500),
    })

    expect(entry.reference).toHaveLength(ERROR_LOG_LIMITS.reference)
    expect(entry.reference).toBe('R'.repeat(20))
    expect(entry.provider).toHaveLength(ERROR_LOG_LIMITS.provider)
    expect(entry.message).toHaveLength(ERROR_LOG_LIMITS.message)
    expect(entry.detail).toHaveLength(ERROR_LOG_LIMITS.detail)
  })

  it('guarda detail ausente o vacio como null', () => {
    expect(sanitizeErrorLogInput({ ...base, detail: undefined }).detail).toBeNull()
    expect(sanitizeErrorLogInput({ ...base, detail: null }).detail).toBeNull()
    expect(sanitizeErrorLogInput({ ...base, detail: '   ' }).detail).toBeNull()
  })

  it('solo expone las columnas del registro, sin datos extra', () => {
    const entry = sanitizeErrorLogInput({
      ...base,
      detail: '  Detalle con acentos: sesión  ',
    })

    expect(Object.keys(entry).sort()).toEqual(['detail', 'message', 'provider', 'reference'])
    expect(entry.detail).toBe('Detalle con acentos: sesión')
  })
})
