import { describe, expect, it } from "vitest"
import { reportDetails } from "./report"

const ask = {
  looked: "fing",
  from: "fangen",
  word: "anfangen",
  found: false,
  href: "https://dict.example/report?word=fing",
  host: "dict.example",
}

describe("reportDetails", () => {
  it("lists the word looked up, its sentence, the dictionary's word, the AI's, and its meaning", () => {
    expect(
      reportDetails({ ...ask, sentence: "Gestern fing er mit dem Training an.", meaning: "to begin" }),
    ).toBe(
      [
        "Looked up: fing",
        "Sentence: Gestern fing er mit dem Training an.",
        "The dictionary gave: fangen",
        "The word here is: anfangen (missing from the dictionary)",
        "Meaning: to begin",
      ].join("\n"),
    )
  })

  it("leaves out what the card lacks", () => {
    expect(reportDetails({ ...ask, found: true })).toBe(
      "Looked up: fing\nThe dictionary gave: fangen\nThe word here is: anfangen",
    )
  })
})
