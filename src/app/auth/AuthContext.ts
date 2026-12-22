// Fachada estable que consume `App.tsx`. La implementacion vive separada en
// `AuthProvider.tsx` y `useAuth.ts` para no mezclar componente y hook.
export { AuthProvider } from './AuthProvider'
export type { AuthApi, AuthStatus } from './context'
export { useAuth } from './useAuth'
