import { afterEach, describe, expect, it, vi } from "vitest"
import { keepsSentence, senderHost } from "./lookup"

describe("senderHost", () => {
  it("is the frame's own host", () => {
    expect(senderHost({ url: "https://www.example.com/page", origin: "https://www.example.com" })).toBe(
      "www.example.com",
    )
  })

  it("is the origin's host for an about:blank frame", () => {
    expect(senderHost({ url: "about:blank", origin: "https://letonika.lv" })).toBe("letonika.lv")
  })

  it("is unset for a frame with an opaque origin and no host", () => {
    expect(senderHost({ url: "about:blank", origin: "null" })).toBeUndefined()
    expect(senderHost({ url: "about:srcdoc" })).toBeUndefined()
    expect(senderHost({})).toBeUndefined()
  })
})

describe("keepsSentence", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("goes by both the frame and the page around it", async () => {
    vi.stubGlobal("browser", {
      storage: { local: { get: () => Promise.resolve({ contextSites: { "blocked.example": false } }) } },
    })
    expect(await keepsSentence("open.example", { url: "https://open.example/" })).toBe(false)
    expect(await keepsSentence("open.example", undefined)).toBe(false)
    expect(await keepsSentence("blocked.example", { url: "https://open.example/" })).toBe(true)
    expect(await keepsSentence("open.example", { url: "https://www.blocked.example/" })).toBe(true)
    expect(await keepsSentence("open.example", { url: "about:blank" })).toBe(false)
    expect(await keepsSentence("open.example", {})).toBe(true)
    expect(await keepsSentence(undefined, { url: "https://open.example/" })).toBe(true)
  })
})
