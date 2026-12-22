import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  applyInitialTheme,
  applyTheme,
  parseThemePreference,
  readStoredTheme,
  resolveTheme,
  subscribeSystemTheme,
  SYSTEM_THEME_QUERY,
  systemPrefersDark,
  THEME_OPTIONS,
  THEME_STORAGE_KEY,
  writeStoredTheme,
} from './theme'

type ChangeListener = (event: MediaQueryListEvent) => void

function resetDocument(): void {
  document.documentElement.classList.remove('dark')
  document.documentElement.style.colorScheme = ''
  document.head.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.remove())
}

function installMetaThemeColor(): HTMLMetaElement {
  const meta = document.createElement('meta')
  meta.name = 'theme-color'
  meta.content = '#000000'
  document.head.append(meta)
  return meta
}

function stubMatchMediaMatches(matches: boolean): void {
  const list = {
    matches,
    media: SYSTEM_THEME_QUERY,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => list as unknown as MediaQueryList),
  )
}

beforeEach(() => {
  localStorage.clear()
  resetDocument()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
  resetDocument()
})

describe('theme', () => {
  it('expone las tres opciones con su icono y etiqueta', () => {
    expect(THEME_OPTIONS).toEqual([
      { id: 'light', label: 'Claro', icon: 'sun' },
      { id: 'dark', label: 'Oscuro', icon: 'moon' },
      { id: 'system', label: 'Sistema', icon: 'monitor' },
    ])
  })

  it('interpreta solo valores validos y cae en Sistema con cualquier otro', () => {
    expect(parseThemePreference('light')).toBe('light')
    expect(parseThemePreference('dark')).toBe('dark')
    expect(parseThemePreference('system')).toBe('system')

    expect(parseThemePreference(null)).toBe('system')
    expect(parseThemePreference(undefined)).toBe('system')
    expect(parseThemePreference('')).toBe('system')
    expect(parseThemePreference('neon')).toBe('system')
    expect(parseThemePreference('DARK')).toBe('system')
  })

  it('resuelve la preferencia explicita y la del sistema', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
  })

  it('consulta prefers-color-scheme sin fallar si no existe matchMedia', () => {
    stubMatchMediaMatches(true)
    expect(systemPrefersDark()).toBe(true)

    stubMatchMediaMatches(false)
    expect(systemPrefersDark()).toBe(false)

    vi.stubGlobal('matchMedia', undefined)
    expect(systemPrefersDark()).toBe(false)
  })

  it('lee la preferencia guardada usando un storage inyectado', () => {
    const getItem = vi.fn(() => 'dark')
    expect(readStoredTheme({ getItem })).toBe('dark')
    expect(getItem).toHaveBeenCalledWith(THEME_STORAGE_KEY)

    expect(readStoredTheme({ getItem: () => 'neon' })).toBe('system')
    expect(readStoredTheme({ getItem: () => null })).toBe('system')

    const throwing = {
      getItem: () => {
        throw new Error('almacenamiento bloqueado')
      },
    }
    expect(readStoredTheme(throwing)).toBe('system')
  })

  it('lee y escribe en localStorage por defecto', () => {
    writeStoredTheme('light')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
    expect(readStoredTheme()).toBe('light')

    localStorage.setItem(THEME_STORAGE_KEY, 'invalido')
    expect(readStoredTheme()).toBe('system')
  })

  it('escribe con un storage inyectado y no rompe si lanza', () => {
    const setItem = vi.fn()
    writeStoredTheme('dark', { setItem })
    expect(setItem).toHaveBeenCalledWith(THEME_STORAGE_KEY, 'dark')

    const throwing = {
      setItem: () => {
        throw new Error('cuota llena')
      },
    }
    expect(() => writeStoredTheme('system', throwing)).not.toThrow()
  })

  it('aplica clase dark, colorScheme y meta theme-color', () => {
    const meta = installMetaThemeColor()

    applyTheme('dark')
    expect(document.documentElement).toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect(meta).toHaveAttribute('content', '#0b1220')

    applyTheme('light')
    expect(document.documentElement).not.toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('light')
    expect(meta).toHaveAttribute('content', '#f1f5f9')
  })

  it('acepta una raiz alternativa y no falla sin meta ni document', () => {
    const root = document.createElement('div')
    applyTheme('dark', root)
    expect(root).toHaveClass('dark')
    expect(root.style.colorScheme).toBe('dark')
    expect(document.documentElement).not.toHaveClass('dark')

    document.head.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.remove())
    expect(() => applyTheme('light')).not.toThrow()

    vi.stubGlobal('document', undefined)
    expect(() => applyTheme('dark')).not.toThrow()
  })

  it('aplica el tema inicial segun el almacenamiento y el sistema', () => {
    stubMatchMediaMatches(false)
    localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    applyInitialTheme()
    expect(document.documentElement).toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('dark')

    stubMatchMediaMatches(true)
    localStorage.setItem(THEME_STORAGE_KEY, 'light')
    applyInitialTheme()
    expect(document.documentElement).not.toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('light')

    localStorage.setItem(THEME_STORAGE_KEY, 'system')
    applyInitialTheme()
    expect(document.documentElement).toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('dark')

    localStorage.setItem(THEME_STORAGE_KEY, 'invalido')
    stubMatchMediaMatches(false)
    applyInitialTheme()
    expect(document.documentElement).not.toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('light')
  })

  it('se suscribe con addEventListener y limpia al desuscribirse', () => {
    const listeners: ChangeListener[] = []
    const addEventListener = vi.fn((type: string, listener: ChangeListener) => {
      if (type === 'change') listeners.push(listener)
    })
    const removeEventListener = vi.fn((type: string, listener: ChangeListener) => {
      if (type !== 'change') return
      const index = listeners.indexOf(listener)
      if (index >= 0) listeners.splice(index, 1)
    })
    const list = {
      matches: false,
      media: SYSTEM_THEME_QUERY,
      addEventListener,
      removeEventListener,
    } as unknown as MediaQueryList
    const matchMedia = vi.fn(() => list)
    vi.stubGlobal('matchMedia', matchMedia)

    const onChange = vi.fn()
    const unsubscribe = subscribeSystemTheme(onChange)

    expect(matchMedia).toHaveBeenCalledWith(SYSTEM_THEME_QUERY)
    expect(addEventListener).toHaveBeenCalledWith('change', expect.any(Function))

    listeners[0]?.({ matches: true } as MediaQueryListEvent)
    expect(onChange).toHaveBeenCalledWith(true)

    unsubscribe()
    expect(removeEventListener).toHaveBeenCalledWith('change', expect.any(Function))
    expect(listeners).toHaveLength(0)

    listeners[0]?.({ matches: false } as MediaQueryListEvent)
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('usa el fallback addListener cuando no hay addEventListener', () => {
    const listeners: ChangeListener[] = []
    const addListener = vi.fn((listener: ChangeListener) => {
      listeners.push(listener)
    })
    const removeListener = vi.fn((listener: ChangeListener) => {
      const index = listeners.indexOf(listener)
      if (index >= 0) listeners.splice(index, 1)
    })
    const list = {
      matches: false,
      media: SYSTEM_THEME_QUERY,
      addListener,
      removeListener,
    } as unknown as MediaQueryList
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => list),
    )

    const onChange = vi.fn()
    const unsubscribe = subscribeSystemTheme(onChange)

    expect(addListener).toHaveBeenCalledWith(expect.any(Function))
    listeners[0]?.({ matches: true } as MediaQueryListEvent)
    expect(onChange).toHaveBeenCalledWith(true)

    unsubscribe()
    expect(removeListener).toHaveBeenCalledWith(expect.any(Function))
    expect(listeners).toHaveLength(0)
  })

  it('devuelve un unsubscribe seguro si no hay matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined)
    const onChange = vi.fn()
    const unsubscribe = subscribeSystemTheme(onChange)

    expect(onChange).not.toHaveBeenCalled()
    expect(() => unsubscribe()).not.toThrow()
  })
})
