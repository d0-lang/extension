import { describe, expect, it } from "vitest"
import type { CardDraft, CardSeed } from "$lib/storage"
import { cardNotes } from "./notes"

const seed = (extra: Partial<CardSeed> = {}): CardSeed => ({
  id: "1",
  added: 0,
  word: "fing",
  lang: "de_en",
  server: "https://dict.example",
  entries: [
    { lemma: "fangen", pos: "VERB", senses: [{ glosses: ["to catch"] }] },
    { lemma: "Fang", pos: "NOUN", senses: [{ glosses: ["catch, haul"] }] },
  ],
  entry: 0,
  sentence: { text: "Er fing an." },
  page: { url: "https://example.org", title: "Example" },
  ...extra,
})

const texts = (kept: CardSeed, draft: CardDraft, others: Array<CardSeed> = [], inAnki = {}) =>
  cardNotes(kept, draft, others, inAnki).map(({ text }) => text)

describe("cardNotes", () => {
  it("says the AI changed the word, and whether the dictionary has it", () => {
    const draft: CardDraft = {
      entry: 0,
      senses: [],
      own: { text: "to begin", picked: true },
      word: "anfangen",
      ai: { flag: "own", from: "fangen", found: false },
    }
    expect(texts(seed(), draft)).toEqual([
      "The AI changed the word from fangen to anfangen.",
      "The AI wrote this meaning. The dictionary has nothing for anfangen.",
    ])
  })

  it("says nothing of the change once the user picks the kept word's meaning instead", () => {
    const draft: CardDraft = {
      entry: 0,
      senses: [0],
      own: { text: "to begin", picked: false },
      word: "anfangen",
      ai: { flag: "own", from: "fangen" },
    }
    expect(texts(seed(), draft)).toEqual([])
  })

  it("names the entry the AI picked over the one kept, and why it is unsure", () => {
    expect(
      texts(seed(), { entry: 1, senses: [0], ai: { flag: "unsure", note: "could be a verb", entry: 1 } }),
    ).toEqual(["The AI is unsure: could be a verb", "You kept fangen (verb). The AI picked Fang (noun)."])
  })

  it("does not name an entry the user moved to as the AI's pick", () => {
    expect(texts(seed(), { entry: 1, senses: [0], ai: { flag: "ok", entry: 0 } })).toEqual([])
  })

  it("warns of the same word kept twice, and of one Anki has", () => {
    const draft: CardDraft = { entry: 0, senses: [0], ai: { flag: "ok" } }
    const twin = seed({ id: "2", draft })
    expect(texts(seed(), draft, [twin], { fangen: true })).toEqual([
      "Also kept from another sentence. Both become cards.",
      "Anki already has a card for fangen.",
    ])
  })
})
