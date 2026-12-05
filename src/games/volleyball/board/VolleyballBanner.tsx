import { useBanner } from '../../../boards/useBanner'
import type { VolleyballMessage, VolleyballState } from '../state'
import { displayName } from './labels'
import { SetBanner } from './SetBanner'

/** A set win is the only banner, so it holds shorter than football's. */
const BANNER_TIMING = { holdMs: 5_000 }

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
        visitor: displayName(state, 'visitor'),
        home: displayName(state, 'home'),
      }}
    />
  )
}
