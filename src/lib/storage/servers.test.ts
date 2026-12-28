import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { getChipNames } from "./languages"
import {
  bindServer,
  getServerByLang,
  removeServer,
  saveCheckedServer,
  setServerContext,
  type BoundServer,
} from "./servers"

vi.mock("./lock", () => ({ updateServers: <T>(update: () => Promise<T>) => update() }))

const A = "https://a.example"
const B = "https://b.example"
const MOVED = "https://moved.example"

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

const server = (url: string): BoundServer => ({
  url,
  key: "",
  name: url,
  languages: [],
  verificationUrls: [],
})

describe("getServerByLang", () => {
  it("reads a pair stored with one server as a list of one, and drops pairs without any", async () => {
    stored.serverByLang = { de_en: A, ja_en: [A, B], pl_en: [], fi_en: 3 }
    expect(await getServerByLang()).toEqual({ de_en: [A], ja_en: [A, B] })
  })

  it("reads nothing from a missing or null value", async () => {
    expect(await getServerByLang()).toEqual({})
    stored.serverByLang = null
    expect(await getServerByLang()).toEqual({})
  })
})

describe("setServerContext", () => {
  it("changes only that server's choice, and does not bring back a removed one", async () => {
    stored.servers = { [A]: server(A), [B]: server(B) }
    await setServerContext(server(A), "none")
    expect(stored.servers).toEqual({ [A]: { ...server(A), context: "none" }, [B]: server(B) })
    await removeServer(A)
    await setServerContext(server(A), "all")
    expect(stored.servers).toEqual({ [B]: server(B) })
  })
})

describe("setServerContext and bindServer", () => {
  it("leaves alone a server bound again with another key", async () => {
    stored.servers = { [A]: { ...server(A), key: "new" } }
    await setServerContext(server(A), "all")
    expect(stored.servers).toEqual({ [A]: { ...server(A), key: "new" } })
  })

  it("keep the stored choice when a save is told to, also after a move", async () => {
    stored.servers = { [A]: { ...server(A), context: "none" } }
    await bindServer({ ...server(A), context: "all" }, ["de_en"], undefined, true)
    expect(stored.servers).toEqual({ [A]: { ...server(A), context: "none" } })
    await bindServer({ ...server(MOVED), context: "all" }, ["de_en"], A, true)
    expect(stored.servers).toEqual({ [MOVED]: { ...server(MOVED), context: "none" } })
    await bindServer({ ...server(MOVED), context: "all" }, ["de_en"])
    expect(stored.servers).toEqual({ [MOVED]: { ...server(MOVED), context: "all" } })
  })

  it("do not keep a choice made for another key", async () => {
    stored.servers = { [A]: { ...server(A), key: "old", context: "all" } }
    await bindServer({ ...server(A), context: "none" }, ["de_en"], undefined, true)
    expect(stored.servers).toEqual({ [A]: { ...server(A), context: "none" } })
  })
})

describe("getChipNames", () => {
  it("reads nothing from a missing or null value", async () => {
    expect(await getChipNames()).toEqual({})
    stored.chipNames = null
    expect(await getChipNames()).toEqual({})
  })
})

describe("bindServer", () => {
  it("adds a server next to the ones a pair is on, and takes it off the pairs not selected", async () => {
    stored.serverByLang = { ja_en: [A], de_en: [B], pl_en: [B] }
    expect((await bindServer(server(B), ["ja_en", "de_en"])).isOk()).toBe(true)
    expect(stored.serverByLang).toEqual({ ja_en: [A, B], de_en: [B] })
  })

  it("keeps a server's place on a pair it already had", async () => {
    stored.serverByLang = { ja_en: [B, A] }
    expect((await bindServer(server(B), ["ja_en"])).isOk()).toBe(true)
    expect(stored.serverByLang).toEqual({ ja_en: [B, A] })
  })

  it("drops the names of pairs no longer selected", async () => {
    stored.serverByLang = { ja_en: [A], de_en: [A] }
    stored.chipNames = { [A]: { ja_en: "Jisho", de_en: "Duden" }, [B]: { ja_en: "Other" } }
    expect((await bindServer(server(A), ["ja_en"])).isOk()).toBe(true)
    expect(stored.chipNames).toEqual({ [A]: { ja_en: "Jisho" }, [B]: { ja_en: "Other" } })
  })

  it("puts a moved server in the old one's place, in the order and the names too", async () => {
    stored.servers = { [MOVED]: server(MOVED) }
    stored.serverByLang = { ja_en: [MOVED, B] }
    stored.languageOrder = [`ja_en ${B}`, `ja_en ${MOVED}`, "de_en"]
    stored.chipNames = { [MOVED]: { ja_en: "Jisho" } }
    expect((await bindServer(server(A), ["ja_en"], MOVED)).isOk()).toBe(true)
    expect(stored.serverByLang).toEqual({ ja_en: [A, B] })
    expect(stored.languageOrder).toEqual([`ja_en ${B}`, `ja_en ${A}`, "de_en"])
    expect(stored.chipNames).toEqual({ [A]: { ja_en: "Jisho" } })
    expect(stored.servers).toEqual({ [A]: server(A) })
  })
})

