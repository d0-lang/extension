import { afterEach, expect, it, vi } from "vitest"
import { getSubtitleSettings, getTextScale } from "./settings"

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

it.each([
  ["the usual until one is picked", {}, 1],
  ["the picked one", { subtitleScale: 1.5 }, 1.5],
  ["the usual when the stored one is no longer on offer", { subtitleScale: 0.75 }, 1],
])("the subtitle size is %s", async (_, stored, scale) => {
  vi.stubGlobal("browser", { storage: { local: { get: async () => stored } } })
  expect((await getSubtitleSettings()).scale).toBe(scale)
})
