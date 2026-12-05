/** `localStorage`, or undefined when it is blocked or missing. */
export function defaultStorage(): Storage | undefined {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}
