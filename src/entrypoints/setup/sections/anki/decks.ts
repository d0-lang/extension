/** How the settings list each language's deck. */
import { deckFor, defaultDeck, type AnkiDecks, type SourceLanguage } from "$lib/storage"

/** Up to this many languages each get a row. With more, only the ones with a deck of the user's own do. */
export const MAX_ROWS = 3

/** `own` get a row each. `rest` go to their default decks, which one row says for all of them. */
export const splitDecks = (
  languages: ReadonlyArray<SourceLanguage>,
  decks: AnkiDecks,
  /** Languages the user is picking a deck for, which keep a row while it is still the default one. */
  picking: ReadonlyArray<SourceLanguage>,
): { own: Array<SourceLanguage>; rest: Array<SourceLanguage> } => {
  const hasRow = (language: SourceLanguage) =>
    languages.length <= MAX_ROWS ||
    picking.includes(language) ||
    deckFor(decks, language) !== defaultDeck(language)
  return {
    own: languages.filter(hasRow),
    rest: languages.filter((language) => !hasRow(language)),
  }
}

/** The default decks of `languages`, the first two by name. */
export const defaultDecksText = (languages: ReadonlyArray<SourceLanguage>): string => {
  const [first = "", second, ...more] = languages.map(defaultDeck)
  return second === undefined
    ? first
    : more.length === 0
      ? `${first} and ${second}`
      : `${first}, ${second} and ${more.length} more`
}
