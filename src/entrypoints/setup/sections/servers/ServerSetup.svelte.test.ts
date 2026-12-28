import { okAsync } from "neverthrow"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { HandshakeOk } from "$lib/dict"
import { getServers, removeServer, saveCheckedServer, setServerContext, type BoundServer } from "$lib/storage"
import { ServerSetup } from "./ServerSetup.svelte"

vi.mock("$lib/storage/lock", () => ({ updateServers: <T>(update: () => Promise<T>) => update() }))
vi.mock("$lib/dict", async (original) => ({
  ...(await original<typeof import("$lib/dict")>()),
  refreshLabels: () => okAsync(undefined),
}))

const URL_A = "https://a.example"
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

/** A server with policies, which answers German. */
const handshake = (features: Array<string>, key: string) =>
  ({
    url: URL_A,
    key,
    meta: {
      name: "A",
      languages: ["de_en"],
      verification_urls: [],
      features,
      legal: { privacy_link: "p", privacy_hash: "p", tos_link: "t", tos_hash: "t" },
    },
  }) as unknown as HandshakeOk

const review = async (features: Array<string>, key = "key"): Promise<ServerSetup> => {
  const setup = new ServerSetup()
  await setup.load()
  setup.openAdd()
  setup.acceptDraft(handshake(features, key))
  setup.selected = { de_en: true }
  setup.privacyUnderstood = true
  return setup
}

const saved = async (): Promise<BoundServer | undefined> => (await getServers())[URL_A]

describe("ServerSetup, on which sites a server gets sentences from", () => {
  it("asks when adding a server that takes them, and not when editing it", async () => {
    const adding = await review(["context"])
    expect([adding.asksContext, adding.context]).toEqual([true, "unblocked"])
    await adding.save()
    expect((await review(["context"])).asksContext).toBe(false)
  })

  it("sends none to a server that starts taking them after it was added", async () => {
    const adding = await review([])
    expect(adding.asksContext).toBe(false)
    await adding.save()
    await saveCheckedServer({ url: URL_A, key: "key" }, (current) => ({
      server: { ...current, features: ["context"] },
    }))
    expect((await saved())?.context).toBe("none")
  })

  it("keeps a choice made in another tab while the edit was open", async () => {
    await (await review(["context"])).save()
    const editing = await review(["context"])
    await setServerContext({ url: URL_A, key: "key" }, "none")
    await editing.save()
    expect((await saved())?.context).toBe("none")
  })

  it("keeps the choice when the server was removed while the edit was open", async () => {
    await (await review(["context"])).save()
    await setServerContext({ url: URL_A, key: "key" }, "none")
    const editing = await review(["context"])
    // Without a `load`, as the save can come before the page hears of it.
    await removeServer(URL_A)
    await editing.save()
    expect((await saved())?.context).toBe("none")
  })

  it("keeps the last choice when it was changed and the server removed while the edit was open", async () => {
    await (await review(["context"])).save()
    const editing = await review(["context"])
    await setServerContext({ url: URL_A, key: "key" }, "none")
    await editing.load()
    await removeServer(URL_A)
    await editing.load()
    await editing.save()
    expect((await saved())?.context).toBe("none")
  })

  it("asks again for another key at the same address, and saves the choice shown", async () => {
    await (await review(["context"])).save()
    await setServerContext({ url: URL_A, key: "key" }, "none")
    const replacing = await review(["context"], "new")
    expect([replacing.asksContext, replacing.context]).toEqual([true, "none"])
    await setServerContext({ url: URL_A, key: "key" }, "all")
    await replacing.save()
    expect(await saved()).toMatchObject({ key: "new", context: "none" })
  })

  it("sends none to another key that does not take them yet", async () => {
    await (await review(["context"])).save()
    await (await review([], "new")).save()
    expect(await saved()).toMatchObject({ key: "new", context: "none" })
  })
})

describe("ServerSetup, for a server on this computer", () => {
  const LOCAL = "http://localhost:8080"
  const local = (over: object = {}) => {
    const { meta, ...rest } = handshake(["context"], "key")
    return { ...rest, meta: { ...meta, legal: undefined }, url: LOCAL, ...over } as unknown as HandshakeOk
  }
  const accept = async (draft: HandshakeOk) => {
    const setup = new ServerSetup()
    await setup.load()
    setup.openAdd()
    setup.acceptDraft(draft)
    setup.selected = { de_en: true }
    return setup
  }

  it("needs no policies, wait or tick, and trusts it", async () => {
    const adding = await accept(local())
    expect([adding.testingOnly, adding.legalLock.locked, adding.needsPrivacyTick]).toEqual([
      false,
      false,
      false,
    ])
    expect([adding.asksContext, adding.context]).toEqual([true, "all"])
    await adding.save()
    expect((await getServers())[LOCAL]).toMatchObject({ context: "all", legal: null })
  })

  it("needs no tick when it has policies either, new or changed", async () => {
    const legal = { privacy_link: "p", privacy_hash: "p", tos_link: "t", tos_hash: "t" }
    const withLegal = (hash: string) => {
      const draft = local()
      return { ...draft, meta: { ...draft.meta, legal: { ...legal, privacy_hash: hash } } } as HandshakeOk
    }
    const adding = await accept(withLegal("a"))
    expect(adding.needsPrivacyTick).toBe(false)
    await adding.save()
    const editing = await accept(withLegal("b"))
    expect([editing.changedDocuments, editing.needsPrivacyTick]).toEqual([["privacy"], false])
  })

  it("asks everything again once it has moved off this computer", async () => {
    await (await accept(local())).save()
    const moved = await accept(local({ url: URL_A, movedFrom: LOCAL }))
    expect([moved.testingOnly, moved.legalLock.locked]).toEqual([true, true])
    expect([moved.asksContext, moved.context, moved.needsPrivacyTick]).toEqual([true, "none", true])
    moved.closeDialog()

    const legal = { privacy_link: "p", privacy_hash: "p", tos_link: "t", tos_hash: "t" }
    const withLegal = (over: object) => {
      const draft = local(over)
      return { ...draft, meta: { ...draft.meta, legal } } as HandshakeOk
    }
    await (await accept(withLegal({}))).save()
    const policied = await accept(withLegal({ url: URL_A, movedFrom: LOCAL }))
    expect([policied.context, policied.needsPrivacyTick]).toEqual(["unblocked", true])

    // As a background check stores it.
    stored.servers = { [URL_A]: { ...(await getServers())[LOCAL], url: URL_A, legal: undefined } }
    const found = await accept(withLegal({ url: URL_A }))
    expect([found.asksContext, found.context, found.needsPrivacyTick]).toEqual([true, "unblocked", true])
    found.privacyUnderstood = true
    await found.save()
    expect(await saved()).toMatchObject({ context: "unblocked", legal: { privacyHash: "p" } })
  })
})
