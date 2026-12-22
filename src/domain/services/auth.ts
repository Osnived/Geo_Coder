/**
 * Contrato de autenticacion de Geocoder.
 *
 * Vive en dominio para que la interfaz y el store dependan de un puerto propio
 * y no de Supabase. La implementacion concreta vive en `infrastructure`.
 */

export type AuthRole = 'admin' | 'user'

export type AuthErrorCode = 'AUTH-CRED' | 'AUTH-ACCESO' | 'AUTH-RED' | 'AUTH-CONFIG'

export interface AuthError {
  readonly code: AuthErrorCode
  readonly message: string
}

export interface AuthUser {
  readonly id: string
  readonly email: string
  readonly role: AuthRole
}

/** Resultado del intento de inicio de sesion. */
export type AuthSignInResult =
  { readonly ok: true; readonly user: AuthUser } | { readonly ok: false; readonly error: AuthError }

/**
 * Puerto de autenticacion.
 *
 * `restoreSession` devuelve solo usuarios con membresia activa; cualquier otro
 * caso queda sin sesion. `signIn` devuelve el error con codigo estable para que
 * la interfaz pueda explicarlo.
 */
export interface AuthPort {
  restoreSession(): Promise<AuthUser | null>
  signIn(email: string, password: string): Promise<AuthSignInResult>
  signOut(): Promise<void>
}

/** Mensajes claros para cada codigo; la interfaz muestra ademas el codigo. */
const AUTH_ERROR_MESSAGES: Readonly<Record<AuthErrorCode, string>> = {
  'AUTH-CRED': 'Correo o contraseña incorrectos.',
  'AUTH-ACCESO':
    'Tu cuenta no tiene acceso activo a Geocoder. Solicita a un administrador que active tu membresía.',
  'AUTH-RED':
    'No se pudo conectar con el servicio de acceso. Comprueba tu conexión e inténtalo de nuevo.',
  'AUTH-CONFIG': 'La configuración de acceso no está disponible. Avisa a un administrador.',
}

export function authError(code: AuthErrorCode, message?: string): AuthError {
  return { code, message: message ?? AUTH_ERROR_MESSAGES[code] }
}
