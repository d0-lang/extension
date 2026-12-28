/**
 * Words kept from the popover to become Anki cards. Each is its own key, so the popover adding one and the review page
 * removing another never overwrite each other.
 */
import type { LookupEntry } from "../dict/types"
import type { LanguagePair } from "./servers"

/** What the card gets, as picked and edited on the review page. */
export type CardDraft = {
  /** Which of the seed's entries becomes the card. */
  entry: number
  /** Which of its senses, by index, in order. */
  senses: Array<number>
  /** A sense's text as edited, by its index. Others keep the server's glosses. */
  glosses?: Record<string, string>
  /** The sentence as edited, with `**` around the parts in bold. */
  sentence?: string
  /** Senses picked from other entries too, by entry index, for a card on more than one headword, like a pun. */
  also?: Record<string, Array<number>>
  /** A meaning written in place of the dictionary's, and whether the card gets it. */
  own?: { text: string; picked: boolean }
  /** The card's word when it is no entry's lemma, like an idiom the AI named. */
  word?: string
  /** What the AI said about the word. The AI review shows the words that have it. */
  ai?: AiNote
}

/**
 * The AI's answer for a word. `unsure` and `own` carry its `note`. `from` is the lemma looked up when the AI named
 * another word, and `found` whether the dictionary has that one too. `entry` is the entry the AI picked, which the
 * user may change.
 */
export type AiNote = {
  flag: "ok" | "unsure" | "own"
  note?: string
  from?: string
  found?: boolean
  entry?: number
}

/**
 * What the popover had when the word was kept: what a card is made from. `entries` are the ones shown, and `entry`
 * the one kept. `draft` is unset until the meanings are picked.
 */
export type CardSeed = {
  id: string
  /** When it was kept, in ms since the epoch. */
  added: number
  /** The word as looked up, which a followed link replaces. */
  word: string
  lang: LanguagePair
  /** The server that answered, whose own host may serve the audio. */
  server: string
  /** Set when that server got this word only as the user picked it in a private place, so it gets no other for it. */
  released?: boolean
  entries: Array<LookupEntry>
  entry: number
  /** The sentence the word was looked up in, and which copy of it. Unset for a followed link. */
  sentence?: { text: string; at?: number }
  /** Both empty for one kept in an incognito window. */
  page: { url: string; title: string }
  draft?: CardDraft
}

const PREFIX = "card:"

const seedKey = (id: string) => `${PREFIX}${id}`

/** Whether a storage key is a kept word's. */
export const isSeedKey = (key: string): boolean => key.startsWith(PREFIX)

const isSeed = (value: unknown): value is CardSeed =>
  typeof (value as CardSeed | undefined)?.id === "string" &&
  typeof (value as CardSeed).word === "string" &&
  typeof (value as CardSeed).lang === "string" &&
  typeof (value as CardSeed).server === "string" &&
  Array.isArray((value as CardSeed).entries) &&
  typeof (value as CardSeed).entry === "number" &&
  typeof (value as CardSeed).page?.url === "string" &&
  typeof (value as CardSeed).page.title === "string" &&
  ((value as CardSeed).sentence === undefined || typeof (value as CardSeed).sentence?.text === "string")

const isRecordOf = (value: unknown, item: (value: unknown) => boolean): boolean =>
  typeof value === "object" && value !== null && !Array.isArray(value) && Object.values(value).every(item)

const isNumbers = (value: unknown): boolean =>
  Array.isArray(value) && value.every((item) => typeof item === "number")

const isAiNote = (value: unknown): value is AiNote =>
  ["ok", "unsure", "own"].includes((value as AiNote | undefined)?.flag as string) &&
  ["string", "undefined"].includes(typeof (value as AiNote).note) &&
  ["string", "undefined"].includes(typeof (value as AiNote).from) &&
  ["boolean", "undefined"].includes(typeof (value as AiNote).found) &&
  ["number", "undefined"].includes(typeof (value as AiNote).entry)

const isDraft = (value: unknown): value is CardDraft => {
  const draft = value as CardDraft | undefined
  return (
    typeof draft?.entry === "number" &&
    isNumbers(draft.senses) &&
    ["string", "undefined"].includes(typeof draft.sentence) &&
    ["string", "undefined"].includes(typeof draft.word) &&
    (draft.glosses === undefined || isRecordOf(draft.glosses, (gloss) => typeof gloss === "string")) &&
    (draft.also === undefined || isRecordOf(draft.also, isNumbers)) &&
    (draft.own === undefined ||
      (typeof draft.own === "object" &&
        draft.own !== null &&
        typeof draft.own.text === "string" &&
        typeof draft.own.picked === "boolean")) &&
    (draft.ai === undefined || isAiNote(draft.ai))
  )
}

/** Every kept word, oldest first. A malformed draft is dropped, not the word. */
export const getSeeds = async (): Promise<Array<CardSeed>> => {
  const all = await browser.storage.local.get(null)
  return Object.entries(all)
    .filter(([key, value]) => isSeedKey(key) && isSeed(value))
    .map(([, value]) => value as CardSeed)
    .map((seed) => (seed.draft === undefined || isDraft(seed.draft) ? seed : { ...seed, draft: undefined }))
    .sort((a, b) => a.added - b.added)
}

/** Stores `seed`, replacing the one with its id. */
export const addSeed = async (seed: CardSeed): Promise<void> => {
  await browser.storage.local.set({ [seedKey(seed.id)]: seed })
}

export const removeSeed = async (id: string): Promise<void> => {
  await browser.storage.local.remove(seedKey(id))
}
