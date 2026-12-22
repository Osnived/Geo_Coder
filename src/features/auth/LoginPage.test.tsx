import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { AuthProvider } from '@/app/auth/AuthProvider'
import { useAuth } from '@/app/auth/useAuth'
import {
  authError,
  type AuthPort,
  type AuthSignInResult,
  type AuthUser,
} from '@/domain/services/auth'

import { LoginPage } from './LoginPage'

function createAdapter(overrides: Partial<AuthPort> = {}): AuthPort {
  return {
    restoreSession: vi.fn(() => Promise.resolve(null)),
    signIn: vi.fn(() =>
      Promise.resolve({
        ok: true as const,
        user: { id: 'u-1', email: 'ana@empresa.es', role: 'admin' } satisfies AuthUser,
      }),
    ),
    signOut: vi.fn(() => Promise.resolve()),
    ...overrides,
  }
}

function SessionProbe() {
  const { status, user } = useAuth()
  return <span data-testid="session">{user ? `${status}:${user.email}` : status}</span>
}

function renderLogin(adapter: AuthPort, onBack = vi.fn()) {
  render(
    <AuthProvider adapter={adapter}>
      <LoginPage onBack={onBack} />
      <SessionProbe />
    </AuthProvider>,
  )
  return { onBack }
}

describe('LoginPage', () => {
  it('muestra el diseño y navega de vuelta al inicio', async () => {
    const user = userEvent.setup()
    const adapter = createAdapter()
    const { onBack } = renderLogin(adapter)

    expect(screen.getByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument()
    expect(screen.getByText('Ingresa con tu cuenta corporativa')).toBeInTheDocument()
    expect(screen.getByText('Geocoder')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Tema' })).toBeInTheDocument()
    expect(screen.getByLabelText('Correo electrónico')).toHaveAttribute('type', 'email')
    expect(screen.getByLabelText('Correo electrónico')).toHaveAttribute('autocomplete', 'email')
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'password')
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled()
    expect(
      screen.getByText('¿No tienes acceso? Solicita una cuenta a tu administrador.'),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Volver al inicio' }))
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('inicia sesión con correo y contraseña', async () => {
    const user = userEvent.setup()
    const adapter = createAdapter()
    renderLogin(adapter)

    await user.type(screen.getByLabelText('Correo electrónico'), 'ana@empresa.es')
    await user.type(screen.getByLabelText('Contraseña'), 'secreta')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    await waitFor(() => {
      expect(screen.getByTestId('session')).toHaveTextContent('authenticated:ana@empresa.es')
    })
    expect(adapter.signIn).toHaveBeenCalledWith('ana@empresa.es', 'secreta')
  })

  it.each([
    ['AUTH-CRED', 'Correo o contraseña incorrectos.'],
    [
      'AUTH-ACCESO',
      'Tu cuenta no tiene acceso activo a Geocoder. Solicita a un administrador que active tu membresía.',
    ],
    [
      'AUTH-RED',
      'No se pudo conectar con el servicio de acceso. Comprueba tu conexión e inténtalo de nuevo.',
    ],
    ['AUTH-CONFIG', 'La configuración de acceso no está disponible. Avisa a un administrador.'],
  ] as const)('muestra el error %s con su código', async (code, message) => {
    const user = userEvent.setup()
    const adapter = createAdapter({
      signIn: vi.fn(() => Promise.resolve({ ok: false as const, error: authError(code) })),
    })
    renderLogin(adapter)

    await user.type(screen.getByLabelText('Correo electrónico'), 'ana@empresa.es')
    await user.type(screen.getByLabelText('Contraseña'), 'mala')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(message)
    expect(alert).toHaveTextContent(code)
    expect(screen.getByTestId('session')).toHaveTextContent('unauthenticated')
  })

  it('muestra y oculta la contraseña con el botón', async () => {
    const user = userEvent.setup()
    renderLogin(createAdapter())

    const password = screen.getByLabelText('Contraseña')
    expect(password).toHaveAttribute('type', 'password')

    await user.click(screen.getByRole('button', { name: 'Mostrar contraseña' }))
    expect(password).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: 'Ocultar contraseña' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    await user.click(screen.getByRole('button', { name: 'Ocultar contraseña' }))
    expect(password).toHaveAttribute('type', 'password')
    expect(screen.getByRole('button', { name: 'Mostrar contraseña' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('deshabilita el botón y muestra Entrando... mientras envía', async () => {
    const user = userEvent.setup()
    let resolveSignIn: ((value: AuthSignInResult) => void) | undefined
    const adapter = createAdapter({
      signIn: vi.fn(
        () =>
          new Promise<AuthSignInResult>((resolve) => {
            resolveSignIn = resolve
          }),
      ),
    })
    renderLogin(adapter)

    await user.type(screen.getByLabelText('Correo electrónico'), 'ana@empresa.es')
    await user.type(screen.getByLabelText('Contraseña'), 'secreta')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    const submitting = screen.getByRole('button', { name: 'Entrando...' })
    expect(submitting).toBeDisabled()
    expect(adapter.signIn).toHaveBeenCalledTimes(1)

    resolveSignIn?.({
      ok: true,
      user: { id: 'u-1', email: 'ana@empresa.es', role: 'admin' },
    })
    await waitFor(() => {
      expect(screen.getByTestId('session')).toHaveTextContent('authenticated')
    })
  })
})
