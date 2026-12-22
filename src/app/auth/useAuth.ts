import { useContext } from 'react'

import { AuthContext, type AuthApi } from './context'

export function useAuth(): AuthApi {
  const context = useContext(AuthContext)
  if (context === null) {
    throw new Error('useAuth debe usarse dentro de AuthProvider')
  }
  return context
}
