/** Human names for languages and language pairs, in the browser's language. */
import { orderRoutes, routeKey, type Route } from "./storage/routes"
import type { ChipNames, LanguagePair, SourceLanguage } from "./storage"

const names = new Intl.DisplayNames(undefined, { type: "language", fallback: "code" })

/** `de` → "German". */
export const languageName = (code: string): string => {
  try {
    return names.of(code) ?? code
  } catch {
    // `of` throws on a code that is not well-formed BCP 47.
    return code
  }
}

/** `de_en` → "German → English". */
export const pairName = (pair: LanguagePair): string => pair.split("_").map(languageName).join(" → ")

/** `de_en` → `de`. */
export const sourceOf = (pair: LanguagePair): string => pair.split("_", 1)[0] ?? pair

/** The word languages of `routes`, each once, in the user's language order. */
export const sourceLanguages = (
  routes: ReadonlyArray<Route>,
  order: ReadonlyArray<string>,
): Array<SourceLanguage> => [...new Set(orderRoutes(routes, order).map(({ lang }) => sourceOf(lang)))]

/**
 * Each pair in `pairs` by its source language alone, like `de` for `de_en`, since they mostly translate into the
 * same one. Pairs that share a source show the target too, like `de→en` and `de→de`.
 */
const shortNames = (pairs: ReadonlyArray<LanguagePair>): Map<LanguagePair, string> =>
  new Map(
    pairs.map((pair) => [
      pair,
      pairs.some((other) => other !== pair && sourceOf(other) === sourceOf(pair))
        ? pair.replace("_", "→")
        : sourceOf(pair),
    ]),
  )

/**
 * What the popover's footer calls each of `routes`, by route key: its pair's short name, numbered in the order of
 * `routes` when the pair is on several servers, like `ja1` and `ja2`. A name in `names` replaces it.
 */
export const chipNames = (routes: ReadonlyArray<Route>, names: ChipNames): Map<string, string> => {
  const short = shortNames([...new Set(routes.map(({ lang }) => lang))])
  return new Map(
    routes.map((route) => {
      const same = routes.filter(({ lang }) => lang === route.lang)
      const numbered = `${short.get(route.lang) ?? route.lang}${same.length > 1 ? same.indexOf(route) + 1 : ""}`
      return [routeKey(route), names[route.url]?.[route.lang] ?? numbered]
    }),
  )
}
