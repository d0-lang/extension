/** Poses of the finale's card and the tweens between them, drawn frame by frame as the card changes shape. */

/** A CSS `cubic-bezier()` easing. */
export const bezier =
  (x1: number, y1: number, x2: number, y2: number) =>
  (t: number): number => {
    // Newton's method finds where on the curve x is `t`.
    let u = t
    for (let i = 0; i < 8; i++) {
      const x = 3 * (1 - u) ** 2 * u * x1 + 3 * (1 - u) * u * u * x2 + u ** 3 - t
      const dx = 3 * (1 - u) ** 2 * x1 + 6 * (1 - u) * u * (x2 - x1) + 3 * u * u * (1 - x2)
      if (Math.abs(dx) < 1e-6) {
        break
      }
      u = Math.min(1, Math.max(0, u - x / dx))
    }
    return 3 * (1 - u) ** 2 * u * y1 + 3 * (1 - u) * u * u * y2 + u ** 3
  }

/** The card's outline in px: the width of its bottom edge, of its top edge, and its height. */
export type Shape = readonly [bottom: number, top: number, height: number]

/** The card at one moment. `x` and `y` move its bottom middle from where it stands. */
export type Pose = { bottom: number; top: number; height: number; x: number; y: number; opacity: number }

/** A pose at `t`, a share of the tween, with the easing on to the next one. */
export type Key = Pose & { t: number; ease?: (t: number) => number }

/** A key, written short. */
export const at = (
  t: number,
  [bottom, top, height]: Shape,
  x: number,
  y: number,
  opacity = 1,
  ease?: (t: number) => number,
): Key => ({ t, bottom, top, height, x, y, opacity, ease })

const POSE_KEYS = ["bottom", "top", "height", "x", "y", "opacity"] as const

/** The pose `progress` of the way through `keys`, which start at 0 and end at 1. */
export const poseAt = (keys: ReadonlyArray<Key>, progress: number): Pose => {
  let index = 0
  while (index < keys.length - 2 && progress > keys[index + 1]!.t) {
    index++
  }
  const from = keys[index]!
  const to = keys[index + 1] ?? from
  const span = to.t - from.t
  const local = span > 0 ? Math.min(1, Math.max(0, (progress - from.t) / span)) : 1
  const eased = (from.ease ?? ((t) => t))(local)
  const pose = { ...from }
  for (const key of POSE_KEYS) {
    pose[key] = from[key] + (to[key] - from[key]) * eased
  }
  return pose
}

/** Draws `keys` over `ms`. Resolves false if `signal` stopped it first, and rejects if a frame fails to draw. */
export const tween = (
  keys: ReadonlyArray<Key>,
  ms: number,
  draw: (pose: Pose) => void,
  signal: AbortSignal,
) =>
  new Promise<boolean>((done, fail) => {
    const start = performance.now()
    const step = (now: number) => {
      if (signal.aborted) {
        done(false)
        return
      }
      const progress = Math.min(1, (now - start) / ms)
      try {
        draw(poseAt(keys, progress))
      } catch (error) {
        fail(error)
        return
      }
      if (progress < 1) {
        requestAnimationFrame(step)
      } else {
        done(true)
      }
    }
    requestAnimationFrame(step)
  })
