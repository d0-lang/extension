/** Anki: whether cards can be added, where AnkiConnect is and its API key, and each language's deck. */
import { DEFAULT_ANKI_URL, type AnkiTarget } from "../anki/connect"
import { languageName } from "../languages"

/** A word's own language, like `de` for `de_en`. Decks go by it, whatever language the meanings are in. */
export type SourceLanguage = string

/** The deck each language's cards go to. Languages the user never picked one for are missing. */
export type AnkiDecks = Record<SourceLanguage, string>

export const ANKI_KEYS = ["ankiEnabled", "ankiUrl", "ankiKey", "ankiDecks"]

const empty = {
  ankiEnabled: false,
  ankiDecks: {} as AnkiDecks,
}

export const getAnkiEnabled = async (): Promise<boolean> => {
  const { ankiEnabled } = await browser.storage.local.get("ankiEnabled")
  return typeof ankiEnabled === "boolean" ? ankiEnabled : empty.ankiEnabled
}

export const setAnkiEnabled = async (ankiEnabled: boolean): Promise<void> => {
  await browser.storage.local.set({ ankiEnabled })
}

/** Where AnkiConnect is, with the API key to send if the user set one in the add-on. */
export const getAnkiTarget = async (): Promise<AnkiTarget> => {
  const { ankiUrl, ankiKey } = await browser.storage.local.get(["ankiUrl", "ankiKey"])
  return {
    url: typeof ankiUrl === "string" && ankiUrl !== "" ? ankiUrl : DEFAULT_ANKI_URL,
    key: typeof ankiKey === "string" && ankiKey !== "" ? ankiKey : undefined,
  }
}

/**
 * Unset goes back to the add-on's default address. Drops the API key, which belongs to the AnkiConnect it was
 * entered for, so another one is never sent it.
 */
export const setAnkiUrl = async (ankiUrl: string | undefined): Promise<void> => {
  // The key goes first, so a read in between gets the old address without it, never the new one with it.
  await browser.storage.local.remove(ankiUrl === undefined ? ["ankiKey", "ankiUrl"] : "ankiKey")
  if (ankiUrl !== undefined) {
    await browser.storage.local.set({ ankiUrl })
  }
}

export const setAnkiKey = async (ankiKey: string | undefined): Promise<void> => {
  await (ankiKey === undefined
    ? browser.storage.local.remove("ankiKey")
    : browser.storage.local.set({ ankiKey }))
}

const isAnkiDecks = (value: unknown): value is AnkiDecks =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every((deck) => typeof deck === "string")

export const getAnkiDecks = async (): Promise<AnkiDecks> => {
  const { ankiDecks } = await browser.storage.local.get("ankiDecks")
  return isAnkiDecks(ankiDecks) ? ankiDecks : empty.ankiDecks
}

export const setAnkiDeck = async (language: SourceLanguage, deck: string): Promise<void> => {
  await browser.storage.local.set({ ankiDecks: { ...(await getAnkiDecks()), [language]: deck } })
}

/** The deck a language's cards go to until the user picks one, like `DaDict::German`. */
export const defaultDeck = (language: SourceLanguage): string => `DaDict::${languageName(language)}`

/** The deck `language`'s cards go to, the default one until the user picks one. */
export const deckFor = (decks: AnkiDecks, language: SourceLanguage): string =>
  Object.hasOwn(decks, language) ? decks[language]! : defaultDeck(language)
