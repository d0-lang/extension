import { describe, expect, it } from "vitest"
import { chipNames, sourceLanguages } from "./languages"

const A = "https://a.example"
const B = "https://b.example"
const on = (url: string, ...langs: Array<string>) => langs.map((lang) => ({ lang, url }))

describe("chipNames", () => {
  it("names a pair by its source language", () => {
    expect([...chipNames(on(A, "de_en", "ja_en"), {}).values()]).toEqual(["de", "ja"])
  })

  it("names a pair into its own language by its source too", () => {
    expect([...chipNames(on(A, "de_en", "en_en"), {}).values()]).toEqual(["de", "en"])
  })

  it("adds the target to pairs that share a source", () => {
    expect([...chipNames(on(A, "de_en", "de_de", "ja_en"), {}).values()]).toEqual(["de→en", "de→de", "ja"])
  })

  it("numbers a pair on several servers in the order given", () => {
    const names = chipNames([...on(B, "ja_en"), ...on(A, "de_en", "ja_en")], {})
    expect([...names]).toEqual([
      [`ja_en ${B}`, "ja1"],
      [`de_en ${A}`, "de"],
      [`ja_en ${A}`, "ja2"],
    ])
  })

  it("uses the name the user gave instead", () => {
    const names = chipNames([...on(A, "ja_en"), ...on(B, "ja_en")], { [B]: { ja_en: "Jisho" } })
    expect([...names.values()]).toEqual(["ja1", "Jisho"])
  })
})

describe("sourceLanguages", () => {
  it("lists each word language once, in the user's order", () => {
    expect(sourceLanguages(on(A, "de_en", "ru_en", "de_ru", "ja_en"), ["ja_en", `de_ru ${A}`])).toEqual([
      "ja",
      "de",
      "ru",
    ])
  })
})
