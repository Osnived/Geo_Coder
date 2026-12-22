import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'

import {
  createAuthAdapter,
  createSupabaseAuth,
  isNetworkFailure,
  mapSignInFailure,
} from './authAdapter'

interface FakeConfig {
  readonly signIn?: (credentials: { email: string; password: string }) => Promise<unknown>
  readonly session?: () => Promise<unknown>
  readonly member?: () => Promise<unknown>
  readonly signOut?: () => Promise<unknown>
}

function makeClient(config: FakeConfig = {}) {
  const signInWithPassword = vi.fn((credentials: { email: string; password: string }) =>
    config.signIn
      ? config.signIn(credentials)
      : Promise.resolve({ data: { user: null, session: null }, error: null }),
  )
  const getSession = vi.fn(() =>
    config.session ? config.session() : Promise.resolve({ data: { session: null }, error: null }),
  )
  const signOutMock = vi.fn(() =>
    config.signOut ? config.signOut() : Promise.resolve({ error: null }),
  )
  const maybeSingle = vi.fn(() =>
    config.member ? config.member() : Promise.resolve({ data: null, error: null }),
  )
  const eq = vi.fn(() => ({ maybeSingle }))
  const select = vi.fn(() => ({ eq }))
  const from = vi.fn((_table: string) => ({ select }))
  const schema = vi.fn((_schema: string) => ({ from }))

  const client = {
    auth: { signInWithPassword, getSession, signOut: signOutMock },
    schema,
  } as unknown as SupabaseClient

  return {
    client,
    signInWithPassword,
    getSession,
    signOutMock,
    maybeSingle,
    eq,
    select,
    from,
    schema,
  }
}

const SESSION_USER = { id: 'u-1', email: 'ana@empresa.es' }

const SIGN_IN_OK = () =>
  Promise.resolve({
    data: { user: SESSION_USER, session: { user: SESSION_USER } },
    error: null,
  })

const ACTIVE_MEMBER = (role: 'admin' | 'user' = 'admin') =>
  Promise.resolve({ data: { role, is_active: true }, error: null })

const SESSION_OK = () => Promise.resolve({ data: { session: { user: SESSION_USER } }, error: null })

