import { beforeEach, describe, expect, it, vi } from "vitest"
import { rememberShown } from "./shown"

const setLastLookup = vi.fn(async () => {})
const markLookedUp = vi.fn(async () => {})

vi.mock("$lib/storage", () => ({
  getServerByLang: async () => ({ de_en: ["https://other.example", "https://dict.example"] }),
  setLastLookup: (...args: Array<unknown>) => setLastLookup(...(args as [])),
  markLookedUp: () => markLookedUp(),
}))

beforeEach(() => {
  setLastLookup.mockClear()
  markLookedUp.mockClear()
})

describe("rememberShown", () => {
  it("keeps the word, language and server, and ticks off a first lookup", async () => {
    await rememberShown(
      { type: "lookup:shown", word: "Mutter", lang: "de_en", server: "https://dict.example" },
      { id: 7, incognito: false },
    )
    const lookup = { word: "Mutter", lang: "de_en", server: "https://dict.example" }
    expect(setLastLookup).toHaveBeenCalledWith(7, lookup, false)
    expect(markLookedUp).toHaveBeenCalled()
  })

  it("says when the tab is incognito", async () => {
    const lookup = { word: "Mutter", lang: "de_en", server: "https://dict.example" }
    await rememberShown({ type: "lookup:shown", ...lookup }, { id: 7, incognito: true })
    expect(setLastLookup).toHaveBeenCalledWith(7, lookup, true)
  })

  it("keeps nothing for a language not bound to the server, or without a tab", async () => {
    await rememberShown(
      { type: "lookup:shown", word: "va", lang: "fr_en", server: "https://dict.example" },
      { id: 7, incognito: false },
    )
    await rememberShown(
      { type: "lookup:shown", word: "Mutter", lang: "de_en", server: "https://third.example" },
      { id: 7, incognito: false },
    )
    await rememberShown(
      { type: "lookup:shown", word: "Mutter", lang: "de_en", server: "https://dict.example" },
      undefined,
    )
    expect(setLastLookup).not.toHaveBeenCalled()
    expect(markLookedUp).not.toHaveBeenCalled()
  })
})
