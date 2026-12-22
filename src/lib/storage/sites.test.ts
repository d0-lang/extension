import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { blockContextSite, blockedSitesOf, isSiteBlocked, unblockSites } from "./sites"

vi.mock("./lock", () => ({ updateSites: <T>(update: () => Promise<T>) => update() }))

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

describe("blockedSitesOf", () => {
  it("finds the entries a host falls under, the widest first", async () => {
    stored.contextSites = { "mail.google.com": false, "google.com": false, "example.com": true }
    expect(await blockedSitesOf("mail.google.com")).toEqual(["google.com", "mail.google.com"])
    expect(await blockedSitesOf("notgoogle.com")).toEqual([])
    expect(await blockedSitesOf("example.com")).toEqual([])
  })

  it("takes a host with a dot at its end for the same site", async () => {
    stored.contextSites = { "google.com": false }
    expect(await isSiteBlocked("mail.google.com.")).toBe(true)
  })
})

describe("unblockSites", () => {
  it("removes the entries it is given, and no other", async () => {
    stored.contextSites = { "a.mail.google.com": false, "mail.google.com": false, "google.com": false }
    await unblockSites(["google.com", "a.mail.google.com"])
    expect(stored.contextSites).toEqual({ "mail.google.com": false })
    expect(await isSiteBlocked("a.mail.google.com")).toBe(true)
  })

  it("leaves a subdomain's own block once the site around it is blocked and unblocked", async () => {
    stored.contextSites = { "mail.google.com": false }
    await blockContextSite("google.com")
    await unblockSites(["google.com"])
    expect(stored.contextSites).toEqual({ "mail.google.com": false })
  })
})
