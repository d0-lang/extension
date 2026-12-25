import { describe, expect, it } from "vitest"
import type { Cue } from "./cues"
import { lettersSaid, wordAfter } from "./spoken"

const cue: Cue = { startMs: 1000, endMs: 2000, text: "Dwa lub\ntrzy" }

describe("lettersSaid", () => {
  it("spreads the letters evenly over the cue", () => {
    expect([500, 1000, 1500, 2000, 9000].map((ms) => lettersSaid(cue, ms))).toEqual([0, 0, 5, 10, 10])
  })

  it("goes by the words' own times where there are any", () => {
    const words = [
      { letters: 0, startMs: 1000 },
      { letters: 3, startMs: 1800 },
      { letters: 6, startMs: 1900 },
    ]
    expect([500, 1700, 1850, 9000].map((ms) => lettersSaid({ ...cue, words }, ms))).toEqual([0, 0, 3, 6])
  })
})

describe("wordAfter", () => {
  const parts = [
    { text: "- ", word: false },
    { text: "Dwa", word: true },
    { text: ", ", word: false },
    { text: "trzy", word: true },
    { text: "!", word: false },
  ]

  it("finds the word, or the one before a comma", () => {
    expect([0, 2, 4, 5, 9].map((letters) => wordAfter(parts, letters)?.text)).toEqual([
      "Dwa",
      "Dwa",
      "Dwa",
      "trzy",
      "trzy",
    ])
  })

  it("finds none without words", () => {
    expect(wordAfter([{ text: "♪", word: false }], 0)).toBeUndefined()
  })
})