describe("saveCheckedServer", () => {
  it("sends none to a server that starts taking sentences, unless it is not known whether it did", async () => {
    const taking = (current: BoundServer) => ({ server: { ...current, features: ["context"] } })
    stored.servers = {
      [A]: { ...server(A), features: [], context: "unblocked" },
      [B]: { ...server(B), context: "all" },
    }
    await saveCheckedServer(server(A), taking)
    await saveCheckedServer(server(B), taking)
    expect(stored.servers).toMatchObject({ [A]: { context: "none" }, [B]: { context: "all" } })
  })

  it("keeps a server's trust as it moves off this computer, so words are held back until its review", async () => {
    const LOCAL = "http://localhost:8080"
    const move = async (url: string) => {
      stored.servers = { [LOCAL]: { ...server(LOCAL), features: ["context"], context: "all" } }
      await saveCheckedServer(server(LOCAL), (current) => ({ server: { ...current, url } }))
      return stored.servers
    }
    expect(await move("http://127.0.0.1:9000")).toMatchObject({ "http://127.0.0.1:9000": { context: "all" } })
    expect(await move(A)).toMatchObject({ [A]: { context: "all" } })
    stored.servers = {
      [LOCAL]: { ...server(LOCAL), context: "all", legal: null },
      [A]: { ...server(A), context: "none" },
    }
    stored.serverByLang = { de_en: [A], fr_en: [LOCAL] }
    await saveCheckedServer(server(LOCAL), (current) => ({
      server: { ...current, url: A, legal: undefined },
      issue: { kind: "legal" },
    }))
    expect(stored.servers).toMatchObject({ [A]: { context: "all" } })
    expect(stored.serverIssues).toEqual({ [A]: { kind: "legal" } })
    expect(stored.serverByLang).toEqual({ de_en: [A], fr_en: [A] })
  })

  it("keeps the trust of a moved server that starts taking sentences before its review", async () => {
    const LOCAL = "http://localhost:8080"
    stored.servers = { [LOCAL]: { ...server(LOCAL), features: [], context: "all", legal: null } }
    const issue = { kind: "legal" } as const
    await saveCheckedServer(server(LOCAL), (current) => ({
      server: { ...current, url: A, features: ["context"], legal: undefined },
      issue,
    }))
    expect(stored.servers).toMatchObject({ [A]: { context: "all" } })
    stored.servers = { [A]: { ...server(A), features: [], context: "all" } }
    await saveCheckedServer(server(A), (current) => ({
      server: { ...current, features: ["context"] },
      issue,
    }))
    expect(stored.servers).toMatchObject({ [A]: { context: "all" } })
  })

  it("keeps the choice for a server on this computer that starts taking sentences", async () => {
    const LOCAL = "http://localhost:8080"
    stored.servers = { [LOCAL]: { ...server(LOCAL), features: [], context: "all" } }
    await saveCheckedServer(server(LOCAL), (current) => ({ server: { ...current, features: ["context"] } }))
    expect(stored.servers).toMatchObject({ [LOCAL]: { context: "all" } })
  })

  it("keeps the choice and languages of a server already bound where another one moves", async () => {
    const takes = { features: ["context"] }
    stored.servers = {
      [A]: { ...server(A), ...takes, context: "all" },
      [MOVED]: { ...server(MOVED), ...takes, context: "none" },
    }
    stored.serverByLang = { de_en: [A], fr_en: [MOVED] }
    await saveCheckedServer(server(A), (current) => ({ server: { ...current, url: MOVED } }))
    expect(stored.servers).toMatchObject({ [MOVED]: { context: "none" } })
    expect(Object.keys(stored.servers as object)).toEqual([MOVED])
    expect(stored.serverByLang).toEqual({ de_en: [MOVED], fr_en: [MOVED] })
  })

  it("keeps the choice through a check in which the server does not list sentences", async () => {
    const listing = (features: Array<string>) => (current: BoundServer) => ({
      server: { ...current, features },
    })
    stored.servers = { [A]: { ...server(A), features: ["context"], context: "all" } }
    await saveCheckedServer(server(A), listing([]))
    await saveCheckedServer(server(A), listing([]))
    await saveCheckedServer(server(A), listing(["context"]))
    expect(stored.servers).toEqual({ [A]: { ...server(A), features: ["context"], context: "all" } })
  })

  it("sends none after a move to where the server was never asked about", async () => {
    stored.servers = {
      [A]: { ...server(A), features: [], context: "none", tookContext: true },
      [MOVED]: { ...server(MOVED), features: [], context: "unblocked" },
    }
    await saveCheckedServer(server(A), (current) => ({
      server: { ...current, url: MOVED, features: ["context"] },
    }))
    expect(stored.servers).toEqual({ [MOVED]: { ...server(MOVED), features: ["context"], context: "none" } })
  })

  it("keeps the policies accepted at the new address, and the old choice when none was made there", async () => {
    const legal = (hash: string) => ({ privacyLink: "p", privacyHash: hash, tosLink: "t", tosHash: "t" })
    const takes = { features: ["context"] }
    stored.servers = {
      [A]: { ...server(A), ...takes, context: "none", legal: legal("old") },
      [MOVED]: { ...server(MOVED), ...takes, legal: legal("new") },
    }
    await saveCheckedServer(server(A), (current) => ({
      server: { ...current, url: MOVED },
      issue: current.legal?.privacyHash === "new" ? undefined : { kind: "legal" },
    }))
    expect(stored.servers).toEqual({
      [MOVED]: { ...server(MOVED), ...takes, context: "none", legal: legal("new") },
    })
    expect(stored.serverIssues).toEqual({})
  })

  it("saves the new record and its issue in one write, on the languages mapped now", async () => {
    stored.servers = { [A]: server(A) }
    stored.serverByLang = { ja_en: [B, A] }
    const writes = vi.spyOn(browser.storage.local, "set")
    const saved = await saveCheckedServer(server(A), (current) => ({
      server: { ...current, name: "New" },
      issue: { kind: "legal" },
    }))
    expect(saved._unsafeUnwrap()).toBe(true)
    expect(writes).toHaveBeenCalledTimes(1)
    expect(stored.servers).toEqual({ [A]: { ...server(A), name: "New" } })
    expect(stored.serverIssues).toEqual({ [A]: { kind: "legal" } })
    expect(stored.serverByLang).toEqual({ ja_en: [B, A] })
  })

  it("clears the issue when the check found none", async () => {
    stored.servers = { [A]: server(A) }
    stored.serverIssues = { [A]: { kind: "broken" }, [B]: { kind: "broken" } }
    await saveCheckedServer(server(A), (current) => ({ server: current }))
    expect(stored.serverIssues).toEqual({ [B]: { kind: "broken" } })
  })

  it("does not bring back a server removed during the check, or touch one bound again with another key", async () => {
    stored.serverByLang = { ja_en: [B] }
    const update = vi.fn((current: BoundServer) => ({ server: current }))
    expect((await saveCheckedServer(server(A), update))._unsafeUnwrap()).toBe(false)
    expect(stored.servers).toBeUndefined()

    stored.servers = { [A]: { ...server(A), key: "other" } }
    expect((await saveCheckedServer(server(A), update))._unsafeUnwrap()).toBe(false)
    expect(update).not.toHaveBeenCalled()
  })

  it("moves the server, with its issue at the new address", async () => {
    stored.servers = { [MOVED]: server(MOVED) }
    stored.serverByLang = { ja_en: [MOVED, B] }
    await saveCheckedServer(server(MOVED), (current) => ({
      server: { ...current, url: A },
      issue: { kind: "legal" },
    }))
    expect(stored.serverByLang).toEqual({ ja_en: [A, B] })
    expect(Object.keys(stored.servers as object)).toEqual([A])
    expect(stored.serverIssues).toEqual({ [A]: { kind: "legal" } })
  })
})

describe("removeServer", () => {
  it("takes the server off its pairs, keeping the others on them, and drops its names", async () => {
    stored.servers = { [A]: server(A), [B]: server(B) }
    stored.serverByLang = { ja_en: [A, B], de_en: [A] }
    stored.chipNames = { [A]: { ja_en: "Jisho" } }
    expect((await removeServer(A)).isOk()).toBe(true)
    expect(stored.serverByLang).toEqual({ ja_en: [B] })
    expect(stored.chipNames).toEqual({})
    expect(stored.servers).toEqual({ [B]: server(B) })
  })
})
