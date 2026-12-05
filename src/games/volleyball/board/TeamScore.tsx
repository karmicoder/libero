import { RollingNumber } from '../../../motion/RollingNumber'
import { matchWinner, setsWon } from '../rules'
import type { TeamSide, VolleyballState } from '../state'
import type { BoardTransitions } from './useBoardTransitions'
import styles from './TeamScore.module.css'

const SIDE_LABEL: Record<TeamSide, string> = {
  visitor: 'Visitor',
  home: 'Home',
}

/**
 * One team's column, shared by the full and minimal boards. The board's grid
 * class sets the sizes, gaps and serve-dot positions it reads, so the markup
 * and the set-win animations stay identical between layouts.
 */
export function TeamScore({
  side,
  state,
  transitions,
  showSetsLabel = false,
  className,
}: {
  side: TeamSide
  state: VolleyballState
  transitions: BoardTransitions
  /** Show the "Sets" word before the pips (the full board does). */
  showSetsLabel?: boolean
  className?: string
}) {
  const name = state.teams[side].name || SIDE_LABEL[side]
  const won = setsWon(state)[side]
  const finished = state.status === 'finished'
  const winner = matchWinner(state) === side
  const serving = state.serving === side && !finished
  const { gen, ghost, popped, serveFrom } = transitions
  // The pip that just filled is the one at index won - 1.
  const popping = popped.includes(side)
  const other = side === 'visitor' ? 'home' : 'visitor'
  const sideClass = side === 'visitor' ? styles.serveVisitor : styles.serveHome

  return (
    <section
      className={[styles.team, className].filter(Boolean).join(' ')}
      aria-label={`${SIDE_LABEL[side]} team`}
    >
      <h2 className={winner ? styles.winnerName : styles.name}>{name}</h2>
      {/* A finished match has no live set: the sets won stand in its place. */}
      <p
        className={styles.score}
        aria-label={`${SIDE_LABEL[side]} ${finished ? 'sets won' : 'score'}`}
      >
        <RollingNumber value={finished ? won : state.current[side]} />
        {ghost && (
          // Drawn from the closed set over the truthful reset digits; a newer
          // change drops it (see useBoardTransitions).
          <span
            key={gen}
            className={
              ghost[side] > ghost[other] ? styles.ghostWon : styles.ghost
            }
            aria-hidden="true"
          >
            {ghost[side]}
          </span>
        )}
      </p>
      <p className={styles.sets}>
        {showSetsLabel && <span className={styles.setsLabel}>Sets</span>}
        <span
          className={styles.pips}
          role="img"
          aria-label={`${won} of ${state.config.setsToWin} sets won`}
        >
          {Array.from({ length: state.config.setsToWin }, (_, i) => (
            <span
              key={i === won - 1 && popping ? `${i}:${gen}` : i}
              className={
                i < won
                  ? i === won - 1 && popping
                    ? styles.pipPop
                    : styles.pipWon
                  : styles.pip
              }
            />
          ))}
        </span>
      </p>
      {serving && (
        <span
          key={serveFrom === null ? 'still' : `in:${gen}`}
          className={`${serveFrom === null ? styles.serve : styles.serveIn} ${sideClass}`}
          role="img"
          aria-label="Serving"
        />
      )}
      {serveFrom === side && !finished && (
        <span
          key={`out:${gen}`}
          className={`${styles.serveOut} ${sideClass}`}
          aria-hidden="true"
        />
      )}
    </section>
  )
}
