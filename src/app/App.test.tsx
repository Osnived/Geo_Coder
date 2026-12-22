import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { AuthPort, AuthUser } from '@/domain/services/auth'
import { createInMemoryRepository } from '@/infrastructure/storage'

import { App } from './App'
import { setRepository, useAppStore } from './store'

const USER: AuthUser = { id: 'u-1', email: 'ana@empresa.es', role: 'admin' }
const INITIAL = useAppStore.getState()

function createAdapter(overrides: Partial<AuthPort> = {}): AuthPort {
  return {
    restoreSession: vi.fn(() => Promise.resolve(null)),
    signIn: vi.fn(() => Promise.resolve({ ok: true as const, user: USER })),
    signOut: vi.fn(() => Promise.resolve()),
    ...overrides,
  }
}

async function flushMicrotasks(times = 20): Promise<void> {
  await act(async () => {
    for (let index = 0; index < times; index += 1) {
      await Promise.resolve()
    }
  })
}

async function goToLoginAndSubmit(): Promise<void> {
  const signInButtons = screen.getAllByRole('button', { name: 'Iniciar sesión' })
  fireEvent.click(signInButtons[0] as HTMLElement)
  expect(screen.getByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument()

  fireEvent.change(screen.getByLabelText('Correo electrónico'), {
    target: { value: 'ana@empresa.es' },
  })
  fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'secreta' } })
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
  await flushMicrotasks()
}

function stubMatchMedia(matches: boolean): void {
  const list = {
    matches,
    media: '(prefers-reduced-motion: reduce)',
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

describe('App: animación tras iniciar sesión y bienvenida', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    setRepository(createInMemoryRepository())
    useAppStore.setState({
      ...INITIAL,
      records: [],
      batches: [],
      isHydrated: false,
      activeManualBatchId: null,
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    setRepository(null)
    localStorage.clear()
  })

  it('muestra el globo a pantalla completa, carga los datos por debajo y luego la app con la bienvenida', async () => {
    const adapter = createAdapter()
    const { container } = render(<App authAdapter={adapter} />)
    await flushMicrotasks()

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Ubica tus locales en el mapa, sin complicaciones',
      }),
    ).toBeInTheDocument()

    await goToLoginAndSubmit()

    expect(adapter.signIn).toHaveBeenCalledWith('ana@empresa.es', 'secreta')
    expect(container.querySelector('[data-login-intro]')).not.toBeNull()
    expect(screen.getByText('Preparando la aplicación…')).toBeInTheDocument()

    // Los datos se cargan por debajo mientras la animación sigue visible.
    expect(useAppStore.getState().isHydrated).toBe(true)
    expect(screen.getByRole('heading', { name: 'Métricas' })).toBeInTheDocument()
    expect(screen.queryByText('¡Bienvenido a Geocoder!')).not.toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(1499)
    })
    expect(container.querySelector('[data-login-intro]')).not.toBeNull()
    expect(screen.queryByText('¡Bienvenido a Geocoder!')).not.toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(container.querySelector('[data-login-intro]')).toBeNull()

    const welcome = screen.getByText('¡Bienvenido a Geocoder!').closest('[data-welcome-toast]')
    expect(welcome).not.toBeNull()
    expect(welcome).toHaveAttribute('role', 'status')
    expect(welcome).toHaveTextContent('ana@empresa.es')
    expect(container.querySelector('[data-login-intro]')).toBeNull()

    act(() => {
      vi.advanceTimersByTime(4999)
    })
    expect(screen.getByText('¡Bienvenido a Geocoder!')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.queryByText('¡Bienvenido a Geocoder!')).not.toBeInTheDocument()
  })

  it('al saltar la animación entra directo y muestra la bienvenida; Cerrar la quita sin repetirla', async () => {
    render(<App authAdapter={createAdapter()} />)
    await flushMicrotasks()
    await goToLoginAndSubmit()

    expect(document.querySelector('[data-login-intro]')).not.toBeNull()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(document.querySelector('[data-login-intro]')).toBeNull()
    expect(screen.getByText('¡Bienvenido a Geocoder!')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByText('¡Bienvenido a Geocoder!')).not.toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(10_000)
    })
    expect(screen.queryByText('¡Bienvenido a Geocoder!')).not.toBeInTheDocument()
  })

  it('al recargar con sesión guardada enseña el esqueleto y no muestra animación ni bienvenida', async () => {
    localStorage.setItem('sb-demo-auth-token', 'sesion')
    const adapter = createAdapter({
      restoreSession: vi.fn(() => Promise.resolve(USER)),
    })
    const { container } = render(<App authAdapter={adapter} />)

    expect(screen.getByText('Cargando la aplicación…')).toBeInTheDocument()
    expect(container.querySelector('[data-login-intro]')).toBeNull()

    await flushMicrotasks()

    expect(container.querySelector('[data-login-intro]')).toBeNull()
    expect(screen.queryByText('¡Bienvenido a Geocoder!')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Métricas' })).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(10_000)
    })
    expect(container.querySelector('[data-login-intro]')).toBeNull()
    expect(screen.queryByText('¡Bienvenido a Geocoder!')).not.toBeInTheDocument()
  })

  it('con prefers-reduced-motion no retiene: entra directo tras iniciar sesión', async () => {
    stubMatchMedia(true)
    render(<App authAdapter={createAdapter()} />)
    await flushMicrotasks()

    await goToLoginAndSubmit()

    expect(document.querySelector('[data-login-intro]')).toBeNull()
    expect(screen.getByText('¡Bienvenido a Geocoder!')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Métricas' })).toBeInTheDocument()
  })
})
