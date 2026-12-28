import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { BoundServer, ContextSending } from "$lib/storage"
import { readSite } from "./site"

let stored: Record<string, unknown> = {}

beforeEach(() => {
  stored = {}
  vi.stubGlobal("browser", {
    storage: { local: { get: (key: string) => Promise.resolve({ [key]: stored[key] }) } },
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const bind = (...sending: Array<ContextSending | undefined>) => {
  stored.servers = Object.fromEntries(
    sending.map((context, index): [string, BoundServer] => [
      `https://${index}.example`,
      {
        url: `https://${index}.example`,
        key: "",
        name: "",
        languages: ["de_en"],
        verificationUrls: [],
        // One set to nothing here does not take sentences at all.
        ...(context === undefined ? {} : { features: ["context"], context }),
      },
    ]),
  )
  stored.serverByLang = { de_en: sending.map((_, index) => `https://${index}.example`) }
}

describe("readSite", () => {
  it("switches sentences where blocking the site decides them", async () => {
    bind("unblocked", "none", undefined)
    expect(await readSite({ url: "https://www.example.com/page" })).toEqual({
      host: "www.example.com",
      name: "example.com",
      blocks: [],
      sentences: true,
      isPrivate: undefined,
      subtitles: undefined,
    })
    stored.contextSites = { "news.example.com": false, "example.com": false }
    expect(await readSite({ url: "https://news.example.com/" })).toMatchObject({
      name: "example.com",
      blocks: ["example.com", "news.example.com"],
      sentences: false,
    })
  })

  it("offers nothing where blocking would not keep or send a sentence", async () => {
    for (const sending of [["all"], ["none"], [undefined], []] as const) {
      bind(...sending)
      expect(await readSite({ url: "https://example.com/" })).toBeUndefined()
    }
  })

  it("makes the site private when that keeps words with a trusted server", async () => {
    bind("unblocked", "all")
    const isPrivate = { on: false, trusted: [""] }
    expect(await readSite({ url: "https://example.com/" })).toMatchObject({ isPrivate, sentences: undefined })
    stored.contextSites = { "example.com": false }
    expect(await readSite({ url: "https://example.com/" })).toMatchObject({ isPrivate: { on: true } })
    stored.privateLookups = "every"
    expect(await readSite({ url: "https://example.com/" })).toMatchObject({
      isPrivate: undefined,
      sentences: false,
    })
  })

  it("offers nothing in an incognito window, unless those do not count as private", async () => {
    bind("unblocked")
    expect(await readSite({ url: "https://example.com/", incognito: true })).toBeUndefined()
    stored.privateWindows = false
    expect(await readSite({ url: "https://example.com/", incognito: true })).toMatchObject({
      sentences: true,
    })
  })

  it("leaves out a server that answers no language", async () => {
    bind("unblocked", "all")
    stored.serverByLang = { de_en: ["https://0.example"] }
    expect(await readSite({ url: "https://example.com/" })).toMatchObject({ sentences: true })
  })

  it("switches the subtitles of a site with its own switch", async () => {
    stored.youtubeCaptions = false
    expect(await readSite({ url: "https://www.youtube.com/watch?v=a" })).toEqual({
      host: "www.youtube.com",
      name: "youtube.com",
      blocks: [],
      sentences: undefined,
      isPrivate: undefined,
      subtitles: { site: "youtube", on: false },
    })
  })

  it("is unset off the web", async () => {
    bind("unblocked")
    expect(await readSite({ url: "chrome-extension://abc/player.html" })).toBeUndefined()
    expect(await readSite({ url: "about:blank" })).toBeUndefined()
    expect(await readSite(undefined)).toBeUndefined()
  })
})
