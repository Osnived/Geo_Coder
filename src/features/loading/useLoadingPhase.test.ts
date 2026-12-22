import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DEFAULT_SKELETON_DELAY_MS, DEFAULT_TIMEOUT_MS, useLoadingPhase } from './useLoadingPhase'

describe('useLoadingPhase', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('usa 800 ms para el esqueleto y 15 s para el timeout por defecto', () => {
    expect(DEFAULT_SKELETON_DELAY_MS).toBe(800)
    expect(DEFAULT_TIMEOUT_MS).toBe(15_000)

    const { result } = renderHook(() => useLoadingPhase())
    expect(result.current.phase).toBe('loading')

    act(() => {
      vi.advanceTimersByTime(799)
    })
    expect(result.current.phase).toBe('loading')

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(result.current.phase).toBe('skeleton')

    act(() => {
      vi.advanceTimersByTime(14_199)
    })
    expect(result.current.phase).toBe('skeleton')

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(result.current.phase).toBe('timeout')
  })

  it('con allowSkeleton=false salta de loading a timeout', () => {
    const { result } = renderHook(() => useLoadingPhase({ allowSkeleton: false }))

    act(() => {
      vi.advanceTimersByTime(800)
    })
    expect(result.current.phase).toBe('loading')

    act(() => {
      vi.advanceTimersByTime(14_200)
    })
    expect(result.current.phase).toBe('timeout')
  })

  it('retry llama a onRetry, vuelve a loading y reinicia los temporizadores', () => {
    const onRetry = vi.fn()
    const { result } = renderHook(() => useLoadingPhase({ onRetry }))

    act(() => {
      vi.advanceTimersByTime(15_000)
    })
    expect(result.current.phase).toBe('timeout')

    act(() => {
      result.current.retry()
    })
    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(result.current.phase).toBe('loading')

    act(() => {
      vi.advanceTimersByTime(800)
    })
    expect(result.current.phase).toBe('skeleton')
  })

  it('al cambiar las opciones limpia los temporizadores anteriores y reinicia', () => {
    const { result, rerender } = renderHook(
      ({ delay }) => useLoadingPhase({ skeletonDelayMs: delay }),
      { initialProps: { delay: 800 } },
    )

    act(() => {
      vi.advanceTimersByTime(500)
    })
    rerender({ delay: 1000 })
    expect(result.current.phase).toBe('loading')

    act(() => {
      vi.advanceTimersByTime(999)
    })
    expect(result.current.phase).toBe('loading')

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(result.current.phase).toBe('skeleton')
  })

  it('al desmontar limpia los temporizadores', () => {
    const { unmount } = renderHook(() => useLoadingPhase())
    const remaining = vi.getTimerCount()

    unmount()
    expect(vi.getTimerCount()).toBeLessThan(remaining)
    expect(() => {
      vi.advanceTimersByTime(20_000)
    }).not.toThrow()
  })
})
