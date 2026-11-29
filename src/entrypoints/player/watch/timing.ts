/** How much later the subtitles show than their file says. */

/** How far one press of a key or button shifts. */
export const SHIFT_STEP_MS = 100
/** The furthest the subtitles shift either way. */
export const MAX_SHIFT_MS = 10_000

/** `shiftMs` moved by `ms`, no further than the furthest. */
export const shiftBy = (shiftMs: number, ms: number): number =>
  Math.max(-MAX_SHIFT_MS, Math.min(MAX_SHIFT_MS, shiftMs + ms))

/** A shift in words, since a sign does not say which way the subtitles went. */
export const shiftLabel = (shiftMs: number): string => {
  const seconds = `${(Math.abs(shiftMs) / 1000).toFixed(1)} s`
  return shiftMs === 0 ? seconds : `${seconds} ${shiftMs < 0 ? "earlier" : "later"}`
}
