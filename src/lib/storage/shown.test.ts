import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { getShownIpa, getShownLabels, isShownIn, setIpaIn, setShowIpa } from "./shown"

let stored: Record<string, unknown> = {}

beforeEach(() => {
  stored = {}
  vi.stubGlobal("navigator", { locks: { request: (_name: string, update: () => unknown) => update() } })
  vi.stubGlobal("browser", {
    storage: {
      local: {
        get: (keys: Array<string>) =>
          Promise.resolve(Object.fromEntries(keys.map((key) => [key, stored[key]]))),
        set: (values: Record<string, unknown>) => {
          stored = { ...stored, ...values }
          return Promise.resolve()
        },
      },
    },
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("getShownIpa", () => {
  it("is on everywhere when nothing is stored", async () => {
    expect(await getShownIpa()).toEqual({ on: true, off: [] })
  })

  it("keeps the switch stored before it went per language", async () => {
    stored.showIpa = false
    expect(await getShownIpa()).toEqual({ on: false, off: [] })
  })

  it("drops pairs that are not strings, and reads a malformed list as none", async () => {
    stored.ipaOff = ["ja_en", 3, null]
    expect(await getShownIpa()).toEqual({ on: true, off: ["ja_en"] })
    stored.ipaOff = { ja_en: true }
    expect(await getShownIpa()).toEqual({ on: true, off: [] })
  })

  it("reads back what was set, apart from the labels", async () => {
    await setIpaIn("de_en", false)
    await setShowIpa(false)
    expect(await getShownIpa()).toEqual({ on: false, off: ["de_en"] })
    expect(await getShownLabels()).toEqual({ on: true, off: [] })
  })
})

describe("setIpaIn", () => {
  it("keeps the other pairs as stored, and lists a pair once", async () => {
    stored.ipaOff = ["ja_en"]
    await setIpaIn("de_en", false)
    await setIpaIn("de_en", false)
    expect(stored.ipaOff).toEqual(["ja_en", "de_en"])
    await setIpaIn("ja_en", true)
    expect(stored.ipaOff).toEqual(["de_en"])
  })
})

describe("isShownIn", () => {
  it("is off everywhere while the switch is off", () => {
    expect(isShownIn({ on: false, off: [] }, "ja_en")).toBe(false)
    expect(isShownIn({ on: false, off: [] }, undefined)).toBe(false)
  })

  it("is off only in the pairs turned off", () => {
    const shown = { on: true, off: ["ja_en"] }
    expect(isShownIn(shown, "ja_en")).toBe(false)
    expect(isShownIn(shown, "de_en")).toBe(true)
    expect(isShownIn(shown, undefined)).toBe(true)
  })
})
