/** The bound languages in the order the popover's footer shows them. */
import { boundLanguages, type BoundRoute } from "$lib/dict"
import { getLanguageOrder, orderRoutes } from "$lib/storage"

/** Storage keys that change the languages, their order, or their names. */
export const LANGUAGE_KEYS = ["servers", "serverByLang", "serverIssues", "languageOrder", "chipNames"]

/** Every bound route in order, with the paused ones in their place, and the keys of the paused ones. */
export const orderedLanguages = async (): Promise<{ order: Array<BoundRoute>; paused: Array<string> }> => {
  const [bound, stored] = await Promise.all([
    boundLanguages().unwrapOr({ languages: [], paused: [] }),
    getLanguageOrder(),
  ])
  return {
    order: orderRoutes([...bound.languages, ...bound.paused], stored),
    paused: bound.paused.map(({ key }) => key),
  }
}
