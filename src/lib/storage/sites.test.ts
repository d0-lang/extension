import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { blockContextSite, blockedSiteOf, isSiteBlocked, unblockSite } from "./sites"

let stored: Record<string, unknown> = {}

beforeEach(() => {
  stored = {}
  vi.stubGlobal("browser", {
    storage: {
      local: {
        get: (key: string) => Promise.resolve({ [key]: stored[key] }),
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

describe("blockedSiteOf", () => {
  it("finds the entry a host falls under, the widest first", async () => {
    stored.contextSites = { "mail.google.com": false, "google.com": false, "example.com": true }
    expect(await blockedSiteOf("mail.google.com")).toBe("google.com")
    expect(await blockedSiteOf("notgoogle.com")).toBeUndefined()
    expect(await blockedSiteOf("example.com")).toBeUndefined()
  })
})

describe("unblockSite", () => {
  it("removes every entry the host falls under, and no other", async () => {
    stored.contextSites = { "mail.google.com": false, "google.com": false, "docs.google.com": false }
    await unblockSite("mail.google.com")
    expect(stored.contextSites).toEqual({ "docs.google.com": false })
    expect(await isSiteBlocked("mail.google.com")).toBe(false)
  })

  it("undoes a block from a page on www", async () => {
    await blockContextSite("www.example.com")
    expect(await isSiteBlocked("www.example.com")).toBe(true)
    await unblockSite("www.example.com")
    expect(stored.contextSites).toEqual({})
  })
})
