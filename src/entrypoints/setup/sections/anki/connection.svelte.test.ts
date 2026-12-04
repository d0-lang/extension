import { errAsync, okAsync } from "neverthrow"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { AnkiTarget } from "$lib/anki/connect"

const A = "http://192.168.1.20:8765"
const B = "http://192.168.1.30:8765"

let target: AnkiTarget = { url: A, key: undefined }
const setAnkiKey = vi.fn((url: string, key: string | undefined) => {
  if (url === target.url) {
    target = { url, key }
  }
  return Promise.resolve()
})

vi.mock("$lib/storage", () => ({ getAnkiTarget: () => Promise.resolve(target), setAnkiKey }))
vi.mock("$lib/anki/note-type", () => ({ ensureNoteType: () => okAsync(undefined) }))
vi.mock("$lib/anki/connect", () => ({
  requestPermission: () => okAsync({ needsKey: true }),
  deckNames: (asked: AnkiTarget) =>
    asked.key === undefined
      ? errAsync({ kind: "key", message: "valid api key must be provided" })
      : okAsync(["Default"]),
}))

const { AnkiConnection } = await import("./connection.svelte")

beforeEach(() => {
  target = { url: A, key: undefined }
  setAnkiKey.mockClear()
})

describe("AnkiConnection", () => {
  it("stores a key for the address that asked for it", async () => {
    const connection = new AnkiConnection()
    await connection.check()
    expect(connection.status).toEqual({ kind: "key", url: A })
    await connection.connect("secret")
    expect(setAnkiKey).toHaveBeenCalledWith(A, "secret")
    expect(connection.status).toEqual({ kind: "connected", decks: ["Default"] })
  })

  it("drops a key typed for an address another tab changed meanwhile, and asks again", async () => {
    const connection = new AnkiConnection()
    await connection.check()
    target = { url: B, key: undefined }
    await connection.connect("secret")
    expect(setAnkiKey).not.toHaveBeenCalled()
    expect(connection.status).toEqual({ kind: "key", url: B })
  })
})
