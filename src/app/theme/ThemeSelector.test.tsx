import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SYSTEM_THEME_QUERY, THEME_STORAGE_KEY } from './theme'
import { ThemeSelector } from './ThemeSelector'

type ChangeListener = (event: MediaQueryListEvent) => void

interface MatchMediaDouble {
  matchMedia: ReturnType<typeof vi.fn>
  setMatches: (matches: boolean) => void
}

function installMatchMedia(initialMatches: boolean): MatchMediaDouble {
  let matches = initialMatches
  const listeners = new Set<ChangeListener>()
  const list = {
    get matches() {
      return matches
    },
    media: SYSTEM_THEME_QUERY,
    onchange: null,
    addEventListener: vi.fn((type: string, listener: ChangeListener) => {
      if (type === 'change') listeners.add(listener)
    }),
    removeEventListener: vi.fn((type: string, listener: ChangeListener) => {
      if (type === 'change') listeners.delete(listener)
    }),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }
  const matchMedia = vi.fn(() => list as unknown as MediaQueryList)
  vi.stubGlobal('matchMedia', matchMedia)

  return {
    matchMedia,
    setMatches(next: boolean) {
      act(() => {
        matches = next
        for (const listener of listeners) {
          listener({ matches: next } as MediaQueryListEvent)
        }
      })
    },
  }
}

function resetThemeDom(): void {
  localStorage.clear()
  document.documentElement.classList.remove('dark')
  document.documentElement.style.colorScheme = ''
  document.head.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.remove())
}

beforeEach(() => {
  resetThemeDom()
  installMatchMedia(false)
  const meta = document.createElement('meta')
  meta.name = 'theme-color'
  document.head.append(meta)
})

afterEach(() => {
  vi.unstubAllGlobals()
  resetThemeDom()
})

describe('ThemeSelector', () => {
  it('arranca en Sistema con las tres opciones y acepta className', () => {
    render(<ThemeSelector className="w-full" />)

    const group = screen.getByRole('group', { name: 'Tema' })
    expect(group).toHaveClass('inline-grid', 'grid-cols-3', 'w-full')

    const claro = screen.getByRole('button', { name: 'Claro' })
    const oscuro = screen.getByRole('button', { name: 'Oscuro' })
    const sistema = screen.getByRole('button', { name: 'Sistema' })

    for (const button of [claro, oscuro, sistema]) {
      expect(button).toHaveAttribute('type', 'button')
    }

    expect(claro).toHaveAttribute('aria-pressed', 'false')
    expect(oscuro).toHaveAttribute('aria-pressed', 'false')
    expect(sistema).toHaveAttribute('aria-pressed', 'true')
    expect(sistema).toHaveClass('bg-accent-soft', 'text-accent')
    expect(oscuro).toHaveClass('text-ink-muted')

    expect(document.documentElement).not.toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('light')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()
  })

  it('al pulsar Oscuro aplica el tema, marca aria-pressed y guarda la preferencia', async () => {
    const user = userEvent.setup()
    render(<ThemeSelector />)

    await user.click(screen.getByRole('button', { name: 'Oscuro' }))

    expect(document.documentElement).toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(screen.getByRole('button', { name: 'Oscuro' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Claro' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Sistema' })).toHaveAttribute('aria-pressed', 'false')
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute('content', '#0b1220')
  })

  it('conserva la preferencia al desmontar y volver a montar', async () => {
    const user = userEvent.setup()
    const first = render(<ThemeSelector />)

    await user.click(screen.getByRole('button', { name: 'Oscuro' }))
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')

    first.unmount()
    document.documentElement.classList.remove('dark')
    document.documentElement.style.colorScheme = ''

    render(<ThemeSelector />)

    expect(screen.getByRole('button', { name: 'Oscuro' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Sistema' })).toHaveAttribute('aria-pressed', 'false')
    expect(document.documentElement).toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
  })

  it('al pulsar Claro quita la clase dark aunque el sistema prefiera oscuro', async () => {
    installMatchMedia(true)
    localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    const user = userEvent.setup()

    render(<ThemeSelector />)
    expect(document.documentElement).toHaveClass('dark')

    await user.click(screen.getByRole('button', { name: 'Claro' }))

    expect(document.documentElement).not.toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('light')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
    expect(screen.getByRole('button', { name: 'Claro' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Oscuro' })).toHaveAttribute('aria-pressed', 'false')
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute('content', '#f1f5f9')
  })

  it('con Sistema sigue en vivo los cambios de prefers-color-scheme', () => {
    const media = installMatchMedia(false)

    render(<ThemeSelector />)
    expect(document.documentElement).not.toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('light')

    media.setMatches(true)
    expect(document.documentElement).toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect(screen.getByRole('button', { name: 'Sistema' })).toHaveAttribute('aria-pressed', 'true')
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute('content', '#0b1220')

    media.setMatches(false)
    expect(document.documentElement).not.toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('light')
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute('content', '#f1f5f9')
  })

  it('al volver a Sistema deja de aplicar la preferencia explicita', async () => {
    const media = installMatchMedia(false)
    const user = userEvent.setup()
    render(<ThemeSelector />)

    await user.click(screen.getByRole('button', { name: 'Oscuro' }))
    expect(document.documentElement).toHaveClass('dark')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')

    await user.click(screen.getByRole('button', { name: 'Sistema' }))
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('system')
    expect(screen.getByRole('button', { name: 'Sistema' })).toHaveAttribute('aria-pressed', 'true')
    expect(document.documentElement).not.toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('light')

    media.setMatches(true)
    expect(document.documentElement).toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('system')
  })

  it('cae en Sistema si el valor guardado no es valido', () => {
    installMatchMedia(true)
    localStorage.setItem(THEME_STORAGE_KEY, 'neon')

    render(<ThemeSelector />)

    expect(screen.getByRole('button', { name: 'Sistema' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Claro' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Oscuro' })).toHaveAttribute('aria-pressed', 'false')
    expect(document.documentElement).toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('dark')
  })
})
