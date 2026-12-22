import { describe, expect, it } from "vitest"
import { splitDecks } from "./decks"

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
