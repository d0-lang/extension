/**
 * Videos played before, newest first, and where each was left. A file is known by its name and size, as one picked
 * again is a new `File` with nothing else to tell it by.
 */

export type Watched = {
  name: string
  size: number
  /** Where it was left, in seconds. */
  position: number
  duration: number
  /** When it was last played, in ms since the epoch. */
  at: number
}

const KEY = "playerWatched"
/** How many are kept. */
const KEPT = 10
/** A video left this close to the start starts over. */
const START_SECONDS = 10
/** The most of its end a video can have left and count as finished, as credits are seldom watched. */
const END_SECONDS = 120

const isWatched = (value: unknown): value is Watched =>
  typeof (value as Watched | undefined)?.name === "string" &&
  [
    (value as Watched).size,
    (value as Watched).position,
    (value as Watched).duration,
    (value as Watched).at,
  ].every((number) => typeof number === "number" && Number.isFinite(number) && number >= 0)

const sameFile = (a: { name: string; size: number }, b: { name: string; size: number }): boolean =>
  a.name === b.name && a.size === b.size

/** Whether so little of `watched` is left that it counts as seen: two minutes, or the last 5% of a short one. */
export const isFinished = ({ position, duration }: Watched): boolean =>
  position >= duration - Math.min(END_SECONDS, duration * 0.05)

/** Where `watched` picks up again. Unset when it starts over, as it was barely begun or is finished. */
export const resumeAt = (watched: Watched): number | undefined =>
  watched.position < START_SECONDS || isFinished(watched) ? undefined : watched.position

/** `list` with `watched` first, in place of an older entry for its file, and the oldest past the limit left out. */
export const withWatched = (list: ReadonlyArray<Watched>, watched: Watched): Array<Watched> =>
  [watched, ...list.filter((other) => !sameFile(other, watched))].slice(0, KEPT)

/** Every video played before, newest first. A malformed entry is left out. */
export const getWatched = async (): Promise<Array<Watched>> => {
  const { [KEY]: stored } = await browser.storage.local.get(KEY)
  return Array.isArray(stored) ? stored.filter(isWatched) : []
}

export const findWatched = async (file: { name: string; size: number }): Promise<Watched | undefined> =>
  (await getWatched()).find((watched) => sameFile(watched, file))

export const saveWatched = async (watched: Watched): Promise<void> => {
  await browser.storage.local.set({ [KEY]: withWatched(await getWatched(), watched) })
}

export const forgetWatched = async (file: { name: string; size: number }): Promise<void> => {
  await browser.storage.local.set({
    [KEY]: (await getWatched()).filter((watched) => !sameFile(watched, file)),
  })
}
