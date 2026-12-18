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
    ).toEqual([
      { label: "Looked up", value: "fing" },
      { label: "Sentence", value: "Gestern fing er mit dem Training an." },
      { label: "The dictionary gave", value: "fangen" },
      { label: "The word here is, missing from the dictionary", value: "anfangen" },
      { label: "Meaning", value: "to begin" },
    ])
  })

  it("leaves out what the card lacks", () => {
    expect(reportDetails({ ...ask, found: true }).map(({ label }) => label)).toEqual([
      "Looked up",
      "The dictionary gave",
      "The word here is",
    ])
  })
})
