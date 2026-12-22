import { describe, expect, it } from 'vitest'

import { authError, type AuthErrorCode } from './auth'

const CODES: readonly AuthErrorCode[] = ['AUTH-CRED', 'AUTH-ACCESO', 'AUTH-RED', 'AUTH-CONFIG']

describe('authError', () => {
  it('devuelve el codigo solicitado con un mensaje claro en castellano', () => {
    for (const code of CODES) {
      const error = authError(code)

      expect(error.code).toBe(code)
      expect(error.message.trim()).not.toBe('')
      expect(error.message).not.toBe(code)
    }
  })

  it('permite sobreescribir el mensaje si se necesita', () => {
    expect(authError('AUTH-CONFIG', 'Falta configurar el proyecto.')).toEqual({
      code: 'AUTH-CONFIG',
      message: 'Falta configurar el proyecto.',
    })
  })
})
