/** Keeping words from the popover for Anki, on the page they were looked up on. */
import { isSameLemma } from "../dict/entries"
import type { LookupEntry } from "../dict/types"
import { askInAnki } from "../messages"
import { addSeed, getSeeds, removeSeed, type CardSeed } from "../storage"

/** Where a lemma is kept. `here` is kept from this sentence, `elsewhere` from another sentence or page. */
export type Kept = { here: boolean; elsewhere: boolean }

/** Where a lemma is kept, and whether Anki has a card for it already. A word can be all three. */
export type KeepState = Kept & { anki: boolean }

/** What the popover shows when a word is kept. `entries` are the ones on screen, `entry` the one kept. */
export type Shown = {
  word: string
  followed: boolean
  lang: string
  server: string
  /** Whether the server got the word only as the user picked it in a private place. */
  released?: boolean
  entries: Array<LookupEntry>
  entry: number
}

export type Keeping = {
  /** Where each of `lemmas` in `lang` is kept. Those not kept are missing. */
  kept: (lang: string, lemmas: Array<string>, followed: boolean) => Promise<Record<string, Kept>>
  /**
   * Which of `lemmas` Anki has a card for. Apart from `kept`, as it can take seconds: Windows retries a refused
   * connection while Anki is closed.
   */
  inAnki: (lemmas: Array<string>) => Promise<Array<string>>
  /** Keeps the entry, or lets it go when it is kept from this sentence already. */
  toggle: (shown: Shown) => Promise<void>
}

const keptLemma = (seed: CardSeed): string | undefined => seed.entries[seed.entry]?.lemma

/**
 * Those of `seeds` kept as `lemma`, else those that are the same word but for its forms. None when these are several
 * words, like both Polish `stać` for a lemma without forms: letting one go must not take the other with it.
 */
const seedsOf = (seeds: Array<CardSeed>, lemma: string): Array<CardSeed> => {
  const exact = seeds.filter((seed) => keptLemma(seed) === lemma)
  if (exact.length > 0) {
    return exact
  }
  const same = seeds.filter((seed) => isSameLemma(keptLemma(seed) ?? "", lemma))
  return new Set(same.map(keptLemma)).size === 1 ? same : []
}

/** Seeds of `lemma` in `lang`, split by whether they were kept from the sentence `text`. */
const keptSeeds = (
  seeds: Array<CardSeed>,
  lang: string,
  lemma: string | undefined,
  text: string | undefined,
): { here: Array<CardSeed>; elsewhere: Array<CardSeed> } => {
  if (lemma === undefined) {
    return { here: [], elsewhere: [] }
  }
  const own = seeds.filter((seed) => seed.lang === lang)
  return {
    here: seedsOf(
      own.filter((seed) => seed.sentence?.text === text),
      lemma,
    ),
    elsewhere: seedsOf(
      own.filter((seed) => seed.sentence?.text !== text),
      lemma,
    ),
  }
}

/** Where each of `lemmas` that is kept is kept, for a lookup in the sentence `text`. */
export const keptStates = (
  seeds: Array<CardSeed>,
  lang: string,
  lemmas: Array<string>,
  text: string | undefined,
): Record<string, Kept> =>
  Object.fromEntries(
    lemmas.flatMap((lemma): Array<[string, Kept]> => {
      const { here, elsewhere } = keptSeeds(seeds, lang, lemma, text)
      const state = { here: here.length > 0, elsewhere: elsewhere.length > 0 }
      return state.here || state.elsewhere ? [[lemma, state]] : []
    }),
  )

/** The state of `lemma`, from `keptStates` and the lemmas in Anki. None when it is neither kept nor in Anki. */
export const keepState = (
  kept: Record<string, Kept>,
  inAnki: Array<string>,
  lemma: string,
): KeepState | undefined => {
  const where = Object.hasOwn(kept, lemma) ? kept[lemma] : undefined
  const anki = inAnki.includes(lemma)
  if (where === undefined && !anki) {
    return undefined
  }
  return { here: where?.here ?? false, elsewhere: where?.elsewhere ?? false, anki }
}

/** An incognito window's page stays out of what is stored, which outlives the window. */
const keptPage = (): CardSeed["page"] =>
  browser.extension.inIncognitoContext
    ? { url: "", title: "" }
    : { url: location.href, title: document.title }

/** For a lookup in `sentence`, which a followed link's card does not get. */
export const createKeeping = (sentence: { text: string; at?: number } | undefined): Keeping => ({
  kept: async (lang, lemmas, followed) =>
    keptStates(await getSeeds(), lang, lemmas, followed ? undefined : sentence?.text),
  inAnki: askInAnki,
  toggle: async ({ word, followed, lang, server, released, entries, entry }) => {
    const shownSentence = followed ? undefined : sentence
    const { here } = keptSeeds(await getSeeds(), lang, entries[entry]?.lemma, shownSentence?.text)
    if (here.length > 0) {
      await Promise.all(here.map((seed) => removeSeed(seed.id)))
      return
    }
    await addSeed({
      id: crypto.randomUUID(),
      added: Date.now(),
      word,
      lang,
      server,
      ...(released === true ? { released } : {}),
      entries,
      entry,
      sentence: shownSentence,
      page: keptPage(),
    })
  },
})
