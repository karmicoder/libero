/**
 * The scoreboard layout the console last opened for a sport. Best-effort, like
 * the match backup: storage can be missing or blocked, and a lost preference
 * only means the next board opens with the sport's default layout.
 */

const keyFor = (sportId: string) => `libero:board-layout:${sportId}`

function defaultStorage(): Storage | undefined {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

export function loadLayoutChoice(
  sportId: string,
  storage: Storage | undefined = defaultStorage(),
): string | null {
  try {
    return storage?.getItem(keyFor(sportId)) ?? null
  } catch {
    return null
  }
}

export function saveLayoutChoice(
  sportId: string,
  layoutId: string,
  storage: Storage | undefined = defaultStorage(),
): void {
  try {
    storage?.setItem(keyFor(sportId), layoutId)
  } catch {
    // Quota or access errors: carry on with the default next time.
  }
}
