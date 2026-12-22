import { describe, expect, it } from "vitest"
import { routeKey } from "../storage/routes"
import { rankOpenRoutes, rankRoutes, type LookupHints } from "./rank"

const A = "https://a.example"
const B = "https://b.example"
const bound = [
  { lang: "ja_en", url: A },
  { lang: "de_en", url: A },
  { lang: "ja_en", url: B },
]
const hints = (given: Partial<LookupHints>): LookupHints => ({
  pinned: undefined,
  detected: [],
  lastWorked: undefined,
  ...given,
})
const ranked = (given: Partial<LookupHints>, word = "Hund") =>
  rankRoutes(word, bound, hints(given)).map(routeKey)

describe("rankRoutes", () => {
  it("tries only the pinned route", () => {
    expect(ranked({ pinned: `ja_en ${B}`, detected: ["de"] })).toEqual([`ja_en ${B}`])
  })

  it("tries the other routes of the pinned route's pair once it is gone", () => {
    expect(ranked({ pinned: "ja_en https://gone.example", detected: ["de"] })).toEqual([
      `ja_en ${A}`,
      `ja_en ${B}`,
    ])
  })

  it("tries no other route once a strictly pinned one is gone", () => {
    expect(ranked({ pinned: `ja_en ${B}`, strict: true })).toEqual([`ja_en ${B}`])
    expect(ranked({ pinned: "ja_en https://gone.example", strict: true })).toEqual([])
  })

  it("tries each route of a pinned pair, in order", () => {
    expect(ranked({ pinned: "ja_en" })).toEqual([`ja_en ${A}`, `ja_en ${B}`])
  })

  it("tries only the routes of a detected language", () => {
    expect(ranked({ detected: ["ja-JP"], lastWorked: "de_en" })).toEqual([`ja_en ${A}`, `ja_en ${B}`])
  })

  it("puts every route of the pair that last answered first, in order", () => {
    expect(ranked({ lastWorked: "ja_en" })).toEqual([`ja_en ${A}`, `ja_en ${B}`, `de_en ${A}`])
  })

  it("tries every route in order without hints", () => {
    expect(ranked({})).toEqual([`ja_en ${A}`, `de_en ${A}`, `ja_en ${B}`])
  })

  it("does not detect when only one pair is bound", () => {
    const one = [
      { lang: "ja_en", url: A },
      { lang: "ja_en", url: B },
    ]
    expect(rankRoutes("Hund", one, hints({ detected: ["de"] })).map(routeKey)).toEqual([
      `ja_en ${A}`,
      `ja_en ${B}`,
    ])
  })
})

describe("rankRoutes, with a pick from an earlier word", () => {
  const remembered = { pinned: `ja_en ${B}`, remembered: true }

  it("tries it first on a page in no bound language, then the rest", () => {
    expect(ranked({ ...remembered, detected: ["en"] })).toEqual([`ja_en ${B}`, `ja_en ${A}`, `de_en ${A}`])
    expect(ranked({ ...remembered, lastWorked: "de_en" })).toEqual([`ja_en ${B}`, `ja_en ${A}`, `de_en ${A}`])
  })

  it("tries it alone on a page in a bound language", () => {
    expect(ranked({ ...remembered, detected: ["ja"] })).toEqual([`ja_en ${B}`])
    expect(ranked({ ...remembered, detected: ["de"] })).toEqual([`ja_en ${B}`])
  })

  it("tries it alone there for a word in another script than the page's too", () => {
    expect(ranked({ ...remembered, detected: ["ja"] }, "猫")).toEqual([`ja_en ${B}`])
    expect(ranked({ ...remembered, detected: ["de"] }, "猫")).toEqual([`ja_en ${B}`])
    expect(ranked({ ...remembered, detected: ["en"] }, "猫")).toEqual([`ja_en ${B}`, `ja_en ${A}`])
  })

  it("goes by the other hints once its language is gone", () => {
    expect(ranked({ pinned: "fr_en", remembered: true, detected: ["de"] })).toEqual([`de_en ${A}`])
  })
})

describe("rankRoutes, by the word's script", () => {
  it("leaves out the languages that do not use it, whatever the page is in", () => {
    expect(ranked({ detected: ["de"] }, "猫")).toEqual([`ja_en ${A}`, `ja_en ${B}`])
    expect(ranked({ lastWorked: "de_en" }, "猫")).toEqual([`ja_en ${A}`, `ja_en ${B}`])
    expect(ranked({ pinned: "de_en", remembered: true, detected: ["de"] }, "猫")).toEqual([
      `ja_en ${A}`,
      `ja_en ${B}`,
    ])
  })

  it("asks the language picked for the word all the same", () => {
    expect(ranked({ pinned: "de_en" }, "猫")).toEqual([`de_en ${A}`])
  })

  it("leaves none out when no bound language uses it", () => {
    expect(ranked({ detected: ["de"] }, "собака")).toEqual([`de_en ${A}`])
    expect(ranked({}, "собака")).toHaveLength(3)
  })
})

describe("rankOpenRoutes", () => {
  const paused = (urls: Array<string>, given: Partial<LookupHints>) => {
    const isPaused = ({ url }: { url: string }) => urls.includes(url)
    return rankOpenRoutes(
      "Hund",
      bound.filter((route) => !isPaused(route)),
      bound.filter(isPaused),
      hints(given),
    ).map(routeKey)
  }

  it("tries the pair's other server when the pinned or detected one is paused", () => {
    expect(paused([A], { pinned: `ja_en ${A}` })).toEqual([`ja_en ${B}`])
    expect(paused([A], { detected: ["ja"] })).toEqual([`ja_en ${B}`])
  })

  it("tries none when every server of the word's language is paused", () => {
    expect(paused([A], { pinned: `de_en ${A}` })).toEqual([])
    expect(paused([A], { detected: ["de"] })).toEqual([])
  })

  it("tries none when every server of the only language with the word's script is paused", () => {
    const [ja, de] = [
      { lang: "ja_en", url: A },
      { lang: "de_en", url: B },
    ]
    expect(rankOpenRoutes("猫", [de], [ja], hints({ detected: ["de"] }))).toEqual([])
  })

  it("tries a remembered pick alone when the page's own language is paused", () => {
    const [de, ...ja] = [
      { lang: "de_en", url: "https://c.example" },
      { lang: "ja_en", url: A },
      { lang: "ja_en", url: B },
    ]
    const picked = hints({ pinned: `ja_en ${B}`, remembered: true, detected: ["de"] })
    expect(rankOpenRoutes("Hund", ja, [de!], picked).map(routeKey)).toEqual([`ja_en ${B}`])
  })

  it("tries the pair's other server before the rest when a remembered pick is paused", () => {
    const [de, a, b] = [
      { lang: "de_en", url: A },
      { lang: "ja_en", url: A },
      { lang: "ja_en", url: B },
    ]
    const picked = hints({ pinned: `ja_en ${B}`, remembered: true })
    expect(rankOpenRoutes("Hund", [de!, a!], [b!], picked).map(routeKey)).toEqual([
      `ja_en ${A}`,
      `de_en ${A}`,
    ])
  })

  it("tries what is open without hints", () => {
    expect(paused([A], {})).toEqual([`ja_en ${B}`])
  })
})
