import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { DEFAULT_ANKI_URL } from "../anki/connect"
import {
  deckFor,
  getAnkiDecks,
  getAnkiTarget,
  removeAnkiDeck,
  setAnkiDeck,
  setAnkiKey,
  setAnkiUrl,
} from "./anki"

let stored: Record<string, unknown> = {}

beforeEach(() => {
  stored = {}
  vi.stubGlobal("browser", {
    storage: {
      local: {
        get: (keys: string | Array<string>) =>
          Promise.resolve(Object.fromEntries([keys].flat().map((key) => [key, stored[key]]))),
        set: (values: Record<string, unknown>) => {
          stored = { ...stored, ...values }
          return Promise.resolve()
        },
        remove: (keys: string | Array<string>) => {
          stored = Object.fromEntries(Object.entries(stored).filter(([key]) => ![keys].flat().includes(key)))
          return Promise.resolve()
        },
      },
    },
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("getAnkiTarget", () => {
  it("is the default address without a key when nothing is stored", async () => {
    expect(await getAnkiTarget()).toEqual({ url: DEFAULT_ANKI_URL, key: undefined })
  })

  it("sends a key only to the address it was entered for", async () => {
    await setAnkiKey(DEFAULT_ANKI_URL, "secret")
    expect(await getAnkiTarget()).toEqual({ url: DEFAULT_ANKI_URL, key: "secret" })
    await setAnkiUrl("http://192.168.1.20:8765")
    expect(await getAnkiTarget()).toEqual({ url: "http://192.168.1.20:8765", key: undefined })
    await setAnkiUrl(undefined)
    expect((await getAnkiTarget()).key).toBe("secret")
  })

  it("leaves out a key entered for an address changed since", async () => {
    // Another tab stores a key for the old address after this one moved to a new one.
    await setAnkiUrl("http://192.168.1.20:8765")
    await setAnkiKey(DEFAULT_ANKI_URL, "secret")
    expect((await getAnkiTarget()).key).toBeUndefined()
  })

  it("keeps a key stored before the address could change, for the default address only", async () => {
    stored = { ankiKey: "secret" }
    expect((await getAnkiTarget()).key).toBe("secret")
    stored = { ankiKey: "secret", ankiUrl: "http://192.168.1.20:8765" }
    expect((await getAnkiTarget()).key).toBeUndefined()
  })
})

describe("removeAnkiDeck", () => {
  it("puts one language back on its default deck", async () => {
    await setAnkiDeck("de", "Reading")
    await setAnkiDeck("fr", "French")
    await removeAnkiDeck("de")
    const decks = await getAnkiDecks()
    expect(decks).toEqual({ fr: "French" })
    expect(deckFor(decks, "de")).toBe("DaDict::German")
  })
})
