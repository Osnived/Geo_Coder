import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { authError, type AuthPort, type AuthUser } from '@/domain/services/auth'

import { AuthProvider } from './AuthProvider'
import { useAuth } from './useAuth'

const USER: AuthUser = { id: 'u-1', email: 'ana@empresa.es', role: 'admin' }

function createAdapter(overrides: Partial<AuthPort> = {}): AuthPort {
  return {
    restoreSession: vi.fn(() => Promise.resolve(null)),
    signIn: vi.fn(() => Promise.resolve({ ok: true as const, user: USER })),
    signOut: vi.fn(() => Promise.resolve()),
    ...overrides,
  }
}

function Probe() {
  const auth = useAuth()
  const [outcome, setOutcome] = useState('')

  return (
    <div>
      <span data-testid="status">{auth.status}</span>
      <span data-testid="user">{auth.user ? `${auth.user.email}:${auth.user.role}` : '—'}</span>
      <span data-testid="fresh">{String(auth.justSignedIn)}</span>
      <span data-testid="keys">{Object.keys(auth).sort().join(',')}</span>
      <span data-testid="outcome">{outcome}</span>
      <button
        type="button"
        onClick={() => {
          void auth.signIn('ana@empresa.es', 'secreta').then((result) => {
            setOutcome(result.ok ? 'ok' : result.error.code)
          })
        }}
      >
        entrar
      </button>
      <button
        type="button"
        onClick={() => {
          void auth.signOut()
        }}
      >
        salir
      </button>
    </div>
  )
}

describe('AuthProvider', () => {
  it('arranca en loading y recupera la sesión al montar', async () => {
    let resolveRestore: ((user: AuthUser | null) => void) | undefined
    const adapter = createAdapter({
      restoreSession: vi.fn(
        () =>
          new Promise<AuthUser | null>((resolve) => {
            resolveRestore = resolve
          }),
      ),
    })

    render(
      <AuthProvider adapter={adapter}>
        <Probe />
      </AuthProvider>,
    )

    expect(screen.getByTestId('status')).toHaveTextContent('loading')
    expect(screen.getByTestId('keys')).toHaveTextContent('justSignedIn,signIn,signOut,status,user')

    await act(async () => {
      resolveRestore?.(USER)
    })

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('authenticated')
    })
    expect(screen.getByTestId('user')).toHaveTextContent('ana@empresa.es:admin')
    expect(screen.getByTestId('fresh')).toHaveTextContent('false')
    expect(adapter.restoreSession).toHaveBeenCalledTimes(1)
  })

  it('queda sin sesión si no hay sesión persistida o la restauración falla', async () => {
    const adapter = createAdapter({
      restoreSession: vi.fn(() => Promise.resolve(null)),
    })
    const { unmount } = render(
      <AuthProvider adapter={adapter}>
        <Probe />
      </AuthProvider>,
    )

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated')
    })
    expect(screen.getByTestId('user')).toHaveTextContent('—')
    unmount()

    const failing = createAdapter({
      restoreSession: vi.fn(() => Promise.reject(new Error('sin red'))),
    })
    render(
      <AuthProvider adapter={failing}>
        <Probe />
      </AuthProvider>,
    )

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated')
    })
  })

  it('pasa a authenticated tras un login correcto', async () => {
    const user = userEvent.setup()
    const adapter = createAdapter()

    render(
      <AuthProvider adapter={adapter}>
        <Probe />
      </AuthProvider>,
    )
    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated')
    })

    await user.click(screen.getByRole('button', { name: 'entrar' }))

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('authenticated')
    })
    expect(screen.getByTestId('user')).toHaveTextContent('ana@empresa.es:admin')
    expect(screen.getByTestId('outcome')).toHaveTextContent('ok')
    expect(screen.getByTestId('fresh')).toHaveTextContent('true')
    expect(adapter.signIn).toHaveBeenCalledWith('ana@empresa.es', 'secreta')
  })

  it('mantiene sin sesión y devuelve el error si el login falla', async () => {
    const user = userEvent.setup()
    const adapter = createAdapter({
      signIn: vi.fn(() => Promise.resolve({ ok: false as const, error: authError('AUTH-CRED') })),
    })

    render(
      <AuthProvider adapter={adapter}>
        <Probe />
      </AuthProvider>,
    )
    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated')
    })

    await user.click(screen.getByRole('button', { name: 'entrar' }))

    await waitFor(() => {
      expect(screen.getByTestId('outcome')).toHaveTextContent('AUTH-CRED')
    })
    expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated')
    expect(screen.getByTestId('user')).toHaveTextContent('—')
  })

  it('cierra sesión y llama al adaptador', async () => {
    const user = userEvent.setup()
    const adapter = createAdapter({
      restoreSession: vi.fn(() => Promise.resolve(USER)),
    })

    render(
      <AuthProvider adapter={adapter}>
        <Probe />
      </AuthProvider>,
    )
    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('authenticated')
    })

    await user.click(screen.getByRole('button', { name: 'salir' }))

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated')
    })
    expect(adapter.signOut).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('user')).toHaveTextContent('—')
    expect(screen.getByTestId('fresh')).toHaveTextContent('false')
  })
})
