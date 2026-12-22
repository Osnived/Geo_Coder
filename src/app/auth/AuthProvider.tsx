import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'

import { setErrorLogger } from '@/app/store/useAppStore'
import { authError, type AuthError, type AuthPort, type AuthUser } from '@/domain/services/auth'
import { createSupabaseRuntime, type SupabaseRuntime } from '@/infrastructure/supabase'

import { AuthContext, type AuthApi, type AuthStatus } from './context'

/**
 * Provee la sesion de la aplicacion.
 *
 * - Al montar recupera la sesion persistida y valida la membresia (lo hace el
 *   adaptador). Mientras tanto el estado es `loading` para evitar parpadeos.
 * - Con sesion autenticada activa el logger de errores de proveedores; al
 *   cerrarla lo desactiva.
 * - Sin `adapter` usa Supabase con las variables de entorno; los tests inyectan
 *   un doble del puerto.
 */
export function AuthProvider({
  children,
  adapter,
}: {
  children: ReactNode
  adapter?: AuthPort | undefined
}) {
  const runtime = useMemo<SupabaseRuntime | null>(
    () => (adapter ? null : createSupabaseRuntime(import.meta.env)),
    [adapter],
  )
  const port = adapter ?? (runtime as SupabaseRuntime).auth
  const [state, setState] = useState<{
    status: AuthStatus
    user: AuthUser | null
    justSignedIn: boolean
  }>({
    status: 'loading',
    user: null,
    justSignedIn: false,
  })

  useEffect(() => {
    let cancelled = false

    const apply = (user: AuthUser | null) => {
      if (cancelled) return
      if (runtime) setErrorLogger(user ? runtime.errorLogger : null)
      setState(
        user
          ? { status: 'authenticated', user, justSignedIn: false }
          : { status: 'unauthenticated', user: null, justSignedIn: false },
      )
    }

    void port.restoreSession().then(
      (user) => {
        apply(user)
      },
      () => {
        apply(null)
      },
    )

    return () => {
      cancelled = true
    }
  }, [port, runtime])

  useEffect(
    () => () => {
      if (runtime) setErrorLogger(null)
    },
    [runtime],
  )

  const signIn = useCallback(
    async (
      email: string,
      password: string,
    ): Promise<{ readonly ok: true } | { readonly ok: false; readonly error: AuthError }> => {
      try {
        const result = await port.signIn(email, password)
        if (!result.ok) return { ok: false, error: result.error }
        if (runtime) setErrorLogger(runtime.errorLogger)
        setState({ status: 'authenticated', user: result.user, justSignedIn: true })
        return { ok: true }
      } catch {
        return { ok: false, error: authError('AUTH-CONFIG') }
      }
    },
    [port, runtime],
  )

  const signOut = useCallback(async () => {
    if (runtime) setErrorLogger(null)
    setState({ status: 'unauthenticated', user: null, justSignedIn: false })
    try {
      await port.signOut()
    } catch {
      // La sesion local ya se ha cerrado; un fallo del servidor no la reabre.
    }
  }, [port, runtime])

  const value = useMemo<AuthApi>(
    () => ({
      status: state.status,
      user: state.user,
      justSignedIn: state.justSignedIn,
      signIn,
      signOut,
    }),
    [state.status, state.user, state.justSignedIn, signIn, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
