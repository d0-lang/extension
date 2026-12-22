import { okAsync } from "neverthrow"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { AcceptedLegal, BoundServer, PendingLegal, ServerIssues } from "$lib/storage"
import { acceptFromPopover, legalReview } from "./legal"

const URL_ = "https://dict.example"
const hash = (char: string) => char.repeat(64)

const accepted: AcceptedLegal = {
  privacyLink: `${URL_}/privacy`,
  privacyHash: hash("a"),
  tosLink: `${URL_}/tos`,
  tosHash: hash("b"),
}
const pending: PendingLegal = { ...accepted, privacyHash: hash("c"), privacyChange: "Kept for 30 days." }

const stored = vi.hoisted(() => ({
  server: undefined as BoundServer | undefined,
  issues: {} as ServerIssues,
  checked: [] as Array<string>,
  checkKind: "legal" as string,
  acceptedWith: [] as Array<unknown>,
}))

vi.mock("$lib/storage", () => ({
  getStoredServer: async () => stored.server,
  getServerIssues: async () => stored.issues,
  acceptServerLegal: (url: string, legal: unknown) => {
    stored.acceptedWith.push([url, legal])
    return okAsync(true)
  },
}))

vi.mock("./check", () => ({
  checkOneServer: (url: string) => {
    stored.checked.push(url)
    return okAsync({ kind: stored.checkKind, name: "Dict", url })
  },
}))

const server = (legal: AcceptedLegal | null): BoundServer => ({
  url: URL_,
  key: "key",
  name: "Dict",
  languages: ["de_en"],
  verificationUrls: [],
  legal,
})

beforeEach(() => {
  const session: Record<string, unknown> = {}
  vi.stubGlobal("browser", {
    storage: {
      session: {
        get: async (key: string) => ({ [key]: session[key] }),
        set: async (items: Record<string, unknown>) => Object.assign(session, items),
      },
    },
  })
  stored.server = server(accepted)
  stored.issues = { [URL_]: { kind: "legal", pending } }
  stored.checked = []
  stored.checkKind = "legal"
  stored.acceptedWith = []
})

describe("legalReview", () => {
  it("names the changed documents after the signed metadata confirms the change", async () => {
    expect(await legalReview(URL_)).toEqual({
      url: URL_,
      serverName: "Dict",
      documents: ["privacy"],
      pending,
    })
    expect(stored.checked).toEqual([URL_])
  })

  it("fetches metadata for a server at most once in 5 minutes, and still shows what is waiting", async () => {
    const first = await legalReview(URL_)
    expect(await legalReview(URL_)).toEqual(first)
    expect(stored.checked).toEqual([URL_])
    stored.issues = {}
    expect(await legalReview(URL_)).toBeUndefined()
    expect(stored.checked).toEqual([URL_])
  })

  it("shares one fetch between lookups refused together", async () => {
    const [first, second] = await Promise.all([legalReview(URL_), legalReview(URL_)])
    expect(first?.documents).toEqual(["privacy"])
    expect(second).toEqual(first)
    expect(stored.checked).toEqual([URL_])
  })

  it("is unset when storage fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    browser.storage.session.get = () => Promise.reject(new Error("no storage"))
    expect(await legalReview(URL_)).toBeUndefined()
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it("is unset when the metadata shows no change", async () => {
    stored.checkKind = "ok"
    stored.issues = {}
    expect(await legalReview(URL_)).toBeUndefined()
  })

  it("leaves policies a server added to settings", async () => {
    stored.server = server(null)
    expect(await legalReview(URL_)).toEqual({
      url: URL_,
      serverName: "Dict",
      documents: [],
      pending: undefined,
    })
  })
})

describe("acceptFromPopover", () => {
  const message = { type: "legal:accept", url: URL_ } as const

  it("accepts the policies still waiting", async () => {
    const result = await acceptFromPopover({ ...message, privacyHash: hash("c"), tosHash: hash("b") })
    expect(result).toBe(true)
    expect(stored.acceptedWith).toEqual([[URL_, pending]])
  })

  it("refuses policies other than the ones waiting", async () => {
    const result = await acceptFromPopover({ ...message, privacyHash: hash("d"), tosHash: hash("b") })
    expect(result).toBe(false)
    expect(stored.acceptedWith).toEqual([])
  })
})
