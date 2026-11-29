/** The languages a subtitle file can be said to be in. */
import { boundLanguages } from "$lib/dict"
import { languageName, sourceLanguages } from "$lib/languages"
import { getLanguageOrder } from "$lib/storage"

const named = new Intl.DisplayNames("en", { type: "language", fallback: "none" })
const LETTERS = [..."abcdefghijklmnopqrstuvwxyz"]

/** Every two-letter language code the browser has a name for, without the old codes that stand for a newer one. */
export const allLanguages = (): Array<string> =>
  LETTERS.flatMap((first) => LETTERS.map((second) => first + second)).filter(
    (code) => named.of(code) !== undefined && Intl.getCanonicalLocales(code)[0] === code,
  )

/** The word languages the user's dictionaries cover, in the user's order. */
export const dictionaryLanguages = async (): Promise<Array<string>> => {
  const [bound, order] = await Promise.all([
    boundLanguages().unwrapOr({ languages: [], paused: [] }),
    getLanguageOrder(),
  ])
  return sourceLanguages([...bound.languages, ...bound.paused], order)
}

/**
 * The languages whose name or code has `query` in it, `first` ahead of the rest, which go by name. `rest` are the
 * others to choose among. Of codes with one name, like Akan's two, the rest have one.
 */
export const matchingLanguages = (
  query: string,
  first: ReadonlyArray<string>,
  rest: ReadonlyArray<string>,
): { first: Array<string>; rest: Array<string> } => {
  const needle = query.trim().toLocaleLowerCase()
  const matches = (code: string) =>
    [languageName(code), code].some((text) => text.toLocaleLowerCase().includes(needle))
  const others = new Map(
    rest.filter((code) => !first.includes(code) && matches(code)).map((code) => [languageName(code), code]),
  )
  return {
    first: first.filter(matches),
    rest: [...others].toSorted(([a], [b]) => a.localeCompare(b)).map(([, code]) => code),
  }
}
