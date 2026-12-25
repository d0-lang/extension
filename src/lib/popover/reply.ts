/** What the popover shows for a reply: its language, its entries, how a split word divides, and error text. */
import {
  entriesForLemma,
  partsCovering,
  splitBySegments,
  splitWord,
  wordAtLetter,
  type SegmentPart,
} from "$lib/dict/entries"
import type { DictError } from "$lib/dict/errors"
import { isRightToLeft } from "$lib/dict/script"
import type { LookupEntry, LookupSegment } from "$lib/dict/types"
import type { BoundRoute } from "$lib/dict/lookup"
import { languageName, sourceOf } from "$lib/languages"
import { answeredRoute, type LookupReply } from "$lib/messages"
import { routeKey } from "$lib/storage/routes"

/**
 * `clicked` are the parts the looked-up word is in, when the split is of a longer word around it.
 * `opens` is the main part, which the popover opens on.
 * `whole` is how many of the main part's entries, from the top, are the whole word's own.
 */
export type Split = { parts: Array<SegmentPart>; clicked: Array<number>; opens: number; whole: number }

/** How many of `tab`'s entries, from the top, to set apart as the whole word's own. None when they are all it holds. */
export const wholeOnTop = (split: Split, tab: number): number =>
  tab === split.opens && (split.parts[tab]?.entries.length ?? 0) > split.whole ? split.whole : 0

/**
 * The segment holding the lowest entry index, since the server ranks first the piece that carries
 * the meaning (`ninakupenda` opens on `pend`, `l'homme` on `homme`). The first one when none has entries.
 */
const mainSegment = (segments: ReadonlyArray<LookupSegment>): number => {
  const first = Math.min(...segments.flatMap((segment) => segment.entries ?? []))
  return Math.max(
    segments.findIndex((segment) => segment.entries?.includes(first) === true),
    0,
  )
}

/** The parts that have entries, which are the ones that can be picked. */
export const pickableParts = (split: Split): Array<number> =>
  split.parts.flatMap((part, index) => (part.entries.length > 0 ? [index] : []))

/** Whether the parts are shown from right to left, as an Arabic word is written. */
export const partsRunLeft = (split: Split): boolean =>
  isRightToLeft(split.parts.map(({ text }) => text).join(""))

/**
 * The part to pick after `tab`, wrapping around: with `step` 1 the one to its right on the screen, with -1 to its left.
 * Unset with fewer than two parts to pick.
 */
export const steppedTab = (split: Split, tab: number, step: 1 | -1): number | undefined => {
  const pickable = pickableParts(split)
  if (pickable.length < 2) {
    return undefined
  }
  return (step === 1) !== partsRunLeft(split)
    ? (pickable.find((index) => index > tab) ?? pickable[0])
    : (pickable.findLast((index) => index < tab) ?? pickable.at(-1))
}

/**
 * The key of the route that answered, or of the only one asked when it did not. Unset when several were asked and none
 * answered.
 */
export const shownLanguage = (result: LookupReply): string | undefined => {
  const answered = answeredRoute(result)
  return answered !== undefined ? routeKey(answered) : result.tried.length === 1 ? result.tried[0] : undefined
}

/** The route after `shown` in the direction of `step`, wrapping around. From neither end when none is shown. */
export const steppedLanguage = (
  languages: ReadonlyArray<BoundRoute>,
  shown: string | undefined,
  step: 1 | -1,
): BoundRoute | undefined => {
  const at = languages.findIndex(({ key }) => key === shown)
  const from = at === -1 ? (step === 1 ? -1 : languages.length) : at
  return languages[(from + step + languages.length) % languages.length]
}

/** A followed link shows only the entries whose lemma is `word`. */
export const shownEntries = (result: LookupReply, word: string, followed: boolean): Array<LookupEntry> => {
  if (!result.ok) {
    return []
  }
  return followed ? entriesForLemma(result.entries, word) : result.entries
}

/**
 * The whole word's own entries go first in the main part, so they show before any tab is picked.
 * Unset for a split into one part. The looked-up word is `[start, end)` of the text the segments join to.
 */
const splitOf = (
  entries: ReadonlyArray<LookupEntry>,
  segments: ReadonlyArray<LookupSegment>,
  start: number,
  end: number,
): Split | undefined => {
  const { whole: wholeEntries, parts } = splitBySegments(entries, segments)
  if (parts.length < 2) {
    return undefined
  }
  const opens = mainSegment(segments)
  const merged = parts.map((part, index) =>
    index === opens ? { ...part, entries: [...wholeEntries, ...part.entries] } : part,
  )
  const texts = parts.map(({ text }) => text)
  const isWhole = start <= 0 && end >= texts.join("").length
  return {
    parts: merged,
    opens,
    whole: wholeEntries.length,
    clicked: isWhole ? [] : partsCovering(texts, start, end),
  }
}

