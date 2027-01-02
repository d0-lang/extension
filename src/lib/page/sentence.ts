import { fromThrowable } from "neverthrow"
import { collapseWhitespace, copyNumber, excerptAround, placeMatch } from "$lib/dict/match"
import { isAbbreviation } from "./abbreviation"
import { isOrdinal } from "./ordinal"
import { firstText, indexIn, rangeIn, runAround } from "./text"
import { withoutMarks } from "./word-marks"

/** The protocol's limit on `context`: of a longer sentence, the part around the word is sent. */
const MAX_SENTENCE_CHARS = 500

const createSegmenter = (locale: string | undefined): Intl.Segmenter =>
  new Intl.Segmenter(locale, { granularity: "sentence" })

// The locale comes from a server's language code, which may not be one `Intl` knows.
const segmenterFor = (locale: string | undefined): Intl.Segmenter =>
  fromThrowable(() => createSegmenter(locale))().unwrapOr(createSegmenter(undefined))

/** Where the sentence or sentences over `[start, end)` of `text` start and end. Unset outside it. */
const boundsOf = (
  text: string,
  start: number,
  end: number,
  locale: string | undefined,
): [number, number] | undefined => {
  const segments = segmenterFor(locale).segment(text)
  const first = segments.containing(start)
  const last = segments.containing(Math.max(start, end - 1))
  if (first === undefined || last === undefined) {
    return undefined
  }
  const isCut = (at: number) => {
    const before = text.slice(0, at)
    const after = text.slice(at)
    return (
      before !== "" &&
      after !== "" &&
      (isOrdinal(before, after, locale) || isAbbreviation(before, after, locale))
    )
  }
  let from = first.index
  while (isCut(from)) {
    from = segments.containing(from - 1)!.index
  }
  let to = last.index + last.segment.length
  while (isCut(to)) {
    to += segments.containing(to)!.segment.length
  }
  return [from, to]
}

/** The sentence sent as `context` (or the part of it around the word), and where the looked-up word is in it. */
export type Sentence = {
  text: string
  /** Which copy of the word in `text` was looked up, from 1: the protocol's `at`. */
  at: number | undefined
  /** The parts of `text` a context entry's `match` names, placed around the word. Empty when they don't fit. */
  rangesOf: (match: ReadonlyArray<string>) => Array<Range>
  /** Covers the looked-up word alone, also when it was picked by a selection that takes in spaces around it. */
  wordRange: Range | undefined
  /** Where the looked-up word starts inside the copy of `part` that covers it. Unset when no copy does. */
  offsetIn: (part: string) => number | undefined
}

/** The sentence `sentenceAround` gives, where the word starts in it, and the page's text by its indexes. */
const readAround = (range: Range, word: string, locale: string | undefined) => {
  const from = firstText(range)
  if (from === undefined) {
    return undefined
  }
  // One past the limit each way, so an excerpt never reaches a sentence cut off at the edge of the run.
  const run = runAround(from, MAX_SENTENCE_CHARS + 1)
  const text = run.text
  const picked = indexIn(run, range.startContainer, range.startOffset)
  // A selection can take in spaces before the word.
  const start = picked + Math.max(0, text.slice(picked).search(/\S/))
  const end = indexIn(run, range.endContainer, range.endOffset)
  // The segmenter ends a sentence at every line break, which in markup is mostly just a space.
  // Each space becomes one plain space, so every index still points into `text`.
  const bounds = boundsOf(text.replace(/\s/gu, " "), start, end, locale)
  if (bounds === undefined) {
    return undefined
  }
  const [sentenceStart, sentenceEnd] = bounds
  const plain = withoutMarks(text.slice(sentenceStart, sentenceEnd))
  const { text: whole, rawIndex } = collapseWhitespace(plain.text)
  const inText = (index: number) => sentenceStart + plain.rawIndex[rawIndex[index]!]!
  const spaced = word.replace(/\s+/g, " ")
  const clickedInWhole = rawIndex.findIndex((_, index) => inText(index) >= start)
  const span =
    whole.length <= MAX_SENTENCE_CHARS
      ? ([0, whole.length] as [number, number])
      : clickedInWhole < 0
        ? undefined
        : excerptAround(whole, clickedInWhole, clickedInWhole + spaced.length, MAX_SENTENCE_CHARS)
  if (span === undefined) {
    return undefined
  }
  const [cut] = span
  const sentence = whole.slice(...span)
  if (!sentence.includes(spaced)) {
    return undefined
  }
  return {
    sentence,
    spaced,
    clicked: clickedInWhole < 0 ? -1 : clickedInWhole - cut,
    /** Covers `[from, to)` of the sentence, with the marks on its last letter. */
    rangeOver: (from: number, to: number): Range | undefined => {
      const last = inText(cut + to - 1) + 1
      return rangeIn(run, inText(cut + from), last + /^\p{M}*/u.exec(text.slice(last))![0].length)
    },
  }
}

/**
 * The sentence or subtitle line around `range`, with whitespace collapsed. Of a sentence over the
 * limit, the clauses around the word (`excerptAround`). Unset when it does not contain `word` as picked.
 */
export const sentenceAround = (
  range: Range,
  word: string,
  locale: string | undefined,
): Sentence | undefined => {
  const read = readAround(range, word, locale)
  if (read === undefined) {
    return undefined
  }
  const { sentence, spaced, clicked, rangeOver } = read
  const wordRange = clicked < 0 ? undefined : rangeOver(clicked, clicked + spaced.length)
  return {
    text: sentence,
    at: clicked < 0 ? undefined : copyNumber(sentence, spaced, clicked),
    wordRange,
    rangesOf: (match) => {
      // Read again, as marks written since move the text after them.
      const now = wordRange && readAround(wordRange, word, locale)
      return now === undefined || now.clicked < 0
        ? []
        : (placeMatch(now.sentence, match, now.clicked)?.flatMap(
            ([from, to]) => now.rangeOver(from, to) ?? [],
          ) ?? [])
    },
    offsetIn: (part) => {
      const start = clicked < 0 ? undefined : placeMatch(sentence, [part], clicked)?.[0]?.[0]
      return start === undefined ? undefined : clicked - start
    },
  }
}
