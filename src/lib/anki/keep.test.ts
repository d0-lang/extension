import { describe, expect, it } from "vitest"
import type { LookupEntry } from "../dict/types"
import type { CardSeed } from "../storage"
import { keepStates } from "./keep"

const seed = (lemma: string, sentence: string | undefined, lang = "de-en"): CardSeed => ({
  id: crypto.randomUUID(),
  added: 0,
  word: lemma,
  lang,
  server: "https://dict.example",
  entries: [{ lemma } as LookupEntry],
  entry: 0,
  sentence: sentence === undefined ? undefined : { text: sentence },
  page: { url: "https://example.com", title: "" },
})

describe("keepStates", () => {
  it("tells a word kept from this sentence from one kept from another", () => {
    const seeds = [seed("Haus", "Das Haus ist alt."), seed("Baum", "Der Baum ist grün.")]
    expect(keepStates(seeds, [], "de-en", ["Haus", "Baum", "Hund"], "Das Haus ist alt.")).toEqual({
      Haus: { here: true, elsewhere: false, anki: false },
      Baum: { here: false, elsewhere: true, anki: false },
    })
  })

  it("shows a word in Anki whether or not it is kept", () => {
    const seeds = [seed("Haus", "Ein Haus.")]
    expect(keepStates(seeds, ["Haus", "Hund"], "de-en", ["Haus", "Hund"], "Das Haus ist alt.")).toEqual({
      Haus: { here: false, elsewhere: true, anki: true },
      Hund: { here: false, elsewhere: false, anki: true },
    })
  })

  it("counts a followed link's word, which has no sentence, as kept here only for another followed link", () => {
    const seeds = [seed("Haus", undefined)]
    expect(keepStates(seeds, [], "de-en", ["Haus"], undefined)).toEqual({
      Haus: { here: true, elsewhere: false, anki: false },
    })
    expect(keepStates(seeds, [], "de-en", ["Haus"], "Das Haus ist alt.")).toEqual({
      Haus: { here: false, elsewhere: true, anki: false },
    })
  })

  it("leaves out words kept in another language", () => {
    expect(keepStates([seed("Haus", "Das Haus.", "de-ru")], [], "de-en", ["Haus"], "Das Haus.")).toEqual({})
  })
})
