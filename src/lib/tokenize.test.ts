import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { segmentsOf, tokensAt } from "./tokenize"

/** Like Firefox's segmenter, which leaves `isWordLike` false on `あれ` in `あれ、` and on `行く` in `行く？`. */
class NoWordLikeSegmenter extends Intl.Segmenter {
  override segment(input: string): Intl.Segments {
    const segments = super.segment(input)
    const strip = <Segment extends Intl.SegmentData | undefined>(segment: Segment): Segment =>
      segment === undefined ? segment : { ...segment, isWordLike: false }
    return {
      containing: (index) => strip(segments.containing(index)),
      [Symbol.iterator]: () => Array.from(segments, strip)[Symbol.iterator](),
    }
  }
}

describe("with a segmenter that leaves isWordLike false", () => {
  beforeAll(() => {
    vi.stubGlobal("Intl", Object.create(Intl, { Segmenter: { value: NoWordLikeSegmenter } }))
  })
  afterAll(() => {
    vi.unstubAllGlobals()
  })
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("finds a word before punctuation in the Firefox build", () => {
    vi.stubEnv("FIREFOX", "true")
    expect(tokensAt("あれ、朝ごはん食べてないの？", 1, "ja")).toContainEqual({ start: 0, end: 2 })
    expect(tokensAt("行く？", 0, "ja")).toContainEqual({ start: 0, end: 2 })
  })

  it("keeps punctuation and numbers out of the words in the Firefox build", () => {
    vi.stubEnv("FIREFOX", "true")
    expect(segmentsOf("行く？ 3", "ja").filter(({ word }) => word)).toEqual([{ text: "行く", word: true }])
  })

  it("trusts isWordLike in other builds", () => {
    // Vitest stubs env values as strings, so an empty one stands for false.
    vi.stubEnv("FIREFOX", "")
    expect(tokensAt("行く？", 0, "ja")).toEqual([])
  })
})

// The default locale: a test above caches a segmenter for `ja` that leaves `isWordLike` false.
describe("numbers", () => {
  it("counts a number right before a word as a word", () => {
    expect(segmentsOf("３人で行った").slice(0, 2)).toEqual([
      { text: "３", word: true },
      { text: "人", word: true },
    ])
    expect(segmentsOf("1センチ")[0]).toEqual({ text: "1", word: true })
    expect(tokensAt("10月10日に", 0)).toContainEqual({ start: 0, end: 2 })
  })

  it("counts a number before a sign Japanese reads as a counter", () => {
    expect(segmentsOf("5％増えた", "ja")[0]).toEqual({ text: "5", word: true })
    expect(segmentsOf("5%増えた", "ja")[0]).toEqual({ text: "5", word: true })
    expect(tokensAt("38℃です", 0, "ja")).toContainEqual({ start: 0, end: 2 })
  })

  it("leaves out a number by itself", () => {
    expect(segmentsOf("2026 was", "en")[0]).toEqual({ text: "2026", word: false })
    expect(segmentsOf("100%")[0]).toEqual({ text: "100", word: false })
    expect(segmentsOf("100%", "en")[0]).toEqual({ text: "100", word: false })
    expect(tokensAt("見た 3", 3)).toEqual([])
  })
})
