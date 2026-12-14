import { fromThrowable } from "neverthrow"

export type TokenSpan = { start: number; end: number }

const createSegmenter = (locale: string | undefined): Intl.Segmenter =>
  new Intl.Segmenter(locale, { granularity: "word" })

const segmenters = new Map<string, Intl.Segmenter>()

// Codes come from servers, and a code that only looks like a language makes the constructor throw.
const segmenterFor = (locale: string | undefined): Intl.Segmenter => {
  const key = locale ?? ""
  const segmenter =
    segmenters.get(key) ?? fromThrowable(() => createSegmenter(locale))().unwrapOr(createSegmenter(undefined))
  segmenters.set(key, segmenter)
  return segmenter
}

/**
 * Whether the segmenter's piece is a word a dictionary could have.
 * Firefox leaves `isWordLike` false on a Japanese, Chinese or Thai word before a non-word, so there any letters do.
 */
// TODO: Trust `isWordLike` in Firefox too once its segmenter is fixed.
const hasLetters = (segment: Intl.SegmentData): boolean => {
  if (!import.meta.env.FIREFOX && segment.isWordLike !== true) {
    return false
  }
  return /\p{L}/u.test(segment.segment)
}

/** Signs that count after a number in Japanese, where they are read as counters (`5％` ごパーセント, `38℃`). */
const JA_COUNTER_SIGNS = /^[%％‰℃]$/u

/**
 * Whether the piece is a word: one with letters, or a number right before one, which the server reads with the word
 * after it (`3人`, `10月`, `1センチ`), or in Japanese before a sign read as a counter (`5％`). A number by itself is
 * no word.
 */
const isWord = (
  segment: Intl.SegmentData,
  next: Intl.SegmentData | undefined,
  locale: string | undefined,
): boolean =>
  hasLetters(segment) ||
  (/^\p{N}+$/u.test(segment.segment) &&
    next !== undefined &&
    (hasLetters(next) || (locale?.split("-")[0] === "ja" && JA_COUNTER_SIGNS.test(next.segment))))

/** `text` cut into words and what lies between them, in order. `locale` is the language of the text, if known. */
export const segmentsOf = (
  text: string,
  locale: string | undefined = undefined,
): Array<{ text: string; word: boolean }> => {
  const segments = Array.from(segmenterFor(locale).segment(text))
  return segments.map((segment, i) => ({
    text: segment.segment,
    word: isWord(segment, segments[i + 1], locale),
  }))
}

/**
 * Word spans around a caret offset, nearest first. `locale` is the language of the text, if known.
 * A caret in the right half of a letter sits after it, so the word before the caret also counts.
 */
// TODO: Replace with the per-language tokenizers from the protocol.
export const tokensAt = (
  text: string,
  offset: number,
  locale: string | undefined = undefined,
): Array<TokenSpan> => {
  const segments = segmenterFor(locale).segment(text)
  return [offset, offset - 1].flatMap((position) => {
    const segment = segments.containing(position)
    return segment !== undefined &&
      isWord(segment, segments.containing(segment.index + segment.segment.length), locale)
      ? [{ start: segment.index, end: segment.index + segment.segment.length }]
      : []
  })
}
