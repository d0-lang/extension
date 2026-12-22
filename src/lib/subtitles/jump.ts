/** Jumps between subtitle lines by key: A to the line before, S to the start of this one, D to the next. */
import { indexShowing, lastStarted, type Cue } from "./cues"

/** From the line showing: the one before, the same one again, or the next. */
export type Jump = -1 | 0 | 1

// Physical keys, like the popover's, so they stay under the same fingers on any layout.
const JUMPS: Record<string, Jump> = { KeyA: -1, KeyS: 0, KeyD: 1 }

/** A video can land a hair before the time it is sent to, where the line before still shows. */
const INTO_LINE_MS = 5

/** The jump `event` asks for. A held key counts once, and one with a modifier is a lookup's or the browser's own. */
export const jumpOf = (event: KeyboardEvent): Jump | undefined =>
  event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey
    ? undefined
    : JUMPS[event.code]

/**
 * When the line `jump` leads to from `ms` starts, or `undefined` when there is none. In a silence with no line
 * showing, the last one said is both the line before and the one to say again.
 */
export const jumpTime = (cues: ReadonlyArray<Cue>, ms: number, jump: Jump): number | undefined => {
  const last = lastStarted(cues, ms)
  const back = jump === -1 && indexShowing(cues, ms) === undefined ? 0 : jump
  const cue = cues[last + back]
  return cue === undefined ? undefined : cue.startMs + INTO_LINE_MS
}
