import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { getChipNames } from "./languages"
import { bindServer, getServerByLang, removeServer, type BoundServer } from "./servers"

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
