import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { LoadingSkeleton } from './LoadingSkeleton'

describe('LoadingSkeleton', () => {
  it('variante app: role=status, texto accesible y barra lateral solo desde md', () => {
    const { container } = render(<LoadingSkeleton />)

    const status = screen.getByRole('status')
    expect(status).toHaveAttribute('aria-live', 'polite')
    expect(status).toHaveTextContent('Cargando la aplicación…')

    const srOnly = status.querySelector('.sr-only')
    expect(srOnly).toHaveTextContent('Cargando la aplicación…')

    // Es el mismo dibujo que index.html pinta antes de que cargue el código.
    const visual = container.querySelector('.geo-skel--live')
    expect(visual).toHaveAttribute('aria-hidden', 'true')
    expect(visual?.querySelector('.geo-skel .geo-skel__side')).not.toBeNull()
    expect(visual?.querySelectorAll('.geo-skel__kpis .geo-skel__card')).toHaveLength(5)
  })

  it('variante view: sin barra lateral y con su propio texto accesible', () => {
    const { container } = render(<LoadingSkeleton variant="view" />)

    const status = screen.getByRole('status')
    expect(status).toHaveAttribute('aria-live', 'polite')
    expect(status).toHaveTextContent('Cargando la vista…')
    expect(status.querySelector('.sr-only')).toHaveTextContent('Cargando la vista…')
    expect(container.querySelector('aside')).toBeNull()
    expect(container.querySelector('.animate-pulse')).toHaveAttribute('aria-hidden', 'true')
  })

  it('en estado de timeout muestra el aviso y el botón Reintentar', () => {
    const onRetry = vi.fn()
    const { container } = render(<LoadingSkeleton variant="view" timedOut onRetry={onRetry} />)

    expect(screen.getByText(/Esto está tardando más de lo previsto/)).toBeInTheDocument()
    expect(screen.getByText(/Comprueba tu conexión e inténtalo de nuevo/)).toBeInTheDocument()
    expect(container.querySelector('.sr-only')).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent(/Esto está tardando más de lo previsto/)

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('sin onRetry el aviso de timeout no muestra un botón inútil', () => {
    render(<LoadingSkeleton variant="app" timedOut />)

    expect(screen.getByText(/Esto está tardando más de lo previsto/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument()
  })
})
