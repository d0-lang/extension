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
  it("asks only the language picked for a word, and lets later words look past it", async () => {
    const session = createSession()
    vi.mocked(requestLookup).mockResolvedValue(miss(["fr_en https://a.example"]))
    session.pin("fr_en")
    await session.search("vino", null, "fr_en", undefined, "en")
    expect(vi.mocked(requestLookup).mock.lastCall?.[1]).toEqual({
      pinned: "fr_en",
      detected: [],
      lastWorked: undefined,
    })
    // The same word again is a new question, now that others may answer it.
    await session.search("vino", null, undefined, undefined, "en")
    expect(vi.mocked(requestLookup).mock.lastCall?.[1]).toEqual({
      pinned: "fr_en",
      remembered: true,
      detected: ["en"],
      lastWorked: undefined,
    })
    expect(requestLookup).toHaveBeenCalledTimes(2)
  })

  it("does not remember a pick held back in a private place", async () => {
    const session = createSession()
    const held = "de_en https://b.example"
    vi.mocked(requestLookup).mockResolvedValue({ ...miss(["lv_en https://a.example"]), held: [held] })
    await session.search("vista", null, undefined, undefined, "lv")
    // Before the first reply nothing shows as held, so a pick then does not release it.
    expect(vi.mocked(requestLookup).mock.lastCall?.[1].release).toBeUndefined()
    session.pin(held)
    await session.search("vista", null, held)
    expect(vi.mocked(requestLookup).mock.lastCall?.[1]).toMatchObject({ pinned: held, release: true })
    await session.search("māja", null, undefined, undefined, "lv")
    expect(vi.mocked(requestLookup).mock.lastCall?.[1].pinned).toBeUndefined()
  })

  it("asks again for a pick it was refused before the popover showed it as held back", async () => {
    const session = createSession()
    const picked = "de_en https://b.example"
    vi.mocked(requestLookup).mockResolvedValue({ ...miss(["lv_en https://a.example"]), held: [picked] })
    await session.search("vista", null, picked)
    await session.search("vista", null, picked)
    expect(vi.mocked(requestLookup).mock.calls.map(([, hints]) => hints.release)).toEqual([undefined, true])
  })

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

  it("does not keep a reply asked for before the replies were cleared", async () => {
    const session = createSession()
    let answer: (reply: LookupReply) => void = () => {}
    vi.mocked(requestLookup).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    const pending = session.search("Haus", null, "de_en")
    session.clearReplies()
    answer(miss(["de_en https://a.example"]))
    await pending
    vi.mocked(requestLookup).mockResolvedValue(miss(["de_en https://a.example"]))
    await session.search("Haus", null, "de_en")
    expect(requestLookup).toHaveBeenCalledTimes(2)
  })
})
