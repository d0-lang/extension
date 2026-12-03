import { describe, expect, it } from "vitest"
import { groupByTarget, pairMatches, pairsByTarget, sourceName } from "./languages"

describe("groupByTarget", () => {
  it("groups by the target and sorts both by name", () => {
    expect(groupByTarget(["ru_en", "de_en", "en_de", "uk_en"])).toEqual([
      { into: "English", pairs: ["de_en", "ru_en", "uk_en"] },
      { into: "German", pairs: ["en_de"] },
    ])
  })
})

describe("pairsByTarget", () => {
  it("names each target once", () => {
    expect(pairsByTarget(["ru_en", "de_en", "uk_en"])).toBe("German, Russian, and Ukrainian → English")
  })

  it("keeps the groups apart", () => {
    expect(pairsByTarget(["de_en", "en_de"])).toBe("German → English; English → German")
  })
})

describe("sourceName", () => {
  it("names the language translated from", () => {
    expect(sourceName("uk_en")).toBe("Ukrainian")
  })
})

describe("pairMatches", () => {
  it("matches either name or the code, ignoring case", () => {
    expect(pairMatches("uk_en", "ukr")).toBe(true)
    expect(pairMatches("uk_en", "ENGL")).toBe(true)
    expect(pairMatches("uk_en", "uk_")).toBe(true)
    expect(pairMatches("uk_en", "german")).toBe(false)
  })
})
