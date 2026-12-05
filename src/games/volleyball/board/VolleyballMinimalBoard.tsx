import { BoardStage } from '../../../boards/BoardStage'
import type { BoardProps } from '../../../boards/registry'
import type { VolleyballMessage, VolleyballState } from '../state'
import { TeamScore } from './TeamScore'
import { useBoardTransitions } from './useBoardTransitions'
import { VolleyballBanner } from './VolleyballBanner'
import styles from './VolleyballMinimalBoard.module.css'

/**
 * The canvas "Volleyball minimal" board: teams, score and set pips only. The
 * set column and completed-set list are dropped; the serve dot sits at the
 * serving side's outer edge.
 */
export function VolleyballMinimalBoard({
  state,
  connected,
  subscribeNotices,
}: BoardProps<VolleyballState, VolleyballMessage>) {
  const transitions = useBoardTransitions(state)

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
        className={styles.visitor}
      />
      <TeamScore
        side="home"
        state={state}
        transitions={transitions}
        className={styles.home}
      />
    </BoardStage>
  )
}
