import type { SupabaseClient } from '@supabase/supabase-js'

import {
  authError,
  type AuthError,
  type AuthPort,
  type AuthRole,
  type AuthSignInResult,
  type AuthUser,
} from '@/domain/services/auth'

import { createGeocoderClient, GEOCODER_SCHEMA, type SupabaseClientFactory } from './client'

/**
 * Adaptador de Supabase Auth al puerto `AuthPort`.
 *
 * El proyecto Supabase es compartido: tras autenticar se comprueba que exista
 * una membresia activa en `geocoder.members`. Sin ella se cierra la sesion y
 * se devuelve AUTH-ACCESO. Los errores se traducen a los cuatro codigos
 * estables del dominio.
 */

interface FailureLike {
  readonly name?: string | undefined
  readonly code?: string | undefined
  readonly status?: number | undefined
  readonly message?: string | undefined
}

function asFailure(error: unknown): FailureLike {
  if (typeof error !== 'object' || error === null) return {}
  const record = error as Record<string, unknown>
  return {
    name: typeof record.name === 'string' ? record.name : undefined,
    code: typeof record.code === 'string' ? record.code : undefined,
    status: typeof record.status === 'number' ? record.status : undefined,
    message: typeof record.message === 'string' ? record.message : undefined,
  }
}

export function isNetworkFailure(error: unknown): boolean {
  const failure = asFailure(error)
  if (failure.name === 'AuthRetryableFetchError') return true
  if (failure.status === 0) return true
  if (failure.status !== undefined && failure.status >= 500) return true
  if (failure.code === 'request_timeout' || failure.code === 'over_request_rate_limit') {
    return true
  }

  const message = (failure.message ?? '').toLowerCase()
  return (
    message.includes('fetch failed') ||
    message.includes('failed to fetch') ||
    message.includes('networkerror') ||
    message.includes('network error') ||
    message.includes('load failed') ||
    message.includes('econnrefused') ||
    message.includes('enotfound') ||
    message.includes('timed out') ||
    message.includes('timeout')
  )
}

export function isSchemaExposureFailure(error: unknown): boolean {
  const failure = asFailure(error)
  const message = (failure.message ?? '').toLowerCase()
  return (
    failure.code === 'PGRST106' ||
    message.includes('pgrst106') ||
    (message.includes('schema') &&
      (message.includes('not exposed') ||
        message.includes('not in the exposed') ||
        message.includes('invalid schema')))
  )
}

/** Traduce el error de `signInWithPassword` a un codigo estable. */
export function mapSignInFailure(error: unknown): AuthError {
  const failure = asFailure(error)
  const message = (failure.message ?? '').toLowerCase()

  if (isNetworkFailure(error)) return authError('AUTH-RED')
  if (
    failure.code === 'invalid_credentials' ||
    failure.status === 400 ||
    message.includes('invalid login credentials') ||
    message.includes('invalid credentials')
  ) {
    return authError('AUTH-CRED')
  }
  return authError('AUTH-CONFIG')
}

function mapMembershipFailure(error: unknown): AuthError {
  if (isNetworkFailure(error)) return authError('AUTH-RED')
  return authError('AUTH-CONFIG')
}

async function safeSignOut(client: SupabaseClient): Promise<void> {
  try {
    const { error } = await client.auth.signOut()
    if (!error) return
  } catch {
    // Si el cierre global falla (p. ej. sin conexion), se intenta el local.
  }
  try {
    await client.auth.signOut({ scope: 'local' })
  } catch {
    // Si el cierre local tambien falla, la sesion no se da por valida igualmente.
  }
}

type MembershipResult =
  { readonly ok: true; readonly role: AuthRole } | { readonly ok: false; readonly error: AuthError }

async function resolveMembership(
  client: SupabaseClient,
  userId: string,
): Promise<MembershipResult> {
  try {
    const { data, error } = await client
      .schema(GEOCODER_SCHEMA)
      .from('members')
      .select('role, is_active')
      .eq('user_id', userId)
      .maybeSingle()

    if (error) return { ok: false, error: mapMembershipFailure(error) }

    const row = data as { role?: unknown; is_active?: unknown } | null
    const role = row?.role
    if (row?.is_active !== true || (role !== 'admin' && role !== 'user')) {
      return { ok: false, error: authError('AUTH-ACCESO') }
    }
    return { ok: true, role }
  } catch (error) {
    if (isNetworkFailure(error)) return { ok: false, error: authError('AUTH-RED') }
    return { ok: false, error: authError('AUTH-CONFIG') }
  }
}

export interface SupabaseAuthOptions {
  readonly url?: string | undefined
  readonly key?: string | undefined
  readonly factory?: SupabaseClientFactory | undefined
}

export function createAuthAdapter(client: SupabaseClient | null): AuthPort {
  return {
    async restoreSession(): Promise<AuthUser | null> {
      if (!client) return null

      try {
        const { data, error } = await client.auth.getSession()
        const session = data.session
        if (error || !session) return null

        const membership = await resolveMembership(client, session.user.id)
        if (!membership.ok) {
          await safeSignOut(client)
          return null
        }

        return {
          id: session.user.id,
          email: session.user.email ?? '',
          role: membership.role,
        }
      } catch {
        await safeSignOut(client)
        return null
      }
    },

    async signIn(email: string, password: string): Promise<AuthSignInResult> {
      if (!client) return { ok: false, error: authError('AUTH-CONFIG') }

      const normalizedEmail = email.trim()
      let result
      try {
        result = await client.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        })
      } catch (error) {
        return { ok: false, error: mapSignInFailure(error) }
      }

      if (result.error) {
        return { ok: false, error: mapSignInFailure(result.error) }
      }

      const user = result.data?.user ?? result.data?.session?.user ?? null
      if (!user) {
        await safeSignOut(client)
        return { ok: false, error: authError('AUTH-CONFIG') }
      }

      const membership = await resolveMembership(client, user.id)
      if (!membership.ok) {
        await safeSignOut(client)
        return { ok: false, error: membership.error }
      }

      return {
        ok: true,
        user: {
          id: user.id,
          email: user.email ?? normalizedEmail,
          role: membership.role,
        },
      }
    },

    async signOut(): Promise<void> {
      if (!client) return
      await safeSignOut(client)
    },
  }
}

export function createSupabaseAuth(options: SupabaseAuthOptions): AuthPort {
  const url = options.url?.trim() ?? ''
  const key = options.key?.trim() ?? ''
  const client = url === '' || key === '' ? null : createGeocoderClient(url, key, options.factory)

  return createAuthAdapter(client)
}
