/** Guesses which word of a cue is being said. */
import type { Cue } from "./cues"

/** `text`'s length without its spaces and marks, which stays the same however its lines are joined or a word is marked. */
export const lettersIn = (text: string): number => text.replace(/[\s\p{M}]/gu, "").length

/** About how long a letter takes to say, so a pause after words timed as one is not spread over them. */
const LETTER_MS = 80

/**
 * How many letters of `cue` were said by `ms`. Without times for its words, they are spread evenly over the time it
 * shows. YouTube times some words as one, like `мене є`, which are spread over their own time.
 */
export const lettersSaid = ({ text, startMs, endMs, words }: Cue, ms: number): number => {
  if (words === undefined) {
    return lettersIn(text) * Math.min(1, Math.max(0, (ms - startMs) / (endMs - startMs)))
  }
  const index = words.findLastIndex((word) => word.startMs <= ms)
  const word = words[index]
  if (word === undefined) {
    return 0
  }
  const next = words[index + 1]
  const letters = (next?.letters ?? lettersIn(text)) - word.letters
  if (letters === 0) {
    return word.letters
  }
  const spanMs = Math.min((next?.startMs ?? endMs) - word.startMs, letters * LETTER_MS)
  // Short of the next word, which has a time of its own.
  return word.letters + Math.min(letters - 1, (letters * (ms - word.startMs)) / spanMs)
}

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
