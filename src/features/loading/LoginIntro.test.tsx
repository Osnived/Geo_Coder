import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { LOGIN_INTRO_DURATION_MS, LoginIntro } from './LoginIntro'

describe('LoginIntro', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('muestra el globo orbital a pantalla completa y termina tras el ciclo completo', () => {
    const onFinish = vi.fn()
    const { container } = render(<LoginIntro onFinish={onFinish} />)

    expect(LOGIN_INTRO_DURATION_MS).toBe(1500)
    const intro = container.querySelector('[data-login-intro]')
    expect(intro).toHaveClass('fixed', 'inset-0', 'z-50')
    expect(container.querySelector('[data-globe-scene]')).not.toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent('Preparando la aplicación…')

    act(() => {
      vi.advanceTimersByTime(1499)
    })
    expect(onFinish).not.toHaveBeenCalled()

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(onFinish).toHaveBeenCalledTimes(1)
  })

  it('se salta con un clic en cualquier punto', () => {
    const onFinish = vi.fn()
    const { container } = render(<LoginIntro onFinish={onFinish} />)

    fireEvent.click(container.querySelector('[data-login-intro]') as HTMLElement)
    expect(onFinish).toHaveBeenCalledTimes(1)

    act(() => {
      vi.advanceTimersByTime(LOGIN_INTRO_DURATION_MS)
    })
    expect(onFinish).toHaveBeenCalledTimes(1)
  })

  it.each(['Escape', 'Enter'] as const)('se salta con %s', (key) => {
    const onFinish = vi.fn()
    render(<LoginIntro onFinish={onFinish} />)

    fireEvent.keyDown(window, { key })
    expect(onFinish).toHaveBeenCalledTimes(1)

    act(() => {
      vi.advanceTimersByTime(LOGIN_INTRO_DURATION_MS)
    })
    expect(onFinish).toHaveBeenCalledTimes(1)
  })

  it('ignora otras teclas y las repeticiones', () => {
    const onFinish = vi.fn()
    render(<LoginIntro onFinish={onFinish} />)

    fireEvent.keyDown(window, { key: 'a' })
    fireEvent.keyDown(window, { key: 'Enter', repeat: true })
    expect(onFinish).not.toHaveBeenCalled()
  })
})
