import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { WELCOME_AUTO_CLOSE_MS, WelcomeToast } from './WelcomeToast'

const USER = { email: 'ana@empresa.es' }

describe('WelcomeToast', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('muestra la bienvenida y el correo con role=status sin robar el foco', () => {
    const outside = document.createElement('button')
    outside.textContent = 'Fuera'
    document.body.appendChild(outside)
    outside.focus()

    render(<WelcomeToast user={USER} onClose={vi.fn()} />)

    const status = screen.getByRole('status')
    expect(status).toHaveAttribute('aria-live', 'polite')
    expect(status).toHaveTextContent('¡Bienvenido a Geocoder!')
    expect(status).toHaveTextContent('ana@empresa.es')
    expect(status).toHaveClass('max-w-sm')
    expect(status).not.toHaveClass('fixed')
    expect(document.activeElement).toBe(outside)

    outside.remove()
  })

  it('se cierra solo a los 5 s', () => {
    const onClose = vi.fn()
    render(<WelcomeToast user={USER} onClose={onClose} />)

    expect(WELCOME_AUTO_CLOSE_MS).toBe(5000)
    act(() => {
      vi.advanceTimersByTime(4999)
    })
    expect(onClose).not.toHaveBeenCalled()

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('pausa la cuenta con el ratón encima y la reanuda al salir', () => {
    const onClose = vi.fn()
    render(<WelcomeToast user={USER} onClose={onClose} />)
    const status = screen.getByRole('status')

    act(() => {
      vi.advanceTimersByTime(2000)
    })
    fireEvent.mouseEnter(status)
    act(() => {
      vi.advanceTimersByTime(10_000)
    })
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.mouseLeave(status)
    act(() => {
      vi.advanceTimersByTime(2999)
    })
    expect(onClose).not.toHaveBeenCalled()
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('pausa la cuenta con el foco dentro y la reanuda al salir', () => {
    const onClose = vi.fn()
    render(<WelcomeToast user={USER} onClose={onClose} />)

    act(() => {
      vi.advanceTimersByTime(3000)
    })
    const closeButton = screen.getByRole('button', { name: 'Cerrar' })
    act(() => {
      closeButton.focus()
    })
    expect(document.activeElement).toBe(closeButton)

    act(() => {
      vi.advanceTimersByTime(10_000)
    })
    expect(onClose).not.toHaveBeenCalled()

    act(() => {
      closeButton.blur()
    })
    act(() => {
      vi.advanceTimersByTime(1999)
    })
    expect(onClose).not.toHaveBeenCalled()
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('se cierra al pulsar Cerrar', () => {
    const onClose = vi.fn()
    render(<WelcomeToast user={USER} onClose={onClose} />)

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
