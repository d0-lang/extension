import { errAsync, okAsync, type ResultAsync } from "neverthrow"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { DictError, HandshakeOk } from "$lib/dict"
import { acceptServerLegal, removeServer, type AcceptedLegal, type BoundServer } from "$lib/storage"
import { checkOneServer } from "./check"

const URL_ = "https://dict.example"
const hash = (char: string) => char.repeat(64)

const accepted: AcceptedLegal = {
  privacyLink: `${URL_}/privacy`,
  privacyHash: hash("a"),
  tosLink: `${URL_}/tos`,
  tosHash: hash("b"),
}
const server: BoundServer = {
  url: URL_,
  key: "key",
  name: "Dict",
  languages: ["de_en"],
  verificationUrls: [],
  legal: accepted,
}
const changed: HandshakeOk = {
  url: URL_,
  key: "key",
  movedFrom: undefined,
  meta: {
    nonce: "",
    name: "Dict",
    languages: ["de_en"],
    verification_urls: [],
    features: [],
    legal: {
      privacy_link: accepted.privacyLink,
      privacy_hash: hash("c"),
      tos_link: accepted.tosLink,
      tos_hash: hash("b"),
    },
  } as unknown as HandshakeOk["meta"],
}

/** Runs while the check waits for the server, before it gets `answer`. */
let meanwhile: () => Promise<unknown>
let answer: () => ResultAsync<HandshakeOk, DictError>

vi.mock("$lib/storage/lock", () => ({ updateServers: <T>(update: () => Promise<T>) => update() }))
vi.mock("$lib/dict/labels", () => ({ refreshLabels: () => okAsync(undefined) }))
vi.mock("$lib/dict/handshake", () => ({
  handshake: async () => {
    await meanwhile()
    return answer()
  },
}))

let stored: Record<string, unknown> = {}

beforeEach(() => {
  stored = { servers: { [URL_]: server }, serverByLang: { de_en: [URL_] } }
  meanwhile = async () => {}
  answer = () => okAsync(changed)
  vi.stubGlobal("browser", {
    storage: {
      local: {
        get: async (key: string) => ({ [key]: stored[key] }),
        set: async (values: Record<string, unknown>) => {
          stored = { ...stored, ...values }
        },
      },
    },
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const pending = { ...accepted, privacyHash: hash("c") }

describe("checkOneServer", () => {
  it("pauses a server whose policies changed, keeping the accepted ones", async () => {
    const result = await checkOneServer(URL_)
    expect(result._unsafeUnwrap()?.kind).toBe("legal")
    expect(stored.servers).toMatchObject({ [URL_]: { legal: accepted } })
    expect(stored.serverIssues).toEqual({ [URL_]: { kind: "legal", pending } })
  })

  it("keeps policies the user accepts while it waits for the server", async () => {
    stored.serverIssues = { [URL_]: { kind: "legal", pending } }
    meanwhile = async () => acceptServerLegal(URL_, pending)
    expect((await checkOneServer(URL_))._unsafeUnwrap()?.kind).toBe("ok")
    expect(stored.servers).toMatchObject({ [URL_]: { legal: pending } })
    expect(stored.serverIssues).toEqual({})
  })

  it("leaves a server removed while it waits removed", async () => {
    meanwhile = async () => removeServer(URL_)
    expect((await checkOneServer(URL_))._unsafeUnwrap()?.kind).toBe("gone")
    expect(stored).toMatchObject({ servers: {}, serverByLang: {}, serverIssues: {} })
  })

  it("stores no issue for a server removed before its signature failed", async () => {
    meanwhile = async () => removeServer(URL_)
    answer = () => errAsync({ kind: "broken", message: "", verificationUrls: [], newKey: undefined })
    expect((await checkOneServer(URL_))._unsafeUnwrap()?.kind).toBe("gone")
    expect(stored.serverIssues).toEqual({})
  })
})
