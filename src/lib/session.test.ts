import { beforeEach, describe, expect, it, vi } from "vitest"
import { requestLookup, type LookupReply } from "$lib/messages"
import { createSession } from "./session"

vi.mock("$lib/messages", () => ({ requestLookup: vi.fn() }))

const miss = (tried: Array<string>): LookupReply => ({
  ok: true,
  languages: [],
  paused: [],
  tried,
  lang: undefined,
  server: undefined,
  sources: [],
  labels: {},
  entries: [],
})

beforeEach(() => vi.mocked(requestLookup).mockReset())

describe("createSession", () => {
  it("keeps a miss, but not one where every server was paused", async () => {
    const session = createSession()
    vi.mocked(requestLookup).mockResolvedValue(miss([]))
    await session.search("Haus", null, "de_en")
    await session.search("Haus", null, "de_en")
    expect(requestLookup).toHaveBeenCalledTimes(2)

    vi.mocked(requestLookup).mockResolvedValue(miss(["de_en https://a.example"]))
    await session.search("Haus", null, "de_en")
    await session.search("Haus", null, "de_en")
    expect(requestLookup).toHaveBeenCalledTimes(3)
  })
})
