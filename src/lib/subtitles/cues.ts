/** Cues of a subtitle track, and what of them shows at a time. */
import type { Place, Ruby, Shown, StyleRun, Styled } from "$lib/subtitles/rows"

/** `text` has its lines apart with `\n`. Styles and a place come only with tracks that set them, like a creator's on YouTube. */
export type Cue = Styled & { startMs: number; endMs: number; place?: Place | undefined }

const indexAt = (cues: ReadonlyArray<Cue>, ms: number): number | undefined => {
  let low = 0
  let high = cues.length - 1
  while (low <= high) {
    const middle = (low + high) >> 1
    const cue = cues[middle]!
    if (ms < cue.startMs) {
      high = middle - 1
    } else if (ms >= cue.endMs) {
      low = middle + 1
    } else {
      return middle
    }
  }
  return undefined
}

/** The cue showing at `ms`, if any. */
export const cueAt = (cues: ReadonlyArray<Cue>, ms: number): Cue | undefined => {
  const index = indexAt(cues, ms)
  return index === undefined ? undefined : cues[index]
}

/**
 * `cues` with a place kept only where it is not the one most of them have, which is where the subtitles start anyway.
 */
export const dropUsualPlace = (cues: ReadonlyArray<Cue>): Array<Cue> => {
  const counts = new Map<string, number>()
  for (const { place } of cues) {
    const key = JSON.stringify(place)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const usual = [...counts].reduce<[string, number] | undefined>(
    (most, entry) => (most === undefined || entry[1] > most[1] ? entry : most),
    undefined,
  )?.[0]
  return cues.map(({ place, ...cue }) => ({
    ...cue,
    ...(JSON.stringify(place) !== usual && { place }),
  }))
}

/** The previous cue shows above the current one unless it ended longer ago than this before the current one began. */
const PREVIOUS_GAP_MS = 3000

/** A cue on screen for less than this is short, for telling fast tracks apart. */
const SHORT_CUE_MS = 2000

/** A track is fast when at least this share of the cues that follow another follow a short one. */
const FAST_SHARE = 0.5

/** Whether most cues follow a short one, like quick back-and-forth dialogue, which would keep a slide going. */
export const isFast = (cues: ReadonlyArray<Cue>): boolean => {
  const before = cues.flatMap((cue, index) => {
    const last = cues[index - 1]
    return last !== undefined && cue.startMs - last.endMs <= PREVIOUS_GAP_MS
      ? [last.endMs - last.startMs]
      : []
  })
  return before.length > 0 && before.filter((ms) => ms < SHORT_CUE_MS).length >= before.length * FAST_SHARE
}

/** The last cue that ended at or before `ms`, if any. */
const endedAt = (cues: ReadonlyArray<Cue>, ms: number): number | undefined => {
  let low = 0
  let high = cues.length - 1
  while (low <= high) {
    const middle = (low + high) >> 1
    if (cues[middle]!.endMs <= ms) {
      low = middle + 1
    } else {
      high = middle - 1
    }
  }
  return high < 0 ? undefined : high
}

/** What shows while the cue at `index` does. */
const shownOf = (cues: ReadonlyArray<Cue>, index: number, styled: boolean): Shown => {
  const { text, styles, ruby, place, startMs } = cues[index]!
  const before = cues[index - 1]
  const follows =
    before !== undefined &&
    startMs - before.endMs <= PREVIOUS_GAP_MS &&
    (!styled || JSON.stringify(before.place) === JSON.stringify(place))
  // Readings are what the words say, not how they look, so they show without the styles too.
  return {
    text,
    styles: styled ? styles : undefined,
    ruby,
    place: styled ? place : undefined,
    previous: follows
      ? { text: before.text, styles: styled ? before.styles : undefined, ruby: before.ruby }
      : undefined,
  }
}

/**
 * What shows at `ms`, if anything. The cue before shows above only when it was in the same place.
 * `styled` is whether the styles and places cues come with show.
 * In the silence after a cue, it stays held for as long as it would wait above the next one, so its last words can
 * still be clicked.
 */
export const shownAt = (cues: ReadonlyArray<Cue>, ms: number, styled: boolean): Shown | undefined => {
  const at = showingAt(cues, ms)
  return at === undefined ? undefined : { ...shownOf(cues, at.index, styled), ...(at.held && { held: true }) }
}

/** The cue that shows at `ms`, and whether it is held in the silence after it. */
const showingAt = (cues: ReadonlyArray<Cue>, ms: number): { index: number; held: boolean } | undefined => {
  const index = indexAt(cues, ms)
  if (index !== undefined) {
    return { index, held: false }
  }
  const ended = endedAt(cues, ms)
  return ended === undefined || ms - cues[ended]!.endMs >= PREVIOUS_GAP_MS
    ? undefined
    : { index: ended, held: true }
}

/**
 * The lines of `translation` said while the cue that shows at `ms` in `cues` does, each overlapping it by at least half
 * of the shorter of the two. A translation cut into other pieces still lines up, without a sliver of the line next to it.
 * The translation's line before shows above, as the cue's does, and it is held while the cue is. `styled` is whether
 * the translation's styles show.
 */
export const translationAt = (
  cues: ReadonlyArray<Cue>,
  translation: ReadonlyArray<Cue>,
  ms: number,
  styled: boolean,
): Shown | undefined => {
  const at = showingAt(cues, ms)
  if (at === undefined) {
    return undefined
  }
  const { startMs, endMs } = cues[at.index]!
  const said: Array<number> = []
  // Cues in order never overlap, so they end in order too.
  const first = (endedAt(translation, startMs) ?? -1) + 1
  for (let index = first; index < translation.length && translation[index]!.startMs < endMs; index++) {
    const line = translation[index]!
    const overlap = Math.min(endMs, line.endMs) - Math.max(startMs, line.startMs)
    if (overlap * 2 >= Math.min(endMs - startMs, line.endMs - line.startMs)) {
      said.push(index)
    }
  }
  const [firstSaid] = said
  if (firstSaid === undefined) {
    return undefined
  }
  // Readings are what the words say, not how they look, so they show without the styles too.
  const shown = ({ text, styles, ruby }: Styled): Styled => ({
    text,
    styles: styled ? styles : undefined,
    ruby,
  })
  const before = translation[firstSaid - 1]
  return {
    ...shown(said.map((index): Styled => translation[index]!).reduce(joined)),
    previous:
      before !== undefined && translation[firstSaid]!.startMs - before.endMs <= PREVIOUS_GAP_MS
        ? shown(before)
        : undefined,
    ...(at.held && { held: true }),
  }
}

/** `first` and `then` as one text, a line apart, with their styles and readings. */
const joined = (first: Styled, then: Styled): Styled => {
  // Past the first text and the line break after it.
  const shift = <T extends { from: number; to: number }>(run: T): T => ({
    ...run,
    from: run.from + first.text.length + 1,
    to: run.to + first.text.length + 1,
  })
  const styles = [...(first.styles ?? []), ...(then.styles ?? []).map(shift)]
  const ruby = [...(first.ruby ?? []), ...(then.ruby ?? []).map(shift)]
  return {
    text: `${first.text}\n${then.text}`,
    ...(styles.length > 0 && { styles }),
    ...(ruby.length > 0 && { ruby }),
  }
}

/**
 * `cues` in the order they show, one at a time, without empty ones. Cues that start together, like two speakers', are
 * one cue with a line each, and an overlap ends at the next start. A cue that only carries on the one before, with the
 * same text from where it ends, is part of it, so the line does not show again as the one before.
 */
export const inOrder = (cues: ReadonlyArray<Cue>): Array<Cue> => {
  const sorted = cues
    .filter(({ text }) => text !== "")
    // Of cues that start together, the one ending first is mostly said first. The browser lists it last.
    .toSorted((a, b) => a.startMs - b.startMs || a.endMs - b.endMs)
  const together: Array<Cue> = []
  for (const cue of sorted) {
    const last = together.at(-1)
    if (last !== undefined && last.startMs === cue.startMs) {
      together[together.length - 1] = {
        ...last,
        endMs: Math.max(last.endMs, cue.endMs),
        ...joined(last, cue),
      }
    } else {
      together.push(cue)
    }
  }
  return together
    .map((cue, index) => ({ ...cue, endMs: Math.min(cue.endMs, together[index + 1]?.startMs ?? Infinity) }))
    .filter(({ startMs, endMs }) => startMs < endMs)
    .reduce<Array<Cue>>((joined, cue) => {
      const last = joined.at(-1)
      if (last !== undefined && Math.abs(cue.startMs - last.endMs) < MEET_MS && sameText(last, cue)) {
        joined[joined.length - 1] = { ...last, endMs: cue.endMs }
      } else {
        joined.push(cue)
      }
      return joined
    }, [])
}

/** Cues this close meet, as times read from a stream can be off by a hair either way. */
const MEET_MS = 1

const sameRun = (a: StyleRun, b: StyleRun): boolean =>
  a.from === b.from && a.to === b.to && a.color === b.color && a.italic === b.italic && a.bold === b.bold

const sameReading = (a: Ruby, b: Ruby): boolean => a.from === b.from && a.to === b.to && a.text === b.text

/** Whether two cues show the same, styles, readings and place too. */
const sameText = (a: Cue, b: Cue): boolean =>
  a.text === b.text &&
  (a.styles ?? []).length === (b.styles ?? []).length &&
  (a.styles ?? []).every((run, index) => sameRun(run, b.styles![index]!)) &&
  (a.ruby ?? []).length === (b.ruby ?? []).length &&
  (a.ruby ?? []).every((reading, index) => sameReading(reading, b.ruby![index]!)) &&
  a.place?.anchor === b.place?.anchor &&
  a.place?.x === b.place?.x &&
  a.place?.y === b.place?.y
