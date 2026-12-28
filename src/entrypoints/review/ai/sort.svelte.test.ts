import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { requestLookup } from "$lib/messages"
import type { CardSeed } from "$lib/storage"
import { lookUpHeadword } from "./sort.svelte"

vi.mock("$lib/messages", () => ({ requestLookup: vi.fn() }))

const SERVER = "https://dict.example"
const seed = { lang: "de_en", server: SERVER } as CardSeed

beforeEach(() => {
  const stored: Record<string, unknown> = {
    servers: { [SERVER]: { url: SERVER, languages: ["de_en"] } },
    serverByLang: { de_en: [SERVER] },
  }
  vi.stubGlobal("browser", {
    storage: { local: { get: async (key: string) => ({ [key]: stored[key] }) } },
  })
  vi.mocked(requestLookup).mockResolvedValue({
    ok: true,
    lang: "de_en",
    server: SERVER,
    entries: [{ lemma: "Haus" }],
  } as never)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

it("looks the AI's word up, but not on a server that got only the kept word from a private place", async () => {
  expect(await lookUpHeadword(seed, "Haus")).toEqual({ lemma: "Haus" })
  expect(await lookUpHeadword({ ...seed, released: true }, "Haus")).toBeUndefined()
  expect(requestLookup).toHaveBeenCalledTimes(1)
})
