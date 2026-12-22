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

/** The API key, stored with the address it was entered for. */
type StoredKey = { url: string; key: string }

const isStoredKey = (value: unknown): value is StoredKey =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as StoredKey).url === "string" &&
  typeof (value as StoredKey).key === "string"

/** The key for `url`. One entered for another address is never sent. */
const keyFor = (stored: unknown, url: string): string | undefined => {
  // A bare key is from before the address could be changed, so it was entered for the default one.
  const bound = typeof stored === "string" ? { url: DEFAULT_ANKI_URL, key: stored } : stored
  return isStoredKey(bound) && bound.url === url && bound.key !== "" ? bound.key : undefined
}

/** Where AnkiConnect is, with the API key to send if the user set one in the add-on. */
export const getAnkiTarget = async (): Promise<AnkiTarget> => {
  const { ankiUrl, ankiKey } = await browser.storage.local.get(["ankiUrl", "ankiKey"])
  const url = typeof ankiUrl === "string" && ankiUrl !== "" ? ankiUrl : DEFAULT_ANKI_URL
  return { url, key: keyFor(ankiKey, url) }
}

/** Unset goes back to the add-on's default address. */
export const setAnkiUrl = async (ankiUrl: string | undefined): Promise<void> => {
  await (ankiUrl === undefined
    ? browser.storage.local.remove("ankiUrl")
    : browser.storage.local.set({ ankiUrl }))
}

/** Stores `key` for the AnkiConnect at `url`. Unset removes it. */
export const setAnkiKey = async (url: string, key: string | undefined): Promise<void> => {
  await (key === undefined
    ? browser.storage.local.remove("ankiKey")
    : browser.storage.local.set({ ankiKey: { url, key } satisfies StoredKey }))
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

/** Back to the default deck. Cards already in the picked one stay there. */
export const removeAnkiDeck = async (language: SourceLanguage): Promise<void> => {
  const { [language]: _old, ...ankiDecks } = await getAnkiDecks()
  await browser.storage.local.set({ ankiDecks })
}

/** What every default deck is a subdeck of. */
export const DECK_ROOT = "DaDict"

/** The deck a language's cards go to until the user picks one, like `DaDict::German`. */
export const defaultDeck = (language: SourceLanguage): string => `${DECK_ROOT}::${languageName(language)}`

/** The deck `language`'s cards go to, the default one until the user picks one. */
export const deckFor = (decks: AnkiDecks, language: SourceLanguage): string =>
  Object.hasOwn(decks, language) ? decks[language]! : defaultDeck(language)
