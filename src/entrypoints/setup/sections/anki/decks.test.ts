import { describe, expect, it } from "vitest"
import { defaultDecksText, splitDecks } from "./decks"

const five = ["de", "fr", "es", "it", "ja"]

describe("splitDecks", () => {
  it("gives each of a few languages a row", () => {
    expect(splitDecks(["de", "fr", "es"], {}, [])).toEqual({ own: ["de", "fr", "es"], rest: [] })
  })

  it("gives only the exceptions a row once there are more", () => {
    const decks = { fr: "French::Reading", de: "DaDict::German", pl: "Polish" }
    expect(splitDecks(five, decks, ["it"])).toEqual({ own: ["fr", "it"], rest: ["de", "es", "ja"] })
  })
})

describe("defaultDecksText", () => {
  it("names two and counts the rest", () => {
    expect(defaultDecksText(["de"])).toBe("DaDict::German")
    expect(defaultDecksText(["de", "fr"])).toBe("DaDict::German and DaDict::French")
    expect(defaultDecksText(five)).toBe("DaDict::German, DaDict::French and 3 more")
  })
})
