import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { openReportBeside } from "./report"
import { rememberShown } from "./shown"

/** What the read of the bound servers waits for. */
let bindingsRead: Promise<void> = Promise.resolve()

const setLastLookup = vi.fn(async () => {})
const clearLastLookup = vi.fn(async () => {})
const markLookedUp = vi.fn(async () => {})

vi.mock("$lib/storage", () => ({
  getServerByLang: async () => {
    await bindingsRead
    return { de_en: ["https://other.example", "https://dict.example"] }
  },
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

describe("in one tab", () => {
  afterEach(() => {
    bindingsRead = Promise.resolve()
    vi.unstubAllGlobals()
  })

  it("keeps the order of what was shown, and opens a report only after it", async () => {
    const done: Array<string> = []
    setLastLookup.mockImplementationOnce(async () => void done.push("stored"))
    clearLastLookup.mockImplementationOnce(async () => void done.push("cleared"))
    vi.stubGlobal("browser", {
      runtime: { getURL: (path: string) => path },
      tabs: { create: async () => void done.push("report") },
    })
    let finishRead = () => {}
    bindingsRead = new Promise((resolve) => (finishRead = resolve))

    const older = rememberShown({ type: "lookup:shown", lookup }, { id: 7 })
    const newer = rememberShown({ type: "lookup:shown" }, { id: 7 })
    const report = openReportBeside({ id: 7, index: 0, windowId: 1 } as Parameters<
      typeof openReportBeside
    >[0])
    // Long enough for the newer ones to finish first if they did not wait.
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(done).toEqual([])
    finishRead()
    await Promise.all([older, newer, report])

    expect(done).toEqual(["stored", "cleared", "report"])
  })
})
