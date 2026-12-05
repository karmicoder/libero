import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { Link } from 'react-router'
import { boardRegistry, resolveLayout } from '../../../boards/registry'
import { Icon } from '../../../icons/Icon'
import {
  link,
  linkOff,
  openInNew,
  redo as redoIcon,
  settings,
  undo as undoIcon,
} from '../../../icons/paths'
import { InHeader } from '../../../components/HeaderSlot'
import {
  loadLayoutChoice,
  saveLayoutChoice,
} from '../../../consoles/layoutPreference'
import type { ConsoleProps } from '../../../consoles/registry'
import { useDebouncedCommit } from '../../../match/useDebouncedCommit'
import { useMatchState } from '../../../match/useMatchState'
import { monotonicNow } from '../../../match/useNow'
import { useUndoHotkeys } from '../../../match/useUndoHotkeys'
import { isDecider, matchWinner, setReady, setsWon, setTarget } from '../rules'
import type {
  TeamSide,
  VolleyballAction,
  VolleyballMessage,
  VolleyballState,
} from '../state'
import { SetPrompt } from './SetPrompt'
import { SettingsScreen } from './SettingsScreen'
import { TeamColumn } from './TeamColumn'
import styles from './VolleyballConsole.module.css'

const TOAST_MS = 3000

const SIDE_LABEL: Record<TeamSide, string> = {
  visitor: 'Visitor',
  home: 'Home',
}

function statusItems(state: VolleyballState): string[] {
  const won = setsWon(state)
  const sets = `Sets ${won.visitor}–${won.home}`
  const winner = matchWinner(state)
  if (state.status === 'finished' && winner) {
    return [
      'Match over',
      `${state.teams[winner].name || SIDE_LABEL[winner]} wins`,
      sets,
    ]
  }
  return [
    `Set ${state.completed.length + 1}`,
    ...(isDecider(state) ? ['Decider'] : []),
    `First to ${setTarget(state)}`,
    sets,
  ]
}

