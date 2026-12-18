import { describe, expect, it } from "vitest"
import type { CardSeed } from "$lib/storage"
import { buildFixPrompt, buildPrompt, flatSenses, promptWords } from "./prompt"

const seed = (id: string, extra: Partial<CardSeed> = {}): CardSeed => ({
  id,
  added: 0,
  word: "Bank",
  lang: "de_en",
  server: "https://dict.example",
  entries: [
    { lemma: "Bank", pos: "NOUN", senses: [{ glosses: ["bench"] }, { glosses: ["sandbank"] }] },
    { lemma: "Bank", pos: "NOUN", senses: [{ glosses: ["bank", "money | house"] }] },
  ],
  entry: 0,
  sentence: { text: "Die Bank am Fluss war nass." },
  page: { url: "https://example.org", title: "Example" },
  ...extra,
})

describe("promptWords", () => {
  it("takes four letters of the uuid, and more when two words would share them", () => {
    expect(promptWords([seed("a1b2c3d4-0000")]).map(({ id }) => id)).toEqual(["ka1b2"])
    expect(promptWords([seed("a1b2c3d4-0000"), seed("a1b2f000-0000")]).map(({ id }) => id)).toEqual([
      "ka1b2c",
      "ka1b2f",
    ])
  })
})

describe("flatSenses", () => {
  it("numbers the senses straight through the entries", () => {
    expect(flatSenses(seed("x"))).toEqual([
      { entry: 0, sense: 0 },
      { entry: 0, sense: 1 },
      { entry: 1, sense: 0 },
    ])
  })
})

describe("buildPrompt", () => {
  it("lists each word with its sentence and every meaning, numbered across entries, with no pipe in them", () => {
    const prompt = buildPrompt(promptWords([seed("a1b2c3d4")]))
    expect(prompt).toContain('ka1b2 · German · looked up "Bank"\nSentence: Die Bank am Fluss war nass.')
    expect(prompt).toContain(
      "  Bank (noun)\n    1. bench\n    2. sandbank\n  Bank (noun)\n    3. bank; money / house",
    )
    expect(prompt).toContain("id|meanings|flag|headword|sentence|note")
  })

  it("says so for a word with no sentence", () => {
    expect(buildPrompt(promptWords([seed("a1b2c3d4", { sentence: undefined })]))).toContain("No sentence")
  })
})

describe("buildFixPrompt", () => {
  it("repeats each word with what was wrong", () => {
    const [word] = promptWords([seed("a1b2c3d4")])
    expect(buildFixPrompt([{ word: word!, why: "meaning 5 does not exist" }])).toContain(
      "    3. bank; money / house\nProblem with your last answer: meaning 5 does not exist",
    )
  })
})
