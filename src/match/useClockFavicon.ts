import { useEffect, useSyncExternalStore } from 'react'
import type { ClockTiming } from '../engines/types'
import { monotonicNow } from './useNow'

/**
 * A window's view of the match: the console's `MatchStore` or a board's
 * `BoardLink` (which is null until the first snapshot).
 */
interface StateSource<State> {
  subscribe: (listener: () => void) => () => void
  getState: () => State | null
}

const RUNNING_ICON = `${import.meta.env.BASE_URL}favicon.svg`
const STOPPED_ICON = `${import.meta.env.BASE_URL}favicon-stopped.svg`
const DEFAULT_TITLE = 'Libero'

/**
 * Points the tab's icon at the running or stopped tile. Both files share the
 * tile, L and ball geometry, so only the ball's colour changes and the icon
 * never jumps (design: `SemioticsStates`, "Clock status, no motion").
 */
function setFavicon(running: boolean) {
  let link = document.querySelector<HTMLLinkElement>('link[rel~="icon"]')
  if (!link) {
    link = document.createElement('link')
    link.rel = 'icon'
    link.type = 'image/svg+xml'
    document.head.append(link)
  }
  link.href = running ? RUNNING_ICON : STOPPED_ICON
}

/**
 * Shows the match clock in this window's tab: a blue ball and the running
 * time, or a grey ball and "Paused", matching the design's browser-tab states.
 *
 * "Running" is derived from the state's clock (`runningSince` through
 * `ClockTiming.isRunning`), never from a tick action. The title's interval only
 * repaints the tab once a second; it never feeds the clock. A sport without a
 * clock keeps the default running icon, as does the app outside a match (where
 * this hook is not mounted). Leaving the match restores both defaults.
 */
export function useClockFavicon<State>(
  source: StateSource<State>,
  timing?: ClockTiming<State>,
): void {
  const running = useSyncExternalStore(source.subscribe, () => {
    const state = source.getState()
    return state === null || timing === undefined
      ? true
      : timing.isRunning(state)
  })

  useEffect(() => {
    setFavicon(running)
  }, [running])

  useEffect(() => {
    const label = timing?.label
    if (!label) return
    const update = () => {
      const state = source.getState()
      if (state === null) return
      document.title = running
        ? `Libero · ${label(state, monotonicNow())}`
        : 'Libero · Paused'
    }
    update()
    if (!running) return
    const id = setInterval(update, 1000)
    return () => clearInterval(id)
  }, [running, source, timing])

  useEffect(
    () => () => {
      document.title = DEFAULT_TITLE
      setFavicon(true)
    },
    [],
  )
}
