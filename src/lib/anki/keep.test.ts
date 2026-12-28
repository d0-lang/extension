import { afterEach, describe, expect, it, vi } from "vitest"
import type { LookupEntry } from "../dict/types"
import type { CardSeed } from "../storage"
import { createKeeping, keepState, keptStates } from "./keep"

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

describe("keptStates", () => {
  it("tells a word kept from this sentence from one kept from another", () => {
    const seeds = [seed("Haus", "Das Haus ist alt."), seed("Baum", "Der Baum ist grün.")]
    expect(keptStates(seeds, "de-en", ["Haus", "Baum", "Hund"], "Das Haus ist alt.")).toEqual({
      Haus: { here: true, elsewhere: false },
      Baum: { here: false, elsewhere: true },
    })
  })

  it("counts a followed link's word, which has no sentence, as kept here only for another followed link", () => {
    const seeds = [seed("Haus", undefined)]
    expect(keptStates(seeds, "de-en", ["Haus"], undefined)).toEqual({
      Haus: { here: true, elsewhere: false },
    })
    expect(keptStates(seeds, "de-en", ["Haus"], "Das Haus ist alt.")).toEqual({
      Haus: { here: false, elsewhere: true },
    })
  })

  it("counts a word kept before the server showed its forms, but not one with other forms", () => {
    const seeds = [seed("brać", "Biorę to."), seed("stać (stoję, stoisz)", "Stoję.")]
    expect(
      keptStates(seeds, "de-en", ["brać (biorę, bierzesz)", "stać (stanę, staniesz)"], "Biorę to."),
    ).toEqual({
      "brać (biorę, bierzesz)": { here: true, elsewhere: false },
    })
  })

  it("takes the word kept with the same forms before one without, and none of several", () => {
    const stand = seed("stać (stoję, stoisz)", "Stoję.")
    const become = seed("stać (stanę, staniesz)", "Stoję.")
    const states = (seeds: Array<CardSeed>, lemma: string) => keptStates(seeds, "de-en", [lemma], "Stoję.")
    expect(states([stand, become], "stać")).toEqual({})
    expect(states([stand], "stać")).toEqual({ stać: { here: true, elsewhere: false } })
  })

  it("leaves out words kept in another language", () => {
    expect(keptStates([seed("Haus", "Das Haus.", "de-ru")], "de-en", ["Haus"], "Das Haus.")).toEqual({})
  })
})

describe("keepState", () => {
  it("shows a word in Anki whether or not it is kept", () => {
    const kept = { Haus: { here: false, elsewhere: true } }
    expect(keepState(kept, ["Haus", "Hund"], "Haus")).toEqual({ here: false, elsewhere: true, anki: true })
    expect(keepState(kept, ["Haus", "Hund"], "Hund")).toEqual({ here: false, elsewhere: false, anki: true })
  })

  it("has none for a word neither kept nor in Anki", () => {
    expect(keepState({}, [], "Haus")).toBeUndefined()
  })
})

describe("createKeeping", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("stores the page's address and title, but not from an incognito window", async () => {
    vi.stubGlobal("location", { href: "https://example.com/a" })
    vi.stubGlobal("document", { title: "A page" })
    const keptFrom = async (inIncognitoContext: boolean) => {
      const stored: Record<string, unknown> = {}
      vi.stubGlobal("browser", {
        extension: { inIncognitoContext },
        storage: {
          local: { get: async () => ({}), set: async (values: object) => void Object.assign(stored, values) },
        },
      })
      await createKeeping({ text: "Das Haus." }).toggle({
        word: "Haus",
        followed: false,
        lang: "de_en",
        server: "https://dict.example",
        released: true,
        entries: [{ lemma: "Haus" } as LookupEntry],
        entry: 0,
      })
      return Object.values(stored)[0]
    }
    expect(await keptFrom(false)).toMatchObject({
      released: true,
      page: { url: "https://example.com/a", title: "A page" },
    })
    expect(await keptFrom(true)).toMatchObject({ page: { url: "", title: "" } })
  })
})
