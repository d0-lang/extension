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
const ranked = (given: Partial<LookupHints>) => rankRoutes(bound, hints(given)).map(routeKey)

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
    expect(rankRoutes(one, hints({ detected: ["de"] })).map(routeKey)).toEqual([`ja_en ${A}`, `ja_en ${B}`])
  })
})

describe("rankOpenRoutes", () => {
  const paused = (urls: Array<string>, given: Partial<LookupHints>) => {
    const isPaused = ({ url }: { url: string }) => urls.includes(url)
    return rankOpenRoutes(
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

  it("tries what is open without hints", () => {
    expect(paused([A], {})).toEqual([`ja_en ${B}`])
  })
})
