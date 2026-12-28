/**
 * A route is a language pair on one server. Each is one button in the popover's footer, and one step of the fallback
 * when a word has no entries.
 */
import type { LanguagePair, ServerByLang } from "./servers"

export type Route = { lang: LanguagePair; url: string }

/** `ja_en https://…`, the form a route is kept in. Neither a pair nor a server URL has a space. */
export const routeKey = ({ lang, url }: Route): string => `${lang} ${url}`

/** Unset for a key that is not one, like a bare pair. */
export const parseRoute = (key: string): Route | undefined => {
  const [lang, url, ...rest] = key.split(" ")
  return lang && url && rest.length === 0 ? { lang, url } : undefined
}

/** Whether `key` names `route`. A bare pair, as kept before a pair could be on several servers, names each of its routes. */
export const namesRoute = (key: string, route: Route): boolean =>
  key === route.lang || key === routeKey(route)

/** `de_en` → `de`. */
export const sourceOf = (pair: LanguagePair): string => pair.split("_", 1)[0] ?? pair

/** `placed` with `route` after the last one of its pair, or else of its source language, or else at the end. */
const placeNear = <T extends Route>(placed: ReadonlyArray<T>, route: T): Array<T> => {
  const samePair = placed.findLastIndex(({ lang }) => lang === route.lang)
  const near =
    samePair === -1 ? placed.findLastIndex(({ lang }) => sourceOf(lang) === sourceOf(route.lang)) : samePair
  return near === -1 ? [...placed, route] : placed.toSpliced(near + 1, 0, route)
}

/**
 * `routes` as `order` has them. One it does not name, like a newly added one, goes next to the others of its source
 * language, or at the end when it is the first.
 */
export const orderRoutes = <T extends Route>(
  routes: ReadonlyArray<T>,
  order: ReadonlyArray<string>,
): Array<T> => {
  const named = new Set(order.flatMap((key) => routes.filter((route) => namesRoute(key, route))))
  return routes.filter((route) => !named.has(route)).reduce<Array<T>>(placeNear, [...named])
}

/** Every pair on every server, pair by pair. */
export const routesOf = (serverByLang: ServerByLang): Array<Route> =>
  Object.entries(serverByLang).flatMap(([lang, urls]) => urls.map((url) => ({ lang, url })))

/** The pairs mapped to `url`. */
export const pairsOn = (serverByLang: ServerByLang, url: string): Array<LanguagePair> =>
  Object.entries(serverByLang)
    .filter(([, urls]) => urls.includes(url))
    .map(([lang]) => lang)
