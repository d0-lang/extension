/** Guesses which word of a cue is being said. */
import type { Cue } from "./cues"

/** `text`'s length without its spaces, which stays the same however its lines are joined. */
export const lettersIn = (text: string): number => text.replace(/\s/gu, "").length

/**
 * How many letters of `cue` were said before the word at `ms`. Without times for its words, they are spread evenly
 * over the time it shows.
 */
export const lettersSaid = ({ text, startMs, endMs, words }: Cue, ms: number): number =>
  words === undefined
    ? lettersIn(text) * Math.min(1, Math.max(0, (ms - startMs) / (endMs - startMs)))
    : (words.findLast((word) => word.startMs <= ms)?.letters ?? 0)

/** The one of `parts`, a cue's words and what is between them, that comes after `letters` letters. */
export const wordAfter = <Part extends { text: string; word: boolean }>(
  parts: ReadonlyArray<Part>,
  letters: number,
): Part | undefined => {
  let before = 0
  let found: Part | undefined
  for (const part of parts) {
    if (part.word && (found === undefined || before <= letters)) {
      found = part
    }
    before += lettersIn(part.text)
  }
  return found
}
