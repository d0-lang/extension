/** Where jumps between subtitle lines lead. */
import { indexShowing, lastStarted, type Cue } from "./cues"

/** From the line showing: the one before, the same one again, or the next. */
export type Jump = -1 | 0 | 1

/** A video can land a hair before the time it is sent to, where the line before still shows. */
const INTO_LINE_MS = 5

/** This far into a line, going back plays it again rather than the one before. */
const REPLAY_MS = 900

/**
 * When the line `jump` leads to from `ms` starts, or `undefined` when there is none. In a silence with no line
 * showing, the last one said is both the line before and the one to say again.
 */
export const jumpTime = (cues: ReadonlyArray<Cue>, ms: number, jump: Jump): number | undefined => {
  const last = lastStarted(cues, ms)
  const back = jump === -1 && indexShowing(cues, ms) === undefined ? 0 : jump
  const cue = cues[last + back]
  return cue === undefined ? undefined : cue.startMs + Math.min(INTO_LINE_MS, (cue.endMs - cue.startMs) / 2)
}

/** Where going back leads while the video plays: to the start of this line, or from its start to the one before. */
export const rewindOf = (cues: ReadonlyArray<Cue>, ms: number): Jump => {
  const cue = cues[lastStarted(cues, ms)]
  return cue !== undefined && ms - cue.startMs > REPLAY_MS ? 0 : -1
}
