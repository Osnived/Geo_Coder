import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { LoadingFallback } from './LoadingFallback'

const TIMEOUT_MESSAGE =
  'Esto está tardando más de lo previsto. Comprueba tu conexión e inténtalo de nuevo.'

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

describe('LoadingFallback', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('muestra la pantalla de carga y no el esqueleto antes de 800 ms', () => {
    render(<LoadingFallback showSkeleton />)

    expect(screen.getByRole('status')).toHaveTextContent('Cargando…')
    expect(screen.queryByText('Cargando la aplicación…')).not.toBeInTheDocument()

    advance(799)
    expect(screen.queryByText('Cargando la aplicación…')).not.toBeInTheDocument()
    expect(screen.getByText('Cargando…')).toBeInTheDocument()

    advance(1)
    expect(screen.getByText('Cargando la aplicación…')).toBeInTheDocument()
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(screen.queryByText('Cargando…')).not.toBeInTheDocument()
  })

  it('la variante view muestra su esqueleto a los 800 ms', () => {
    render(<LoadingFallback showSkeleton variant="view" />)

    advance(800)
    expect(screen.getByText('Cargando la vista…')).toBeInTheDocument()
    expect(screen.queryByText('Cargando la aplicación…')).not.toBeInTheDocument()
  })

  it('con showSkeleton=false (por defecto) nunca enseña el esqueleto privado', () => {
    render(<LoadingFallback />)

    advance(800)
    expect(screen.queryByText('Cargando la aplicación…')).not.toBeInTheDocument()
    expect(screen.queryByText('Cargando la vista…')).not.toBeInTheDocument()
    expect(screen.getByText('Cargando…')).toBeInTheDocument()

    advance(14_200)
    expect(screen.queryByText('Cargando la aplicación…')).not.toBeInTheDocument()
    expect(screen.getByText(TIMEOUT_MESSAGE)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
  })

  it('a los 15 s muestra el aviso y al pulsar Reintentar reinicia el ciclo', () => {
    const onRetry = vi.fn()
    render(<LoadingFallback showSkeleton variant="app" onRetry={onRetry} />)

    advance(800)
    expect(screen.getByText('Cargando la aplicación…')).toBeInTheDocument()

    advance(14_199)
    expect(screen.queryByText(TIMEOUT_MESSAGE)).not.toBeInTheDocument()

    advance(1)
    expect(screen.getByText(TIMEOUT_MESSAGE)).toBeInTheDocument()
    expect(screen.queryByText('Cargando la aplicación…')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status')).toHaveTextContent('Cargando…')
    expect(screen.queryByText(TIMEOUT_MESSAGE)).not.toBeInTheDocument()

    advance(799)
    expect(screen.queryByText('Cargando la aplicación…')).not.toBeInTheDocument()
    advance(1)
    expect(screen.getByText('Cargando la aplicación…')).toBeInTheDocument()

    // El aviso de 15 s también vuelve a contar desde cero.
    advance(14_199)
    expect(screen.queryByText(TIMEOUT_MESSAGE)).not.toBeInTheDocument()
    advance(1)
    expect(screen.getByText(TIMEOUT_MESSAGE)).toBeInTheDocument()
  })

  it('sin sesión, Reintentar también reinicia el ciclo sin pasar por el esqueleto', () => {
    const onRetry = vi.fn()
    render(<LoadingFallback showSkeleton={false} onRetry={onRetry} />)

    advance(15_000)
    expect(screen.getByText(TIMEOUT_MESSAGE)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status')).toHaveTextContent('Cargando…')

    advance(800)
    expect(screen.queryByText('Cargando la aplicación…')).not.toBeInTheDocument()
    expect(screen.getByText('Cargando…')).toBeInTheDocument()
  })

  it('limpia los temporizadores al desmontar sin efectos posteriores', () => {
    const clearSpy = vi.spyOn(globalThis, 'clearTimeout')
    const onRetry = vi.fn()
    const { unmount } = render(<LoadingFallback showSkeleton onRetry={onRetry} />)

    advance(400)
    const callsBefore = clearSpy.mock.calls.length
    unmount()
    expect(clearSpy.mock.calls.length).toBeGreaterThan(callsBefore)

    expect(() => {
      advance(20_000)
    }).not.toThrow()
    expect(onRetry).not.toHaveBeenCalled()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
