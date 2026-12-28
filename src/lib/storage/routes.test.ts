import { describe, expect, it } from "vitest"
import { orderRoutes, pairsOn, parseRoute, routeKey, routesOf } from "./routes"

const A = "https://a.example"
const B = "https://b.example/dict"

describe("parseRoute", () => {
  it("reads back a route key", () => {
    expect(parseRoute(routeKey({ lang: "ja_en", url: B }))).toEqual({ lang: "ja_en", url: B })
  })

  it("is unset for a bare pair", () => {
    expect(parseRoute("ja_en")).toBeUndefined()
  })
})

describe("orderRoutes", () => {
  const routes = [
    { lang: "de_en", url: A },
    { lang: "ja_en", url: A },
    { lang: "ja_en", url: B },
    { lang: "pl_en", url: A },
  ]

  it("puts the ordered routes first", () => {
    expect(orderRoutes(routes, [`pl_en ${A}`, `ja_en ${B}`, `ja_en ${A}`]).map(routeKey)).toEqual([
      `pl_en ${A}`,
      `ja_en ${B}`,
      `ja_en ${A}`,
      `de_en ${A}`,
    ])
  })

  it("takes a bare pair for each of its routes", () => {
    expect(orderRoutes(routes, ["ja_en", `ja_en ${B}`, "de_en"]).map(routeKey)).toEqual([
      `ja_en ${A}`,
      `ja_en ${B}`,
      `de_en ${A}`,
      `pl_en ${A}`,
    ])
  })

  it("puts a new pair next to the others of its source language", () => {
    const bound = ["ru_en", "lv_en", "de_en", "uk_en", "lv_lv", "fi_en"].map((lang) => ({ lang, url: A }))
    const near = ["ru_en", "lv_en", "lv_lv", "de_en", "uk_en", "fi_en"]
    expect(orderRoutes(bound, []).map(({ lang }) => lang)).toEqual(near)
    const order = ["ru_en", "lv_en", "de_en", "uk_en"].map((lang) => `${lang} ${A}`)
    expect(orderRoutes(bound, order).map(({ lang }) => lang)).toEqual(near)
  })

  it("puts a pair's new server right after its other one", () => {
    const bound = [...routes, { lang: "ja_ja", url: A }]
    expect(orderRoutes(bound, [`ja_en ${A}`, `ja_ja ${A}`, `de_en ${A}`]).map(routeKey)).toEqual([
      `ja_en ${A}`,
      `ja_en ${B}`,
      `ja_ja ${A}`,
      `de_en ${A}`,
      `pl_en ${A}`,
    ])
  })

  it("leaves a pair the user moved away from its source language there", () => {
    const bound = ["lv_en", "lv_lv", "de_en"].map((lang) => ({ lang, url: A }))
    const order = ["lv_en", "de_en", "lv_lv"].map((lang) => `${lang} ${A}`)
    expect(orderRoutes(bound, order).map(routeKey)).toEqual(order)
  })

  it("skips ordered routes that are not bound", () => {
    expect(orderRoutes(routes, [`uk_en ${A}`, `de_en ${B}`, `pl_en ${A}`]).map(routeKey)).toEqual([
      `pl_en ${A}`,
      `de_en ${A}`,
      `ja_en ${A}`,
      `ja_en ${B}`,
    ])
  })
})

describe("routesOf and pairsOn", () => {
  const serverByLang = { de_en: [A], ja_en: [A, B] }

  it("lists every pair on every server", () => {
    expect(routesOf(serverByLang).map(routeKey)).toEqual([`de_en ${A}`, `ja_en ${A}`, `ja_en ${B}`])
  })

  it("lists the pairs on one server", () => {
    expect(pairsOn(serverByLang, B)).toEqual(["ja_en"])
  })
})