describe('creación del cliente Supabase', () => {
  it('sin variables de entorno no crea cliente y devuelve AUTH-CONFIG', async () => {
    const factory = vi.fn()
    const auth = createSupabaseAuth({ url: '  ', key: 'pk', factory })

    expect(factory).not.toHaveBeenCalled()
    expect(await auth.signIn('ana@empresa.es', 'secreta')).toMatchObject({
      ok: false,
      error: { code: 'AUTH-CONFIG' },
    })
    expect(await auth.restoreSession()).toBeNull()
    await expect(auth.signOut()).resolves.toBeUndefined()
  })

  it('configura schema geocoder y persistencia de sesión', () => {
    const { client } = makeClient()
    const factory = vi.fn(() => client)

    createSupabaseAuth({ url: 'https://proyecto.supabase.co', key: 'pk_test', factory })

    expect(factory).toHaveBeenCalledWith('https://proyecto.supabase.co', 'pk_test', {
      db: { schema: 'geocoder' },
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  })
})

describe('mapeo de fallos de inicio de sesión', () => {
  it('reconoce fallos de red', () => {
    expect(isNetworkFailure({ name: 'AuthRetryableFetchError', status: 0 })).toBe(true)
    expect(isNetworkFailure({ status: 0, message: 'Fetch failed' })).toBe(true)
    expect(isNetworkFailure({ message: 'Failed to fetch' })).toBe(true)
    expect(isNetworkFailure({ message: 'timeout' })).toBe(true)
    expect(isNetworkFailure({ code: 'invalid_credentials', status: 400 })).toBe(false)
  })

  it('traduce credenciales inválidas, red y configuración', () => {
    expect(
      mapSignInFailure({
        name: 'AuthApiError',
        code: 'invalid_credentials',
        status: 400,
        message: 'Invalid login credentials',
      }).code,
    ).toBe('AUTH-CRED')
    expect(mapSignInFailure({ status: 400, message: 'Bad request' }).code).toBe('AUTH-CRED')
    expect(
      mapSignInFailure({
        name: 'AuthRetryableFetchError',
        status: 0,
        message: 'Failed to fetch',
      }).code,
    ).toBe('AUTH-RED')
    expect(mapSignInFailure({ message: 'fetch failed' }).code).toBe('AUTH-RED')
    expect(mapSignInFailure({ code: 'PGRST106', message: 'schema no expuesto' }).code).toBe(
      'AUTH-CONFIG',
    )
    expect(mapSignInFailure({ status: 403, message: 'No autorizado' }).code).toBe('AUTH-CONFIG')
  })
})

describe('AuthAdapter.signIn', () => {
  it('entra si la membresía está activa y devuelve su rol', async () => {
    const fake = makeClient({ signIn: SIGN_IN_OK, member: () => ACTIVE_MEMBER('admin') })
    const auth = createAuthAdapter(fake.client)

    const result = await auth.signIn('  ana@empresa.es  ', 'secreta')

    expect(result).toEqual({
      ok: true,
      user: { id: 'u-1', email: 'ana@empresa.es', role: 'admin' },
    })
    expect(fake.signInWithPassword).toHaveBeenCalledWith({
      email: 'ana@empresa.es',
      password: 'secreta',
    })
    expect(fake.schema).toHaveBeenCalledWith('geocoder')
    expect(fake.from).toHaveBeenCalledWith('members')
    expect(fake.select).toHaveBeenCalledWith('role, is_active')
    expect(fake.eq).toHaveBeenCalledWith('user_id', 'u-1')
    expect(fake.signOutMock).not.toHaveBeenCalled()
  })

  it('devuelve AUTH-CRED sin consultar la membresía', async () => {
    const fake = makeClient({
      signIn: () =>
        Promise.resolve({
          data: { user: null, session: null },
          error: { code: 'invalid_credentials', status: 400, message: 'Invalid login credentials' },
        }),
    })
    const auth = createAuthAdapter(fake.client)

    const result = await auth.signIn('ana@empresa.es', 'mala')

    expect(result).toMatchObject({ ok: false, error: { code: 'AUTH-CRED' } })
    expect(fake.schema).not.toHaveBeenCalled()
    expect(fake.signOutMock).not.toHaveBeenCalled()
  })

  it('devuelve AUTH-RED ante un fallo de red sin consultar la membresía', async () => {
    const fake = makeClient({
      signIn: () => Promise.reject(new Error('Failed to fetch')),
    })
    const auth = createAuthAdapter(fake.client)

    const result = await auth.signIn('ana@empresa.es', 'secreta')

    expect(result).toMatchObject({ ok: false, error: { code: 'AUTH-RED' } })
    expect(fake.schema).not.toHaveBeenCalled()
  })

  it('devuelve AUTH-ACCESO y cierra la sesión si no hay fila de membresía', async () => {
    const fake = makeClient({
      signIn: SIGN_IN_OK,
      member: () => Promise.resolve({ data: null, error: null }),
    })
    const auth = createAuthAdapter(fake.client)

    const result = await auth.signIn('ana@empresa.es', 'secreta')

    expect(result).toMatchObject({ ok: false, error: { code: 'AUTH-ACCESO' } })
    expect(fake.signOutMock).toHaveBeenCalledTimes(1)
  })

  it('devuelve AUTH-ACCESO y cierra la sesión si la membresía está inactiva', async () => {
    const fake = makeClient({
      signIn: SIGN_IN_OK,
      member: () => Promise.resolve({ data: { role: 'admin', is_active: false }, error: null }),
    })
    const auth = createAuthAdapter(fake.client)

    const result = await auth.signIn('ana@empresa.es', 'secreta')

    expect(result).toMatchObject({ ok: false, error: { code: 'AUTH-ACCESO' } })
    expect(fake.signOutMock).toHaveBeenCalledTimes(1)
  })

  it('devuelve AUTH-ACCESO si el rol guardado no es válido', async () => {
    const fake = makeClient({
      signIn: SIGN_IN_OK,
      member: () => Promise.resolve({ data: { role: 'owner', is_active: true }, error: null }),
    })
    const auth = createAuthAdapter(fake.client)

    const result = await auth.signIn('ana@empresa.es', 'secreta')

    expect(result).toMatchObject({ ok: false, error: { code: 'AUTH-ACCESO' } })
    expect(fake.signOutMock).toHaveBeenCalledTimes(1)
  })

  it('devuelve AUTH-CONFIG si el schema geocoder no está expuesto (PGRST106) y cierra sesión', async () => {
    const fake = makeClient({
      signIn: SIGN_IN_OK,
      member: () =>
        Promise.resolve({
          data: null,
          error: {
            code: 'PGRST106',
            message: "The schema 'geocoder' is not exposed via the API",
          },
        }),
    })
    const auth = createAuthAdapter(fake.client)

    const result = await auth.signIn('ana@empresa.es', 'secreta')

    expect(result).toMatchObject({ ok: false, error: { code: 'AUTH-CONFIG' } })
    expect(fake.signOutMock).toHaveBeenCalledTimes(1)
  })

  it('devuelve AUTH-RED si falla la red al comprobar la membresía y cierra sesión', async () => {
    const fake = makeClient({
      signIn: SIGN_IN_OK,
      member: () => Promise.reject(new Error('fetch failed')),
    })
    const auth = createAuthAdapter(fake.client)

    const result = await auth.signIn('ana@empresa.es', 'secreta')

    expect(result).toMatchObject({ ok: false, error: { code: 'AUTH-RED' } })
    expect(fake.signOutMock).toHaveBeenCalledTimes(1)
  })

  it('ignora fallos al cerrar sesión tras denegar el acceso', async () => {
    const fake = makeClient({
      signIn: SIGN_IN_OK,
      member: () => Promise.resolve({ data: null, error: null }),
      signOut: () => Promise.reject(new Error('sin red')),
    })
    const auth = createAuthAdapter(fake.client)

    await expect(auth.signIn('ana@empresa.es', 'secreta')).resolves.toMatchObject({
      ok: false,
      error: { code: 'AUTH-ACCESO' },
    })
  })
})

describe('AuthAdapter.restoreSession', () => {
  it('recupera la sesión si la membresía sigue activa', async () => {
    const fake = makeClient({
      session: SESSION_OK,
      member: () => ACTIVE_MEMBER('user'),
    })
    const auth = createAuthAdapter(fake.client)

    expect(await auth.restoreSession()).toEqual({
      id: 'u-1',
      email: 'ana@empresa.es',
      role: 'user',
    })
    expect(fake.signOutMock).not.toHaveBeenCalled()
  })

  it('no hace nada si no hay sesión persistida', async () => {
    const fake = makeClient()
    const auth = createAuthAdapter(fake.client)

    expect(await auth.restoreSession()).toBeNull()
    expect(fake.schema).not.toHaveBeenCalled()
    expect(fake.signOutMock).not.toHaveBeenCalled()
  })

  it('cierra la sesión y devuelve null si la membresía no está activa', async () => {
    const fake = makeClient({
      session: SESSION_OK,
      member: () => Promise.resolve({ data: { role: 'user', is_active: false }, error: null }),
    })
    const auth = createAuthAdapter(fake.client)

    expect(await auth.restoreSession()).toBeNull()
    expect(fake.signOutMock).toHaveBeenCalledTimes(1)
  })

  it('cierra la sesión y devuelve null ante un error de configuración de la membresía', async () => {
    const fake = makeClient({
      session: SESSION_OK,
      member: () => Promise.resolve({ data: null, error: { code: 'PGRST106' } }),
    })
    const auth = createAuthAdapter(fake.client)

    expect(await auth.restoreSession()).toBeNull()
    expect(fake.signOutMock).toHaveBeenCalledTimes(1)
  })

  it('cierra la sesión y devuelve null si la restauración lanza un error', async () => {
    const fake = makeClient({
      session: () => Promise.reject(new Error('sin conexión')),
    })
    const auth = createAuthAdapter(fake.client)

    expect(await auth.restoreSession()).toBeNull()
    expect(fake.signOutMock).toHaveBeenCalledTimes(1)
  })
})

describe('AuthAdapter.signOut', () => {
  it('delega en Supabase e ignora fallos', async () => {
    const fake = makeClient()
    const auth = createAuthAdapter(fake.client)

    await auth.signOut()
    expect(fake.signOutMock).toHaveBeenCalledTimes(1)
    expect(fake.signOutMock).toHaveBeenCalledWith()

    const failing = makeClient({ signOut: () => Promise.reject(new Error('sin red')) })
    await expect(createAuthAdapter(failing.client).signOut()).resolves.toBeUndefined()
    expect(failing.signOutMock).toHaveBeenLastCalledWith({ scope: 'local' })
  })

  it('si el cierre global devuelve error, cierra la sesión local', async () => {
    const fake = makeClient({
      signOut: () => Promise.resolve({ error: { message: 'sin red', status: 0 } }),
    })
    const auth = createAuthAdapter(fake.client)

    await auth.signOut()

    expect(fake.signOutMock).toHaveBeenNthCalledWith(1)
    expect(fake.signOutMock).toHaveBeenNthCalledWith(2, { scope: 'local' })
  })
})
