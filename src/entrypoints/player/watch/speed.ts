/** How fast the video plays, kept from one video to the next. */

/** The speed a video is made for. */
export const USUAL_SPEED = 1
export const MIN_SPEED = 0.5
export const MAX_SPEED = 2
/** How far one press of a key or button changes the speed. */
export const SPEED_STEP = 0.05

/**
 * `speed` moved by `by`, no further than the slowest or the fastest. In hundredths, so steps there and back end
 * where they started.
 */
export const speedBy = (speed: number, by: number): number =>
  Math.max(MIN_SPEED, Math.min(MAX_SPEED, Math.round((speed + by) * 100) / 100))

/** `1.25` → "1.25×". */
export const speedLabel = (speed: number): string => `${Number(speed.toFixed(2))}×`

/** Falls back to the usual speed for a missing value, or one the player does not offer. */
export const getSpeed = async (): Promise<number> => {
  const { playerSpeed } = await browser.storage.local.get("playerSpeed")
  return typeof playerSpeed === "number" && playerSpeed >= MIN_SPEED && playerSpeed <= MAX_SPEED
    ? playerSpeed
    : USUAL_SPEED
}

export const setSpeed = async (playerSpeed: number): Promise<void> => {
  await browser.storage.local.set({ playerSpeed })
}
