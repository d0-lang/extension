import { describe, expect, it } from "vitest"
import { allLanguages, matchingLanguages } from "./languages"

describe("allLanguages", () => {
  it("has each language once, by its current code", () => {
    const all = allLanguages()
    expect(all).toEqual(expect.arrayContaining(["de", "he", "ja", "lv", "zh"]))
    expect(all).not.toContain("iw")
    expect(all).not.toContain("qq")
  })
})

describe("matchingLanguages", () => {
  it("puts the dictionaries' languages first and the rest by name", () => {
    expect(matchingLanguages("", ["ja", "de"], ["fr", "de", "en"])).toEqual({
      first: ["ja", "de"],
      rest: ["en", "fr"],
    })
  })

  it("lists one of the codes that share a name", () => {
    // Both are named Akan.
    expect(matchingLanguages("", [], ["ak", "tw"]).rest).toHaveLength(1)
  })

  it("finds a language by name or code in either", () => {
    expect(matchingLanguages(" GER ", ["de"], ["fr"])).toEqual({ first: ["de"], rest: [] })
    expect(matchingLanguages("fr", ["de"], ["fr"])).toEqual({ first: [], rest: ["fr"] })
  })
})
