import { namesRoute, parseRoute, type Route } from "../storage/routes"

/** What the page knows about its language. */
export type LookupHints = {
  /** Chosen by the user for this page: a route key, or a pair for each of its routes. */
  pinned: string | undefined
  /** Detected from the text around the word, best first. */
  detected: Array<string>
  /** The pair that last returned entries on this page. */
  lastWorked: string | undefined
  /** Whether only the pinned route may get the word, with no other server tried once it is gone. */
  strict?: boolean
}

// `de_en` is German to English. A detected `zh-Hant` is matched as `zh`.
const baseLanguage = (code: string): string => code.toLowerCase().split(/[-_]/, 1)[0] ?? ""

/**
 * Bound routes to try, in order. A pair's routes stay in the order given, so one server is the fallback of another.
 * A detected language that is bound is the only one tried, so the word goes to its servers alone.
 */
export const rankRoutes = <T extends Route>(
  bound: ReadonlyArray<T>,
  { pinned, detected, lastWorked, strict }: LookupHints,
): Array<T> => {
  const named = (key: string | undefined) =>
    key === undefined ? [] : bound.filter((route) => namesRoute(key, route))
  if (strict === true) {
    return named(pinned)
  }
  // A pinned server that is gone, like one paused or removed, leaves the word to its pair's other servers.
  const chosen = named(pinned)
  const chosenPair = chosen.length > 0 ? chosen : named(parseRoute(pinned ?? "")?.lang)
  if (chosenPair.length > 0) {
    return chosenPair
  }
  const pairs = new Set(bound.map(({ lang }) => lang))
  for (const code of pairs.size > 1 ? detected : []) {
    const matches = bound.filter(({ lang }) => baseLanguage(lang) === baseLanguage(code))
    if (matches.length > 0) {
      return matches
    }
  }
  const worked = named(lastWorked)
  return [...worked, ...bound.filter((route) => !worked.includes(route))]
}

/**
 * `open` routes to try, in order. The hints pick the languages with the `paused` routes counted in, so a word whose own
 * servers are all paused goes to none, rather than to another language's server.
 */
export const rankOpenRoutes = <T extends Route>(
  open: ReadonlyArray<T>,
  paused: ReadonlyArray<Route>,
  hints: LookupHints,
): Array<T> => {
  const pairs = new Set(rankRoutes<Route>([...open, ...paused], hints).map(({ lang }) => lang))
  return rankRoutes(open, hints).filter(({ lang }) => pairs.has(lang))
}
