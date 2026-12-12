import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ClockTiming } from '../engines/types'
import { useClockFavicon } from './useClockFavicon'

interface State {
  running: boolean
}

function makeSource(initial: State | null) {
  let state = initial
  const listeners = new Set<() => void>()
  return {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    set(next: State | null) {
      state = next
      listeners.forEach((listener) => listener())
    },
  }
}

function makeTiming(
  label: (state: State, now: number) => string = () => '12:04',
): ClockTiming<State> {
  return {
    isRunning: (state) => state.running,
    label,
    fold: (state) => state,
    anchor: (state) => state,
    pause: (state) => state,
  }
}

const iconHref = () =>
  document.querySelector('link[rel~="icon"]')?.getAttribute('href')

beforeEach(() => {
  document.head.innerHTML =
    '<link rel="icon" type="image/svg+xml" href="/favicon.svg" />'
  document.title = 'Libero'
})

afterEach(() => vi.useRealTimers())

describe('useClockFavicon', () => {
  it('shows the grey icon while the clock is stopped', () => {
    const source = makeSource({ running: false })
    renderHook(() => useClockFavicon(source, makeTiming()))
    expect(iconHref()).toBe('/favicon-stopped.svg')
  })

  it('shows the blue icon while the clock runs', () => {
    const source = makeSource({ running: true })
    renderHook(() => useClockFavicon(source, makeTiming()))
    expect(iconHref()).toBe('/favicon.svg')
  })

  it('follows the clock as it starts and stops', () => {
    const source = makeSource({ running: false })
    renderHook(() => useClockFavicon(source, makeTiming()))

    act(() => source.set({ running: true }))
    expect(iconHref()).toBe('/favicon.svg')

    act(() => source.set({ running: false }))
    expect(iconHref()).toBe('/favicon-stopped.svg')
  })

  it('keeps the default icon for a sport with no clock', () => {
    const source = makeSource({ running: false })
    renderHook(() => useClockFavicon(source))
    expect(iconHref()).toBe('/favicon.svg')
  })

  it('keeps the default icon until a board has a snapshot', () => {
    const source = makeSource(null)
    renderHook(() => useClockFavicon(source, makeTiming()))
    expect(iconHref()).toBe('/favicon.svg')

    act(() => source.set({ running: false }))
    expect(iconHref()).toBe('/favicon-stopped.svg')
  })

  it('puts the running time in the title and Paused when stopped', () => {
    const source = makeSource({ running: true })
    const timing = makeTiming()
    const { rerender } = renderHook(() => useClockFavicon(source, timing))
    expect(document.title).toBe('Libero · 12:04')

    act(() => source.set({ running: false }))
    rerender()
    expect(document.title).toBe('Libero · Paused')
  })

  it('repaints a running title once a second without touching the clock', () => {
    vi.useFakeTimers()
    let text = '12:04'
    const source = makeSource({ running: true })
    const timing = makeTiming(() => text)
    renderHook(() => useClockFavicon(source, timing))
    expect(document.title).toBe('Libero · 12:04')

    text = '12:05'
    expect(document.title).toBe('Libero · 12:04')
    act(() => void vi.advanceTimersByTime(1000))
    expect(document.title).toBe('Libero · 12:05')
  })

  it('leaves the title alone for a sport with no clock', () => {
    const source = makeSource({ running: true })
    renderHook(() => useClockFavicon(source))
    expect(document.title).toBe('Libero')
  })

  it('restores the default icon and title when the window leaves the match', () => {
    const source = makeSource({ running: false })
    const { unmount } = renderHook(() => useClockFavicon(source, makeTiming()))
    expect(iconHref()).toBe('/favicon-stopped.svg')

    unmount()
    expect(iconHref()).toBe('/favicon.svg')
    expect(document.title).toBe('Libero')
  })
})
