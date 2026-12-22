import { describe, expect, it } from 'vitest'

import {
  affectedServiceForError,
  findRateLimitError,
  formatQuickSearchError,
  uniqueQuickSearchErrors,
} from './quickSearchErrors'

describe('presentación de errores de la búsqueda rápida', () => {
  it('identifica el servicio afectado por el prefijo del código', () => {
    expect(affectedServiceForError({ provider: 'x', message: 'a', reference: 'NOM-429' })).toBe(
      'nominatim',
    )
    expect(affectedServiceForError({ provider: 'x', message: 'a', reference: 'NOMR-429' })).toBe(
      'nominatim',
    )
    expect(affectedServiceForError({ provider: 'x', message: 'a', reference: 'PHO-429' })).toBe(
      'photon',
    )
    expect(affectedServiceForError({ provider: 'x', message: 'a', reference: 'PHOL-429' })).toBe(
      'photon',
    )
    expect(affectedServiceForError({ provider: 'x', message: 'a', reference: 'OVP-504' })).toBe(
      'overpass',
    )
  })

  it('si no hay código usa el proveedor o el mensaje', () => {
    expect(affectedServiceForError({ provider: 'nominatim-reverse', message: 'x' })).toBe(
      'nominatim',
    )
    expect(affectedServiceForError({ provider: 'photon-places', message: 'x' })).toBe('photon')
    expect(affectedServiceForError({ provider: 'otro', message: 'Overpass está en espera.' })).toBe(
      'overpass',
    )
    expect(
      affectedServiceForError({ provider: 'validación', message: 'Falta la marca.' }),
    ).toBeNull()
  })

  it('formatea con código y detecta errores de límite', () => {
    const rate = {
      provider: 'nominatim',
      message: 'El proveedor rechazo la peticion por exceso de solicitudes.',
      reference: 'NOM-429',
    }
    const network = { provider: 'overpass', message: 'Sin conexión.', reference: 'OVP-RED' }

    expect(formatQuickSearchError(rate)).toContain('código NOM-429')
    expect(findRateLimitError([network, rate])).toBe(rate)
    expect(findRateLimitError([network])).toBeNull()
  })

  it('quita errores repetidos conservando el primero', () => {
    const first = { provider: 'overpass', message: 'Respuesta 504.', reference: 'OVP-504' }
    const duplicate = { ...first }
    const second = { provider: 'nominatim', message: 'Sin red.', reference: 'NOM-RED' }

    expect(uniqueQuickSearchErrors([first, duplicate, second])).toEqual([first, second])
  })
})
