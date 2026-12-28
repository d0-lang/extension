import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { getLastLookup, setLastLookup } from "./lookups"

const lookup = { word: "Mutter", lang: "de_en", server: "https://dict.example" }

beforeEach(() => {
  let stored: Record<string, unknown> = {}
  vi.stubGlobal("browser", {
    storage: {
      session: {
        get: async (key: string) => ({ [key]: stored[key] }),
        set: async (values: Record<string, unknown>) => {
          stored = { ...stored, ...values }
        },
      },
    },
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

it("keeps a lookup for its tab, and as the last in any tab unless it is incognito", async () => {
  await setLastLookup(1, lookup, true)
  expect(await getLastLookup(1)).toEqual(lookup)
  expect(await getLastLookup(undefined)).toBeUndefined()
  await setLastLookup(2, lookup)
  expect(await getLastLookup(undefined)).toEqual(lookup)
})
