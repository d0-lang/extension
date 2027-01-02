import { describe, expect, it } from "vitest"
import { canWrite, isArabic, isRightToLeft } from "./script"

const writers = (word: string): Array<string> =>
  ["de", "ru", "uk", "ja", "zh", "ko", "ar", "el", "hi"].filter((code) => canWrite(code, word))

describe("canWrite", () => {
  it("rules out the languages that do not use the word's script", () => {
    expect(writers("собака")).toEqual(["ru", "uk"])
    expect(writers("猫")).toEqual(["ja", "zh", "ko"])
    expect(writers("食べる")).toEqual(["ja"])
    expect(writers("고양이")).toEqual(["ko"])
    expect(writers("كلب")).toEqual(["ar"])
    expect(writers("कुत्ता")).toEqual(["hi"])
  })

  it("rules none out by Latin letters, digits or marks", () => {
    expect(writers("Hund")).toHaveLength(9)
    expect(writers("CD")).toHaveLength(9)
    expect(writers("42 €")).toHaveLength(9)
    expect(canWrite("ja", "Tシャツ")).toBe(true)
    expect(canWrite("ja", "コーヒー")).toBe(true)
    expect(canWrite("ru", "нра́вится")).toBe(true)
  })

  it("takes a Greek letter with no other beside it for a symbol", () => {
    for (const word of ["α", "TNFα", "μm", "β-carotene"]) {
      expect(writers(word)).toHaveLength(9)
    }
    expect(writers("σκύλος")).toEqual(["el"])
    expect(writers("λόγος (logos)")).toEqual(["el"])
    expect(writers("β線")).toEqual(["ja", "zh", "ko"])
    expect(writers("β-клетка")).toEqual(["ru", "uk"])
  })

  it("rules out neither a language it does not know nor a code that is not one", () => {
    expect(canWrite("qqq", "собака")).toBe(true)
    expect(canWrite("not a code", "собака")).toBe(true)
  })

  it("counts every script a language is written in", () => {
    expect(canWrite("uz", "китоб")).toBe(true)
    expect(canWrite("uz-Latn", "китоб")).toBe(false)
    expect(canWrite("uz", "猫")).toBe(false)
    expect(canWrite("sh", "књига")).toBe(true)
    expect(canWrite("ryu", "ちゅら")).toBe(true)
    expect(canWrite("ks", "कॉशुर")).toBe(true)
    expect(canWrite("pi", "धम्म")).toBe(true)
  })

  it("goes by a script the code names", () => {
    expect(canWrite("sr-Latn", "собака")).toBe(false)
    expect(canWrite("zh-Hant", "貓")).toBe(true)
  })
})

describe("isRightToLeft", () => {
  it("goes by the first letter with a script of its own", () => {
    expect(isRightToLeft("كتاب")).toBe(true)
    expect(isRightToLeft("ספר")).toBe(true)
    expect(isRightToLeft("ـه")).toBe(true)
    expect(isRightToLeft("\u{10D00}\u{10D01}")).toBe(true)
    expect(isRightToLeft("l'homme")).toBe(false)
    expect(isRightToLeft("食べました")).toBe(false)
    expect(isRightToLeft("+ 1")).toBe(false)
  })
})

describe("isArabic", () => {
  it("goes by any letter of the script", () => {
    expect(isArabic("كَتَبَ")).toBe(true)
    expect(isArabic("زبان")).toBe(true)
    expect(isArabic("ספר")).toBe(false)
    expect(isArabic("рука́")).toBe(false)
  })
})