/** Letters `[from, to)` counted from the start of the looked-up word, so before it when negative. */
export type LetterSpan = { from: number; to: number }

/**
 * What the popover opens on. `span` is the clicked word, when the looked-up one was cut across several and only that
 * one shows.
 */
export type Opened = {
  entries: Array<LookupEntry>
  split: Split | undefined
  span: LetterSpan | undefined
}

/**
 * The entries to show for `word` and how they divide. Of a split over several words, only the one that holds `letter`
 * of `word`, or all of them without a `letter`, as for a selection.
 * A followed link has no split, since its entries no longer line up with the indexes.
 * `offsetIn` finds where `word` starts inside the longer word around it, when it can tell.
 */
export const openedReply = (
  result: LookupReply,
  word: string,
  followed: boolean,
  offsetIn: ((part: string) => number | undefined) | undefined,
  letter: number | undefined,
): Opened => {
  if (!result.ok || followed || result.segments === undefined) {
    return { entries: shownEntries(result, word, followed), split: undefined, span: undefined }
  }
  const { entries, segments } = result
  const whole = splitWord(segments, entries, word) ?? word
  const start = whole === word ? 0 : (offsetIn?.(whole) ?? whole.indexOf(word))
  const end = start + word.length
  const clicked = letter === undefined ? undefined : wordAtLetter(segments, start + letter)
  if (clicked === undefined) {
    return { entries, split: splitOf(entries, segments, start, end), span: undefined }
  }
  const { from, to } = clicked
  const own = segments.slice(clicked.first, clicked.end)
  const others = new Set(
    segments.flatMap((segment) => (own.includes(segment) ? [] : (segment.entries ?? []))),
  )
  const kept = [...entries.keys()].filter((index) => !others.has(index))
  const shown = kept.map((index) => {
    const { match, ...entry } = entries[index]!
    // All the words together, which only said what the segments split.
    return match === undefined || (match.length === 1 && match[0] === whole) ? entry : { ...entry, match }
  })
  const moved = own.map((segment) => ({
    ...segment,
    entries: (segment.entries ?? []).map((index) => kept.indexOf(index)),
  }))
  return {
    entries: shown,
    split: splitOf(shown, moved, start - from, end - from),
    span: { from: from - start, to: to - start },
  }
}

/**
 * What a miss for `word` says. `asked` are the routes it was looked up in. When they share a language it is named, with
 * their names in the footer when `bound` has others for it.
 */
export const missText = (
  word: string,
  asked: ReadonlyArray<BoundRoute>,
  bound: ReadonlyArray<BoundRoute>,
): string => {
  const [source, ...others] = new Set(asked.map(({ lang }) => sourceOf(lang)))
  if (source === undefined || others.length > 0) {
    return `No entries for ${word}.`
  }
  const all = bound.filter(({ lang }) => sourceOf(lang) === source).length <= asked.length
  const names = asked.map(({ name }) => name).join(", ")
  return `No ${languageName(source)} entry for ${word}${all ? "" : ` in ${names}`}.`
}

/**
 * Why a miss may not be one: the routes it skipped because their server is paused. `review` is that server, when they
 * share one, for the link to its review.
 */
export const pausedNote = (
  paused: Array<BoundRoute>,
): { languages: string; servers: string; review: string | undefined } => {
  const urls = [...new Set(paused.map(({ url }) => url))]
  return {
    languages: paused.map(({ name }) => name).join(", "),
    servers: urls.length === 1 ? "its server" : "their servers",
    review: urls.length === 1 ? urls[0] : undefined,
  }
}

export const errorText = (error: DictError): string => {
  switch (error.kind) {
    case "no-server":
      return "No dictionary server is set up. Click the extension icon to add one."
    case "network":
      return "Could not reach the dictionary server."
    case "http":
      return "The dictionary server returned an error."
    case "bad-request":
      return "The dictionary server rejected this request."
    case "unsupported-lang":
      return "The dictionary server does not support this language."
    case "legal-changed":
      return "The dictionary server refused the lookup. Try again in a few minutes."
    default:
      return "The dictionary server sent an unexpected response."
  }
}
