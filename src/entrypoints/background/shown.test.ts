import { beforeEach, describe, expect, it, vi } from "vitest"
import { rememberShown } from "./shown"

const setLastLookup = vi.fn(async () => {})
const clearLastLookup = vi.fn(async () => {})
const markLookedUp = vi.fn(async () => {})

vi.mock("$lib/storage", () => ({
  getServerByLang: async () => ({ de_en: ["https://other.example", "https://dict.example"] }),
  setLastLookup: (...args: Array<unknown>) => setLastLookup(...(args as [])),
  clearLastLookup: (...args: Array<unknown>) => clearLastLookup(...(args as [])),
  markLookedUp: () => markLookedUp(),
}))

beforeEach(() => {
  setLastLookup.mockClear()
  clearLastLookup.mockClear()
  markLookedUp.mockClear()
})

const lookup = { word: "Mutter", lang: "de_en", server: "https://dict.example" }

describe("rememberShown", () => {
  it("keeps the word, language and server, and ticks off a first lookup", async () => {
    await rememberShown({ type: "lookup:shown", lookup }, { id: 7, incognito: false })
    expect(setLastLookup).toHaveBeenCalledWith(7, lookup, false)
    expect(markLookedUp).toHaveBeenCalled()
    expect(clearLastLookup).not.toHaveBeenCalled()
  })

  it("says when the tab is incognito", async () => {
    await rememberShown({ type: "lookup:shown", lookup }, { id: 7, incognito: true })
    expect(setLastLookup).toHaveBeenCalledWith(7, lookup, true)
  })

  it("forgets the tab's word when the popover shows one with nothing to report", async () => {
    await rememberShown({ type: "lookup:shown" }, { id: 7, incognito: false })
    expect(clearLastLookup).toHaveBeenCalledWith(7)
    expect(setLastLookup).not.toHaveBeenCalled()
    expect(markLookedUp).not.toHaveBeenCalled()
  })

  it.each([
    { ...lookup, lang: "fr_en" },
    { ...lookup, server: "https://third.example" },
  ])("forgets it for a language not bound to the server: $lang on $server", async (unbound) => {
    await rememberShown({ type: "lookup:shown", lookup: unbound }, { id: 7, incognito: false })
    expect(clearLastLookup).toHaveBeenCalledWith(7)
    expect(setLastLookup).not.toHaveBeenCalled()
    expect(markLookedUp).not.toHaveBeenCalled()
  })

  it("does nothing without a tab", async () => {
    await rememberShown({ type: "lookup:shown", lookup }, undefined)
    await rememberShown({ type: "lookup:shown" }, undefined)
    expect(setLastLookup).not.toHaveBeenCalled()
    expect(clearLastLookup).not.toHaveBeenCalled()
  })
})
