import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { LookupHints } from "$lib/dict/rank"
import { answer, isPrivatePlace, senderHost } from "./lookup"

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

describe("isPrivatePlace", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("goes by both the frame and the page around it", async () => {
    vi.stubGlobal("browser", {
      storage: { local: { get: () => Promise.resolve({ contextSites: { "blocked.example": false } }) } },
    })
    expect(await isPrivatePlace("open.example", { url: "https://open.example/" })).toBe(false)
    expect(await isPrivatePlace("open.example", undefined)).toBe(false)
    expect(await isPrivatePlace("blocked.example", { url: "https://open.example/" })).toBe(true)
    expect(await isPrivatePlace("open.example", { url: "https://www.blocked.example/" })).toBe(true)
    expect(await isPrivatePlace("open.example", { url: "about:blank" })).toBe(false)
    expect(await isPrivatePlace("open.example", {})).toBe(true)
    expect(await isPrivatePlace(undefined, { url: "https://open.example/" })).toBe(true)
  })

  it("counts an incognito window, unless the user says not to", async () => {
    let stored: Record<string, unknown> = {}
    vi.stubGlobal("browser", {
      storage: { local: { get: (key: string) => Promise.resolve({ [key]: stored[key] }) } },
    })
    const tab = { url: "https://open.example/", incognito: true }
    expect(await isPrivatePlace("open.example", tab)).toBe(true)
    expect(await isPrivatePlace("open.example", { ...tab, incognito: false })).toBe(false)
    stored = { privateWindows: false }
    expect(await isPrivatePlace("open.example", tab)).toBe(false)
  })
})

describe("answer, on a private site with a trusted server", () => {
  const HOME = "https://home.example"
  const PUBLIC = "https://public.example"
  const server = (url: string, context: string) => ({
    url,
    key: "",
    name: url,
    languages: ["de_en", "lv_en"],
    verificationUrls: [],
    features: ["context"],
    context,
  })
  let stored: Record<string, unknown> = {}
  let sent: Array<{ url: string; body: Record<string, unknown> }> = []
  let respond: (url: string) => Promise<Response>

  beforeEach(() => {
    sent = []
    respond = async () => Response.json({ entries: [] })
    stored = {
      servers: { [HOME]: server(HOME, "all"), [PUBLIC]: server(PUBLIC, "unblocked") },
      serverByLang: { lv_en: [HOME, PUBLIC], de_en: [PUBLIC] },
      contextSites: { "mail.example": false },
    }
    vi.stubGlobal("browser", {
      storage: { local: { get: (key: string) => Promise.resolve({ [key]: stored[key] }) } },
    })
    vi.stubGlobal("fetch", (url: string, init: { body: string }) => {
      sent.push({
        url: url.replace("/v1/lookup", ""),
        body: JSON.parse(init.body) as Record<string, unknown>,
      })
      return respond(url)
    })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const ask = (hints: Partial<LookupHints> = {}, host = "mail.example") =>
    answer(
      {
        type: "lookup:request",
        word: "vista",
        hints: { pinned: undefined, detected: [], lastWorked: undefined, ...hints },
        context: { text: "Mana vista.", at: 1 },
      },
      host,
      { url: `https://${host}/` },
    )
  const asked = () => sent.map(({ url }) => url)

  it("asks no other server when the trusted one has no entry, fails, or cannot be reached", async () => {
    const reply = await ask()
    expect(reply).toMatchObject({ ok: true, entries: [], held: [`lv_en ${PUBLIC}`, `de_en ${PUBLIC}`] })
    respond = async () => new Response("", { status: 500 })
    expect((await ask()).ok).toBe(false)
    respond = () => Promise.reject(new TypeError("Failed to fetch"))
    expect((await ask()).ok).toBe(false)
    expect(asked()).toEqual([HOME, HOME, HOME])
  })

  it("asks no server for a language the trusted one does not have", async () => {
    expect(await ask({ detected: ["de"] })).toMatchObject({ ok: true, tried: [] })
    expect(asked()).toEqual([])
  })

  it("asks none while the trusted server is paused, or does not list its features", async () => {
    stored.serverIssues = { [HOME]: { kind: "identity" } }
    await ask()
    expect(asked()).toEqual([])
    stored.serverIssues = {}
    stored.servers = {
      [HOME]: { ...server(HOME, "all"), features: [], tookContext: true },
      [PUBLIC]: server(PUBLIC, "unblocked"),
    }
    await ask()
    expect(asked()).toEqual([HOME])
  })

  it("sends another server the word alone, when the user picks it for that word", async () => {
    await ask({ pinned: `de_en ${PUBLIC}`, release: true })
    expect(sent).toEqual([{ url: PUBLIC, body: { word: "vista", lang: "de_en" } }])
    sent = []
    await ask({ pinned: `lv_en ${PUBLIC}`, remembered: true })
    // Picked in a popover from before the site was private.
    await ask({ pinned: `lv_en ${PUBLIC}` })
    expect(asked()).toEqual([HOME, HOME])
  })

  it("asks every server elsewhere, and there too when set to or without a trusted one", async () => {
    await ask({}, "open.example")
    expect(asked()).toEqual([HOME, PUBLIC, PUBLIC])
    expect(sent.every(({ body }) => body.context === "Mana vista.")).toBe(true)
    for (const change of [
      { privateLookups: "every" },
      { servers: { [HOME]: server(HOME, "unblocked"), [PUBLIC]: server(PUBLIC, "unblocked") } },
    ]) {
      stored = { ...stored, ...change }
      sent = []
      await ask()
      expect(asked()).toEqual([HOME, PUBLIC, PUBLIC])
      const [home, ...others] = sent.map(({ body }) => "context" in body)
      expect([home, others]).toEqual([false, [false, false]])
    }
  })
})
