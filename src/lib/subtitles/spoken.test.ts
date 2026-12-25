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
    expect([500, 1000, 1800, 1900].map((ms) => lettersSaid({ ...cue, words }, ms))).toEqual([0, 0, 3, 6])
    // Never into a word whose time has not come.
    expect([1790, 1899, 9000].map((ms) => lettersSaid({ ...cue, words }, ms))).toEqual([2, 5, 9])
  })

  it("spreads words timed as one over their time, but not over a pause after them", () => {
    const words = [
      { letters: 0, startMs: 1000 },
      { letters: 5, startMs: 1200 },
    ]
    const timed: Cue = { startMs: 1000, endMs: 4000, text: "мене є Це я", words }
    expect([1100, 1180, 1200, 1360, 3000].map((ms) => lettersSaid(timed, ms))).toEqual([2.5, 4, 5, 7, 7])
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
