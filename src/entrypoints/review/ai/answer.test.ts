import { describe, expect, it } from "vitest"
import { readAnswer } from "./answer"

describe("readAnswer", () => {
  it("reads the lines under the header inside a code block, around chat text", () => {
    const answer = readAnswer(
      "Here you go:\n\n```\nid|meanings|flag|headword|sentence|note\nk1|2|ok||Die **Bank** am Fluss.|\nk2||own|anfangen|Er **fing** … **an**.|to begin\n```\nAnything else?",
    )!
    expect([...answer.keys()]).toEqual(["k1", "k2"])
    expect(answer.get("k1")).toEqual({
      id: "k1",
      meanings: "2",
      flag: "ok",
      headword: "",
      sentence: "Die **Bank** am Fluss.",
      note: "",
    })
    expect(answer.get("k2")?.headword).toBe("anfangen")
  })

  it("reads a Markdown table, and the tabs a table copied out of a chat becomes", () => {
    const table = readAnswer(
      "| id | meanings | flag | headword | sentence | note |\n|---|---|---|---|---|---|\n| k1 | 1 | ok | | **a** | |",
    )!
    expect(table.get("k1")).toMatchObject({ meanings: "1", flag: "ok", sentence: "**a**", note: "" })
    const tabs = readAnswer("id\tmeanings\tflag\theadword\tsentence\tnote\nk1\t1\tunsure\t\t**a**\tmaybe")!
    expect(tabs.get("k1")).toMatchObject({ flag: "unsure", note: "maybe" })
    // A table of tabs keeps a pipe in a cell as text.
    const piped = readAnswer(
      "id\tmeanings\tflag\theadword\tsentence\tnote\nk1\t1\tunsure\t\t**a**\tbench | seat",
    )!
    expect(piped.get("k1")).toMatchObject({ id: "k1", note: "bench | seat" })
  })

  it("goes by the header's names, and joins a pipe the AI put in the last column back into it", () => {
    const answer = readAnswer("id|flag|meanings|note\nk1|unsure|3|bench | or bank")!
    expect(answer.get("k1")).toMatchObject({
      meanings: "3",
      flag: "unsure",
      note: "bench | or bank",
      sentence: "",
    })
  })

  it("keeps a line cut off, for the judging to name, and the first of two lines for one id", () => {
    const answer = readAnswer(
      "id|meanings|flag|headword|sentence|note\nk1|1|ok||**a**|\nk1|2|ok||**b**|\nk2|1|o",
    )!
    expect(answer.get("k1")?.meanings).toBe("1")
    expect(answer.get("k2")).toMatchObject({ meanings: "1", flag: "o", sentence: "" })
  })

  it("is unset without a header", () => {
    expect(readAnswer("Sorry, I can't help with that.")).toBeUndefined()
  })
})
