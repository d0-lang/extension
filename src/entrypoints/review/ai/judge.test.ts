import { describe, expect, it } from "vitest"
import type { CardSeed } from "$lib/storage"
import type { AnswerLine } from "./answer"
import { judge, sameWords } from "./judge"

const seed = (extra: Partial<CardSeed> = {}): CardSeed => ({
  id: "1",
  added: 0,
  word: "fing",
  lang: "de_en",
  server: "https://dict.example",
  entries: [
    { lemma: "fangen", pos: "VERB", senses: [{ glosses: ["to catch"] }, { glosses: ["to trap"] }] },
    { lemma: "Fang", pos: "NOUN", senses: [{ glosses: ["catch, haul"] }] },
  ],
  entry: 0,
  sentence: { text: "Er fing gestern wieder mit dem Training an." },
  page: { url: "https://example.org", title: "Example" },
  ...extra,
})

const line = (extra: Partial<AnswerLine>): AnswerLine => ({
  id: "k1",
  meanings: "",
  flag: "ok",
  headword: "",
  sentence: "Er **fing** gestern wieder mit dem Training **an**.",
  note: "",
  ...extra,
})

describe("sameWords", () => {
  it("takes the original's words cut with …, ignoring case and spacing", () => {
    expect(
      sameWords("…gestern  wieder mit dem **Training** an…", "Er fing gestern wieder mit dem Training an."),
    ).toBe(true)
    expect(sameWords("Er **fing** … **an**.", "Er fing gestern wieder mit dem Training an.")).toBe(true)
  })

  it("turns away a piece that cuts inside a word, except in a script written without spaces", () => {
    expect(sameWords("**likes** it", "She dislikes it.")).toBe(false)
    expect(sameWords("She **dislikes** it", "She dislikes it.")).toBe(true)
    expect(sameWords("**本**を読んだ", "昨日本を読んだ。")).toBe(true)
  })

  it("takes a slash for the pipe the prompt showed as one", () => {
    expect(sameWords("Die **Bank** / das Geld.", "Die Bank | das Geld.")).toBe(true)
  })

  it("turns away a changed word or a changed order", () => {
    expect(sameWords("Er **fing** gestern mit Training an.", "Er fing gestern mit dem Training an.")).toBe(
      false,
    )
    expect(sameWords("Training … Er fing", "Er fing gestern mit dem Training an.")).toBe(false)
  })
})

describe("judge", () => {
  it("makes a card of the picked meanings, with the AI's sentence", () => {
    expect(judge(seed(), line({ meanings: "2" }))).toEqual({
      kind: "card",
      draft: {
        entry: 0,
        senses: [1],
        sentence: "Er **fing** gestern wieder mit dem Training **an**.",
        ai: { flag: "ok", entry: 0 },
      },
    })
  })

  it("puts meanings of another entry under also, for a pun", () => {
    const judged = judge(seed(), line({ meanings: "3 1" }))
    expect(judged).toMatchObject({ kind: "card", draft: { entry: 1, senses: [0], also: { "0": [0] } } })
  })

  it("keeps the note of an unsure pick", () => {
    expect(judge(seed(), line({ meanings: "1", flag: "unsure", note: "could be literal" }))).toMatchObject({
      draft: { ai: { flag: "unsure", note: "could be literal" } },
    })
  })

  it("takes a meaning the AI wrote on the word it named, to be looked up", () => {
    expect(judge(seed(), line({ flag: "own", headword: "anfangen", note: "to begin" }))).toEqual({
      kind: "card",
      headword: "anfangen",
      draft: {
        entry: 0,
        senses: [],
        own: { text: "to begin", picked: true },
        word: "anfangen",
        sentence: "Er **fing** gestern wieder mit dem Training **an**.",
        ai: { flag: "own", from: "fangen" },
      },
    })
  })

  it("uses the entry with the forms the AI names, else the kept one", () => {
    const entry = (lemma: string) => ({ lemma, pos: "VERB" as const, senses: [{ glosses: ["to"] }] })
    const named = (lemmas: Array<string>, kept: number, headword: string) =>
      judge(
        seed({ entries: lemmas.map(entry), entry: kept }),
        line({ flag: "own", headword, note: "to cost" }),
      )
    const both = ["stać (stoję, stoisz)", "stać (stanę, staniesz)"]
    expect(named(["stać", both[1]!], 0, both[1]!)).toMatchObject({ draft: { entry: 1 } })
    expect(named(both, 1, "stać")).toMatchObject({ draft: { entry: 1 } })
  })

  it("uses the word's own entry when the AI names one it has", () => {
    expect(judge(seed(), line({ flag: "own", headword: "Fang", note: "a haul" }))).toMatchObject({
      kind: "card",
      draft: { entry: 1, senses: [], own: { text: "a haul", picked: true } },
    })
  })

  it("leaves a word the AI skips", () => {
    expect(judge(seed(), line({ flag: "skip", note: "a name" }))).toEqual({ kind: "skip", note: "a name" })
  })

  it("names what is wrong with a line", () => {
    const short = (answer: AnswerLine | undefined) => {
      const judged = judge(seed(), answer)
      return judged.kind === "problem" ? judged.short : judged.kind
    }
    expect(short(undefined)).toBe("no answer")
    expect(short(line({ flag: "o", sentence: "" }))).toBe("line cut off")
    expect(short(line({ meanings: "4" }))).toBe("no meaning 4")
    expect(short(line({ meanings: "" }))).toBe("no meaning picked")
    expect(short(line({ flag: "own", note: "" }))).toBe("no meaning written")
    expect(short(line({ meanings: "1", sentence: "Er fing an." }))).toBe("nothing bold")
    expect(short(line({ meanings: "1", sentence: "Er **fing** heute an." }))).toBe("changed the sentence")
    expect(short(line({ meanings: "1", sentence: "" }))).toBe("no sentence")
  })

  it("needs no sentence for a word without one", () => {
    expect(judge(seed({ sentence: undefined }), line({ meanings: "1", sentence: "" }))).toMatchObject({
      kind: "card",
      draft: { entry: 0, senses: [0] },
    })
  })
})
