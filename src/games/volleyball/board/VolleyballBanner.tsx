import { useBanner } from '../../../boards/useBanner'
import type { TeamSide, VolleyballMessage, VolleyballState } from '../state'
import { SetBanner } from './SetBanner'

/** A set win is the only banner, so it holds shorter than football's. */
const BANNER_TIMING = { holdMs: 5_000 }

const SIDE_LABEL: Record<TeamSide, string> = {
  visitor: 'Visitor',
  home: 'Home',
}

/** The set-won banner, shared by the full and minimal boards. */
export function VolleyballBanner({
  state,
  subscribeNotices,
}: {
  state: VolleyballState
  subscribeNotices: (
    listener: (notice: VolleyballMessage) => void,
  ) => () => void
}) {
  const banner = useBanner(subscribeNotices, undefined, BANNER_TIMING)
  if (!banner || banner.notice.type !== 'set-won') return null
  return (
    <SetBanner
      key={banner.key}
      notice={banner.notice}
      phase={banner.phase}
      names={{
        visitor: state.teams.visitor.name || SIDE_LABEL.visitor,
        home: state.teams.home.name || SIDE_LABEL.home,
      }}
    />
  )
}
