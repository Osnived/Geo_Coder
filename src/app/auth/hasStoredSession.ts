/**
 * True si el navegador guarda una sesion de Supabase. Solo sirve para elegir que
 * pintar mientras se valida: el acceso lo sigue decidiendo el adaptador.
 */
export function hasStoredSession(): boolean {
  try {
    return Object.keys(localStorage).some((key) => /^sb-.*-auth-token$/.test(key))
  } catch {
    return false
  }
}
