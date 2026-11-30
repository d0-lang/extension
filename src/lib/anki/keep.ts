/** Keeping words from the popover for Anki, on the page they were looked up on. */
import type { LookupEntry } from "../dict/types"
import { askInAnki } from "../messages"
import { addSeed, getSeeds, removeSeed, type CardSeed } from "../storage"

/**
 * Where a lemma is kept. `here` is kept from this sentence, `elsewhere` from another sentence or page, and `anki` has a
 * card in Anki already. A word can be all three.
 */
export type KeepState = { here: boolean; elsewhere: boolean; anki: boolean }

/** What the popover shows when a word is kept. `entries` are the ones on screen, `entry` the one kept. */
export type Shown = {
  word: string
  followed: boolean
  lang: string
  server: string
  entries: Array<LookupEntry>
  entry: number
}

export type Keeping = {
  /** The state of each of `lemmas` in `lang` that is kept or in Anki. Others are missing. */
  states: (lang: string, lemmas: Array<string>, followed: boolean) => Promise<Record<string, KeepState>>
  /** Keeps the entry, or lets it go when it is kept from this sentence already. */
  toggle: (shown: Shown) => Promise<void>
}

const keptLemma = (seed: CardSeed): string | undefined => seed.entries[seed.entry]?.lemma

/** Seeds of `lemma` in `lang`, split by whether they were kept from the sentence `text`. */
const keptSeeds = (
  seeds: Array<CardSeed>,
  lang: string,
  lemma: string | undefined,
  text: string | undefined,
): { here: Array<CardSeed>; elsewhere: Array<CardSeed> } => {
  const same = seeds.filter((seed) => seed.lang === lang && keptLemma(seed) === lemma)
  return {
    here: same.filter((seed) => seed.sentence?.text === text),
    elsewhere: same.filter((seed) => seed.sentence?.text !== text),
  }
}

/** The state of each of `lemmas` that is kept or in Anki, for a lookup in the sentence `text`. */
export const keepStates = (
  seeds: Array<CardSeed>,
  inAnki: Array<string>,
  lang: string,
  lemmas: Array<string>,
  text: string | undefined,
): Record<string, KeepState> =>
  Object.fromEntries(
    lemmas.flatMap((lemma): Array<[string, KeepState]> => {
      const { here, elsewhere } = keptSeeds(seeds, lang, lemma, text)
      const state = { here: here.length > 0, elsewhere: elsewhere.length > 0, anki: inAnki.includes(lemma) }
      return state.here || state.elsewhere || state.anki ? [[lemma, state]] : []
    }),
  )

/** For a lookup in `sentence`, which a followed link's card does not get. */
export const createKeeping = (sentence: { text: string; at?: number } | undefined): Keeping => ({
  states: async (lang, lemmas, followed) => {
    const [seeds, inAnki] = await Promise.all([getSeeds(), askInAnki(lemmas)])
    return keepStates(seeds, inAnki, lang, lemmas, followed ? undefined : sentence?.text)
  },
  toggle: async ({ word, followed, lang, server, entries, entry }) => {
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
      entries,
      entry,
      sentence: shownSentence,
      page: { url: location.href, title: document.title },
    })
  },
})
