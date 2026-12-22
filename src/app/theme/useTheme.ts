import { useCallback, useEffect, useMemo, useState } from 'react'

import {
  applyTheme,
  readStoredTheme,
  resolveTheme,
  subscribeSystemTheme,
  systemPrefersDark,
  writeStoredTheme,
  type ResolvedTheme,
  type ThemePreference,
} from './theme'

export interface UseThemeResult {
  preference: ThemePreference
  resolved: ResolvedTheme
  setPreference: (preference: ThemePreference) => void
}

/**
 * Gestiona la preferencia de tema sin depender de un provider: cualquiera
 * puede montar el selector o leer el tema desde cualquier parte del arbol.
 */
export function useTheme(): UseThemeResult {
  const [preference, setPreferenceState] = useState<ThemePreference>(() => readStoredTheme())
  const [prefersDark, setPrefersDark] = useState<boolean>(() => systemPrefersDark())

  useEffect(() => {
    return subscribeSystemTheme((nextPrefersDark) => {
      setPrefersDark(nextPrefersDark)
    })
  }, [])

  const resolved = resolveTheme(preference, prefersDark)

  useEffect(() => {
    applyTheme(resolved)
  }, [resolved])

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next)
    writeStoredTheme(next)
  }, [])

  return useMemo(
    () => ({ preference, resolved, setPreference }),
    [preference, resolved, setPreference],
  )
}
