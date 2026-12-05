import { BoardStage } from '../../../boards/BoardStage'
import type { BoardProps } from '../../../boards/registry'
import { matchWinner } from '../rules'
import type { TeamSide, VolleyballMessage, VolleyballState } from '../state'
import { TeamScore } from './TeamScore'
import { useBoardTransitions } from './useBoardTransitions'
import { VolleyballBanner } from './VolleyballBanner'
import styles from './VolleyballBoard.module.css'

const SIDE_LABEL: Record<TeamSide, string> = {
  visitor: 'Visitor',
  home: 'Home',
}

export function VolleyballBoard({
  state,
  connected,
  subscribeNotices,
}: BoardProps<VolleyballState, VolleyballMessage>) {
  const transitions = useBoardTransitions(state)
  const finished = state.status === 'finished'
  const winner = matchWinner(state)
  // A finished match has no live set: keep showing the one that decided it.
  const setNumber = finished
    ? state.completed.length
    : state.completed.length + 1

  return (
    <BoardStage
      title="Volleyball scoreboard"
      connected={connected}
      gridClassName={styles.board}
      banner={
        <VolleyballBanner state={state} subscribeNotices={subscribeNotices} />
      }
    >
      <TeamScore
        side="visitor"
        state={state}
        transitions={transitions}
        showSetsLabel
      />

      <section className={styles.centre} aria-label="Set">
        <h2 className={styles.label}>{finished ? 'Match over' : 'Set'}</h2>
        <p className={styles.setNumber}>{setNumber}</p>
        {finished && winner && (
          <p className={styles.final}>
            {state.teams[winner].name || SIDE_LABEL[winner]} wins
          </p>
        )}
        {state.completed.length > 0 && (
          <ol className={styles.results} aria-label="Completed sets">
            {state.completed.map((set, i) => (
              <li key={i} className={styles.result}>
                <span className={styles.resultLabel}>Set {i + 1}</span>
                <span className={styles.resultScore}>
                  {set.visitor} – {set.home}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <TeamScore
        side="home"
        state={state}
        transitions={transitions}
        showSetsLabel
      />
    </BoardStage>
  )
}