export function VolleyballConsole({
  sportId,
  store,
  boardConnected,
  boardPath,
}: ConsoleProps<VolleyballState, VolleyballAction, VolleyballMessage>) {
  const state = useMatchState(store)
  const { dispatch } = store

  // The board layouts come from the registry; the console remembers which one
  // the scorer last opened, so the link stays on it.
  const layouts = useSyncExternalStore(boardRegistry.subscribe, () =>
    boardRegistry.layouts(sportId),
  )
  const [layoutChoice, setLayoutChoice] = useState(() =>
    loadLayoutChoice(sportId),
  )
  const chosenLayout = resolveLayout(layouts, layoutChoice)
  const boardHref =
    chosenLayout && layouts && chosenLayout.id !== layouts.defaultId
      ? `${boardPath}?layout=${chosenLayout.id}`
      : boardPath

  // −1 is a repeated-press nudge, so it is debounced; everything else is a
  // discrete event and dispatches at once, after flushing any pending −1.
  const setScore = (team: TeamSide) => (score: number) =>
    dispatch({ type: 'set-score', team, score, at: monotonicNow() })
  const scores = {
    visitor: useDebouncedCommit(state.current.visitor, setScore('visitor')),
    home: useDebouncedCommit(state.current.home, setScore('home')),
  }
  const flushScores = () => {
    scores.visitor.flush()
    scores.home.flush()
  }

  const [toast, setToast] = useState<{ text: string; key: number } | null>(null)
  const showToast = (text: string) =>
    setToast((t) => ({ text, key: (t?.key ?? 0) + 1 }))
  useEffect(() => {
    if (toast === null) return
    const timer = setTimeout(() => setToast(null), TOAST_MS)
    return () => clearTimeout(timer)
  }, [toast])

  // A pending −1 is flushed before undoing, so it is the step Undo reverts.
  const pendingSide = (['visitor', 'home'] as const).find(
    (side) => scores[side].pending,
  )
  const lastStep = pendingSide
    ? {
        label: `Score correction for ${state.teams[pendingSide].name || SIDE_LABEL[pendingSide]}`,
      }
    : state.history?.at(-1)
  const undo = () => {
    flushScores()
    const step = store.getState().history?.at(-1)
    if (!step) return
    dispatch({ type: 'undo', at: monotonicNow() })
    showToast(`Undid ${step.label.toLowerCase()}`)
  }
  // A pending −1 will commit as a new step, which clears redo. Redo is only
  // shown while there is something to redo.
  const nextStep = pendingSide ? undefined : state.future?.at(-1)
  // Header buttons show only the icon and step; the name says what they do.
  const undoName = lastStep ? `Undo · ${lastStep.label}` : 'Nothing to undo'
  const redoName = nextStep && `Redo · ${nextStep.label}`
  const redo = () => {
    flushScores()
    const step = store.getState().future?.at(-1)
    if (!step) return
    dispatch({ type: 'redo', at: monotonicNow() })
    showToast(`Redid ${step.label.toLowerCase()}`)
  }

  // The settings screen replaces the columns; closing it refocuses its button.
  const [settingsOpen, setSettingsOpen] = useState(false)
  const settingsButton = useRef<HTMLButtonElement>(null)
  const undoButton = useRef<HTMLButtonElement>(null)
  const settingsWasOpen = useRef(false)
  useEffect(() => {
    if (settingsWasOpen.current && !settingsOpen) {
      settingsButton.current?.focus()
    }
    settingsWasOpen.current = settingsOpen
  }, [settingsOpen])
  const openSettings = () => {
    flushScores()
    setSettingsOpen(true)
  }
  useUndoHotkeys({ onUndo: undo, onRedo: redo }, !settingsOpen)

  const finished = state.status === 'finished'
  const displayName = (side: TeamSide) =>
    state.teams[side].name || SIDE_LABEL[side]
  const winner = finished ? matchWinner(state) : null
  // The prompt follows what the columns show, pending −1 included.
  const shown = { visitor: scores.visitor.value, home: scores.home.value }
  const { visitor: v, home: h } = shown
  const leader =
    finished || v === h ? undefined : displayName(v > h ? 'visitor' : 'home')
  const freshSet = scores.visitor.value === 0 && scores.home.value === 0

  const column = (side: TeamSide) => (
    <TeamColumn
      side={side}
      name={displayName(side)}
      rawName={state.teams[side].name}
      onRename={(name) => dispatch({ type: 'set-team-name', team: side, name })}
      score={scores[side].value}
      pending={scores[side].pending}
      serving={state.serving === side}
      freshSet={freshSet}
      finished={finished}
      onPoint={() => {
        flushScores()
        dispatch({ type: 'point', team: side, at: monotonicNow() })
      }}
      onServe={() => {
        flushScores()
        dispatch({ type: 'set-server', team: side })
      }}
      onSetScore={(next) => {
        flushScores()
        setScore(side)(next)
      }}
      onMinus={() => scores[side].set(Math.max(0, scores[side].value - 1))}
    />
  )

  return (
    <div className={styles.console}>
      <h1 className="assistive-only">Volleyball scorer console</h1>
      <InHeader>
        <p
          className={boardConnected ? styles.connected : styles.disconnected}
          role="status"
        >
          <Icon path={boardConnected ? link : linkOff} decorative />
          {boardConnected ? 'Board connected' : 'No board connected'}
        </p>
        <div className={styles.topActions}>
          {layouts && layouts.layouts.length > 1 && chosenLayout && (
            <select
              className={styles.layoutSelect}
              aria-label="Scoreboard layout"
              title="Scoreboard layout"
              value={chosenLayout.id}
              onChange={(event) => {
                const id = event.target.value
                setLayoutChoice(id)
                saveLayoutChoice(sportId, id)
              }}
            >
              {layouts.layouts.map((layout) => (
                <option key={layout.id} value={layout.id}>
                  {layout.label}
                </option>
              ))}
            </select>
          )}
          <Link
            to={boardHref}
            target="_blank"
            rel="noopener"
            className={styles.topButton}
            aria-label="Open scoreboard"
            title="Open scoreboard"
          >
            <Icon path={openInNew} decorative />
          </Link>
          <button
            type="button"
            ref={settingsButton}
            className={styles.topButton}
            disabled={settingsOpen}
            onClick={openSettings}
            aria-label="Settings"
            title="Settings"
          >
            <Icon path={settings} decorative />
          </button>
          <button
            type="button"
            className={styles.topButton}
            ref={undoButton}
            disabled={!lastStep || settingsOpen}
            onClick={undo}
            aria-label={undoName}
            title={undoName}
          >
            <Icon path={undoIcon} decorative />
            {lastStep && <span className={styles.step}>{lastStep.label}</span>}
          </button>
          {nextStep && !settingsOpen && (
            <button
              type="button"
              className={`${styles.topButton} ${styles.redo}`}
              onClick={() => {
                // Render now, so Undo is enabled before it takes focus.
                flushSync(redo)
                // The last redo removes this button: keep focus nearby.
                if (!store.getState().future) undoButton.current?.focus()
              }}
              aria-label={redoName}
              title={redoName}
            >
              <Icon path={redoIcon} decorative />
              <span className={styles.step}>{nextStep.label}</span>
            </button>
          )}
        </div>
      </InHeader>

      <ul className={styles.status}>
        {statusItems(state).map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>

      {settingsOpen ? (
        <SettingsScreen
          config={state.config}
          onSave={(config) => {
            dispatch({ type: 'update-config', config })
            setSettingsOpen(false)
            showToast('Settings saved')
          }}
          onCancel={() => setSettingsOpen(false)}
        />
      ) : (
        <>
          <div className={styles.columns}>
            {column('visitor')}
            {column('home')}
          </div>

          <SetPrompt
            leader={leader}
            setNumber={state.completed.length + 1}
            ready={setReady({ ...state, current: shown })}
            matchWinner={winner ? displayName(winner) : undefined}
            onEndSet={() => {
              flushScores()
              dispatch({ type: 'end-set', at: monotonicNow() })
            }}
          />
        </>
      )}

      {toast && (
        <p className={styles.toast} role="status">
          {toast.text}
        </p>
      )}
    </div>
  )
}
