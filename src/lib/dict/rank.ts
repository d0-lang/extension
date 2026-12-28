import { namesRoute, parseRoute, sourceOf, type Route } from "../storage/routes"
import { canWrite } from "./script"

/** What the page knows about its language. */
export type LookupHints = {
  /** Chosen by the user for this page: a route key, or a pair for each of its routes. */
  pinned: string | undefined
  /** Detected from the text around the word, best first. */
  detected: Array<string>
  /** The pair that last returned entries on this page. */
  lastWorked: string | undefined
  /** Whether `pinned` was picked for an earlier word, so the other languages may get this one after it. */
  remembered?: boolean
  /** Whether only the pinned route may get the word, with no other server tried once it is gone. */
  strict?: boolean
  /** Whether the user picked `pinned` while it showed as held back in a private place, so it may get this word. */
  release?: boolean
}

// `de_en` is German to English. A detected `zh-Hant` is matched as `zh`.
const baseLanguage = (code: string): string => code.toLowerCase().split(/[-_]/, 1)[0] ?? ""

/**
 * Bound routes to try for `word`, in order. A pair's routes stay in the order given, so one server is the fallback of
 * another. A language picked for this word is the only one tried. So is a remembered pick, or else the detected
 * language, on a page in a bound language, whatever script the word is in. Unless the user picked it for this word, a
 * language with another script than the word's is left out.
 */
export const rankRoutes = <T extends Route>(
  word: string,
  bound: ReadonlyArray<T>,
  { pinned, detected, lastWorked, remembered, strict }: LookupHints,
): Array<T> => {
  const named = (routes: ReadonlyArray<T>, key: string | undefined) =>
    key === undefined ? [] : routes.filter((route) => namesRoute(key, route))
  if (strict === true) {
    return named(bound, pinned)
  }
  // A pinned server that is gone, like one paused or removed, leaves the word to its pair's other servers.
  const pick = (routes: ReadonlyArray<T>) => {
    const chosen = named(routes, pinned)
    return chosen.length > 0 ? chosen : named(routes, parseRoute(pinned ?? "")?.lang)
  }
  const picked = pick(bound)
  if (picked.length > 0 && remembered !== true) {
    return picked
  }
  const pairs = new Set(bound.map(({ lang }) => lang))
  const spokenIn = (routes: ReadonlyArray<T>) =>
    (pairs.size > 1 ? detected : [])
      .map((code) => routes.filter(({ lang }) => baseLanguage(lang) === baseLanguage(code)))
      .find((matches) => matches.length > 0)
  const written = bound.filter(({ lang }) => canWrite(sourceOf(lang), word))
  const fitting = written.length > 0 ? written : bound
  const first = pick(fitting)
  if (first.length > 0 && spokenIn(bound) !== undefined) {
    return first
  }
  const spoken = spokenIn(fitting)
  if (spoken !== undefined) {
    return spoken
  }
  const ahead = first.length > 0 ? first : named(fitting, lastWorked)
  return [...ahead, ...fitting.filter((route) => !ahead.includes(route))]
}

/**
 * `open` routes to try, in order. `paused` are the ones that may not be asked now.
 * The hints pick the languages with the `paused` routes counted in, so a word whose own servers are all paused goes to
 * none, rather than to another language's server. They also decide whether a pick stays alone, as pausing the page's own
 * language does not change which page it is.
 */
export const rankOpenRoutes = <T extends Route>(
  word: string,
  open: ReadonlyArray<T>,
  paused: ReadonlyArray<Route>,
  hints: LookupHints,
): Array<T> => {
  const ranked = rankRoutes<Route>(word, [...open, ...paused], hints)
  if (open.some((route) => namesRoute(hints.pinned ?? "", route))) {
    return ranked.flatMap((route) => open.filter((one) => one === route))
  }
  // The pick is paused or there is none, so its pair's other servers get the word.
  const pairs = new Set(ranked.map(({ lang }) => lang))
  return rankRoutes(word, open, hints).filter(({ lang }) => pairs.has(lang))
}
