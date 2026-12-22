import { createContext } from 'react'

import type { AuthError, AuthUser } from '@/domain/services/auth'

export type AuthStatus = 'loading' | 'unauthenticated' | 'authenticated'

export interface AuthApi {
  readonly status: AuthStatus
  readonly user: AuthUser | null
  /** True solo cuando la sesión acaba de abrirse con correo y contraseña. */
  readonly justSignedIn: boolean
  readonly signIn: (
    email: string,
    password: string,
  ) => Promise<{ readonly ok: true } | { readonly ok: false; readonly error: AuthError }>
  readonly signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthApi | null>(null)
