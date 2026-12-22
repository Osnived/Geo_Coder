import type { IconName } from '@/components/ui/icons'

export type ThemePreference = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'geocoder.theme'
export const SYSTEM_THEME_QUERY = '(prefers-color-scheme: dark)'

export interface ThemeOption {
  readonly id: ThemePreference
  readonly label: string
  readonly icon: IconName
}

export const THEME_OPTIONS: readonly ThemeOption[] = [
  { id: 'light', label: 'Claro', icon: 'sun' },
  { id: 'dark', label: 'Oscuro', icon: 'moon' },
  { id: 'system', label: 'Sistema', icon: 'monitor' },
]

const THEME_COLOR: Record<ResolvedTheme, string> = {
  light: '#f1f5f9',
  dark: '#0b1220',
}

type ThemeStorageReader = Pick<Storage, 'getItem'>
type ThemeStorageWriter = Pick<Storage, 'setItem'>

/** Cualquier valor desconocido (o ausente) se trata como «Sistema». */
export function parseThemePreference(value: string | null | undefined): ThemePreference {
  if (value === 'light' || value === 'dark' || value === 'system') return value
  return 'system'
}

export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (preference === 'system') return systemPrefersDark ? 'dark' : 'light'
  return preference
}

/** Seguro en jsdom, SSR o navegadores sin `matchMedia`. */
export function systemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  try {
    return window.matchMedia(SYSTEM_THEME_QUERY).matches
  } catch {
    return false
  }
}

export function readStoredTheme(storage?: ThemeStorageReader | null): ThemePreference {
  try {
    const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null)
    if (!target) return 'system'
    return parseThemePreference(target.getItem(THEME_STORAGE_KEY))
  } catch {
    return 'system'
  }
}

export function writeStoredTheme(
  preference: ThemePreference,
  storage?: ThemeStorageWriter | null,
): void {
  try {
    const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null)
    if (!target) return
    target.setItem(THEME_STORAGE_KEY, preference)
  } catch {
    // Si el almacenamiento no esta disponible, la preferencia sigue en memoria.
  }
}

/**
 * Aplica el tema resuelto al documento: clase `dark`, `color-scheme` y el
 * color de la barra del navegador. Acepta otro elemento raiz para tests.
 */
export function applyTheme(resolved: ResolvedTheme, root?: HTMLElement | null): void {
  const target = root ?? (typeof document !== 'undefined' ? document.documentElement : null)
  if (!target) return

  target.classList.toggle('dark', resolved === 'dark')
  target.style.colorScheme = resolved

  if (typeof document !== 'undefined') {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', THEME_COLOR[resolved])
  }
}

/** Lee la preferencia guardada y la aplica antes de montar React. */
export function applyInitialTheme(): void {
  applyTheme(resolveTheme(readStoredTheme(), systemPrefersDark()))
}

/**
 * Suscribe un callback a los cambios de `prefers-color-scheme`. Soporta la
 * API moderna de `MediaQueryList` y el antiguo `addListener`.
 */
export function subscribeSystemTheme(onChange: (prefersDark: boolean) => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {}
  }

  let query: MediaQueryList
  try {
    query = window.matchMedia(SYSTEM_THEME_QUERY)
  } catch {
    return () => {}
  }

  const handleChange = (event: MediaQueryListEvent) => {
    onChange(event.matches)
  }

  if (typeof query.addEventListener === 'function') {
    query.addEventListener('change', handleChange)
    return () => {
      query.removeEventListener('change', handleChange)
    }
  }

  if (typeof query.addListener === 'function') {
    query.addListener(handleChange)
    return () => {
      query.removeListener(handleChange)
    }
  }

  return () => {}
}
