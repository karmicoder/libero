import type { TeamSide, VolleyballState } from '../state'

export const SIDE_LABEL: Record<TeamSide, string> = {
  visitor: 'Visitor',
  home: 'Home',
}

/** The team's name, or its side label when the name is blank. */
export const displayName = (state: VolleyballState, side: TeamSide) =>
  state.teams[side].name || SIDE_LABEL[side]

export const otherSide = (side: TeamSide): TeamSide =>
  side === 'visitor' ? 'home' : 'visitor'
