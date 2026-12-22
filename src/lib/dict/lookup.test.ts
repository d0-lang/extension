import { errAsync, okAsync } from "neverthrow"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { legalChangedError } from "./errors"
import { lookupWord } from "./lookup"

const A = "https://a.example"
const B = "https://b.example"
const entry = { lemma: "Haus" }

const net = vi.hoisted(() => ({ asked: [] as Array<string>, refusing: [] as Array<string> }))

vi.mock("./api", () => ({
  lookup: (url: string) => {
    net.asked.push(url)
    return net.refusing.includes(url) ? errAsync(legalChangedError(url)) : okAsync({ entries: [entry] })
  },
}))

beforeEach(() => {
  net.asked = []
  net.refusing = [A]
  const server = (url: string) => ({ url, key: "", name: url, languages: ["de_en"], verificationUrls: [] })
  const stored: Record<string, unknown> = {
    servers: { [A]: server(A), [B]: server(B) },
    serverByLang: { de_en: [A, B] },
  }
  vi.stubGlobal("browser", {
    storage: { local: { get: async (key: string) => ({ [key]: stored[key] }) } },
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const search = (hasReview: (url: string) => Promise<boolean>) =>
  lookupWord("Haus", { pinned: undefined, detected: [], lastWorked: undefined }, undefined, false, hasReview)

describe("lookupWord, when a server refuses over changed policies", () => {
  it("stops there when the user has something to review", async () => {
    const result = await search(async () => true)
    expect(result._unsafeUnwrapErr()).toMatchObject({ kind: "legal-changed", url: A })
    expect(net.asked).toEqual([A])
  })

  it("asks the next server when there is nothing to review", async () => {
    const result = await search(async () => false)
    expect(result._unsafeUnwrap()).toMatchObject({ server: B, entries: [entry] })
    expect(net.asked).toEqual([A, B])
  })

  it("reports the refusal when no other server answers", async () => {
    net.refusing = [A, B]
    const result = await search(async () => false)
    expect(result._unsafeUnwrapErr()).toMatchObject({ kind: "legal-changed", url: A })
  })
})
