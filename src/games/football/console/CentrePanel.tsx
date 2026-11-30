import { useEffect, useRef, useState } from 'react'
import motion from '../../../motion/consoleMotion.module.css'
import type { DebouncedCommit } from '../../../match/useDebouncedCommit'
import { monotonicNow, useNow } from '../../../match/useNow'
import { clockControl, displayedSeconds, formatClock } from '../clock'
import { findPeriod, MAX_STOPPAGE_MINUTES } from '../config'
import type { FootballAction, FootballState } from '../state'
import styles from './CentrePanel.module.css'
import { ClockSheet } from './ClockSheet'
import { clockPresets } from './clockEntry'

interface Props {
  state: FootballState
  dispatch: (action: FootballAction) => void
  /**
   * Stoppage minutes as the scorer nudges them. The console owns the commit
   * so it can settle it before an undo or redo.
   */
  stoppage: DebouncedCommit<number>
  /** Settles pending adjustments (stoppage, subs left) a period change resets. */
  beforePeriodChange: () => void
  /** Transient confirmation text, owned by the console. */
  toast: string | null
  /** Changes with every message, so the same text can replay its entrance. */
  toastKey: number
  onToast: (message: string) => void
}

export function CentrePanel({
  state,
  dispatch,
  stoppage,
  beforePeriodChange,
  toast,
  toastKey,
  onToast,
}: Props) {
  const running = state.clock.runningSince !== null
  const now = useNow(running)
  const period = findPeriod(state.config, state.periodId)
  const control = clockControl(state, now)
  const seconds = displayedSeconds(state.clock, now)
  const canAdjustStoppage =
    state.config.stoppageTime.enabled && period?.kind === 'play'

  const status =
    period?.kind === 'shootout'
      ? 'No clock in penalties'
      : running
        ? 'Running'
        : 'Paused'

  const primaryLabel = {
    start: 'Start',
    resume: 'Resume',
    pause: 'Pause',
    'start-next': 'Start',
    disabled: 'Start',
  }[control.kind]

  const [sheetOpen, setSheetOpen] = useState(false)

  // When the sheet closes, focus goes back to the button that opened it.
  const setClockButton = useRef<HTMLButtonElement>(null)
  const sheetWasOpen = useRef(false)
  useEffect(() => {
    if (sheetWasOpen.current && !sheetOpen) setClockButton.current?.focus()
    sheetWasOpen.current = sheetOpen
  }, [sheetOpen])

  const applyClock = (time?: { minutes: number; seconds: number }) => {
    setSheetOpen(false)
    if (!time) return
    dispatch({ type: 'set-clock', ...time, at: monotonicNow() })
    onToast(`Clock set to ${formatClock(time.minutes * 60 + time.seconds)}`)
  }

  return (
    <section className={styles.centre} aria-label="Match clock">
      {/* Inert while the sheet covers it, so Tab stays in the sheet. */}
      <div className={styles.content} inert={sheetOpen}>
        <h2 className={styles.period}>{period?.name ?? ''}</h2>
        <time className={styles.clock} dateTime={`PT${seconds}S`}>
          {formatClock(seconds)}
        </time>
        <p className={styles.status}>
          <span
            className={running ? styles.dotRunning : styles.dot}
            aria-hidden="true"
          />
          {status}
        </p>

        <button
          type="button"
          className="primary"
          disabled={control.kind === 'disabled'}
          onClick={() =>
            dispatch(
              control.kind === 'pause'
                ? { type: 'stop-clock', at: monotonicNow() }
                : { type: 'start-clock', at: monotonicNow() },
            )
          }
        >
          {control.kind === 'start-next'
            ? `Start ${control.period.name}`
            : primaryLabel}
        </button>

        <fieldset className={styles.periods}>
          <legend className="eyebrow">Period</legend>
          <div className={styles.chips}>
            {state.config.periods.map((p) => (
              <label key={p.id} className={styles.chip}>
                <input
                  type="radio"
                  name="period"
                  className="assistive-only"
                  checked={p.id === state.periodId}
                  onChange={() => {
                    // A period change resets stoppage time, so settle it first.
                    beforePeriodChange()
                    dispatch({
                      type: 'set-period',
                      periodId: p.id,
                      at: monotonicNow(),
                    })
                  }}
                />
                <span>{p.abbreviation}</span>
                <span className="assistive-only"> ({p.name})</span>
              </label>
            ))}
          </div>
        </fieldset>

        {state.config.stoppageTime.enabled && (
          <fieldset
            className={styles.stoppage}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) stoppage.flush()
            }}
          >
            <legend className="eyebrow">Stoppage time</legend>
            <div className={styles.stoppageRow}>
              <button
                type="button"
                className={styles.step}
                aria-label="Decrease stoppage time"
                disabled={!canAdjustStoppage || !stoppage.value}
                onClick={() => stoppage.set(stoppage.value - 1)}
              >
                −
              </button>
              <output
                className={styles.stoppageValue}
                aria-live="off"
                data-pending={stoppage.pending || undefined}
              >
                {stoppage.value ? `+${stoppage.value}′` : 'off'}
                {stoppage.pending && (
                  <span className="assistive-only">
                    {' '}
                    (not yet shown on the board)
                  </span>
                )}
              </output>
              <button
                type="button"
                className={styles.step}
                aria-label="Increase stoppage time"
                disabled={
                  !canAdjustStoppage || stoppage.value >= MAX_STOPPAGE_MINUTES
                }
                onClick={() => stoppage.set(stoppage.value + 1)}
              >
                +
              </button>
            </div>
          </fieldset>
        )}

        <button
          ref={setClockButton}
          type="button"
          className={styles.secondary}
          disabled={period?.kind === 'shootout'}
          onClick={() => setSheetOpen(true)}
        >
          Set clock
        </button>
      </div>

      {sheetOpen && (
        <ClockSheet
          currentSeconds={seconds}
          presets={clockPresets(state.config)}
          onApply={applyClock}
          onCancel={() => setSheetOpen(false)}
        />
      )}

      <p className={styles.toast} role="status">
        {toast && (
          <span key={toastKey} className={motion.toastEnter}>
            {toast}
          </span>
        )}
      </p>
    </section>
  )
}
