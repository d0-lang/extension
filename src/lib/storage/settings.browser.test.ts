import { afterEach, expect, it, vi } from "vitest"
import { getTextScale } from "./settings"

afterEach(() => vi.unstubAllGlobals())

it.each([
  ["larger on a phone until one is picked", true, {}, 1.15],
  ["the usual elsewhere", false, {}, 1],
  ["the picked one on a phone, also the usual", true, { textScale: 1 }, 1],
])("the text size is %s", async (_, phone, stored, scale) => {
  vi.stubGlobal("browser", { storage: { local: { get: async () => stored } } })
  vi.stubGlobal("matchMedia", () => ({ matches: phone }))
  expect(await getTextScale()).toBe(scale)
})
