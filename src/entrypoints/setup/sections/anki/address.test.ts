import { describe, expect, it } from "vitest"
import { DEFAULT_ANKI_URL } from "$lib/anki/connect"
import { ankiAddress, isPlainRemote } from "./address"

describe("ankiAddress", () => {
  it("is the default address for an empty one", () => {
    expect(ankiAddress("  ")).toBe(DEFAULT_ANKI_URL)
  })

  it("adds http and the add-on's port to a bare host", () => {
    expect(ankiAddress("192.168.1.20")).toBe("http://192.168.1.20:8765")
    expect(ankiAddress("localhost:9000")).toBe("http://localhost:9000")
    expect(ankiAddress("localhost/anki:9000")).toBe("http://localhost:8765/anki:9000")
    expect(ankiAddress("[::1]")).toBe("http://[::1]:8765")
  })

  it("keeps a typed scheme, port and path", () => {
    expect(ankiAddress("https://anki.example.org/")).toBe("https://anki.example.org")
    expect(ankiAddress("http://127.0.0.1:8766")).toBe("http://127.0.0.1:8766")
    expect(ankiAddress("https://example.org/anki/")).toBe("https://example.org/anki")
  })

  it("is unset for what is not an http address", () => {
    expect(ankiAddress("ftp://example.org")).toBeUndefined()
    expect(ankiAddress("http://user:pass@example.org")).toBeUndefined()
    expect(ankiAddress("not a host")).toBeUndefined()
  })
})

describe("isPlainRemote", () => {
  it("is true for http to another computer", () => {
    expect(isPlainRemote("http://192.168.1.20:8765")).toBe(true)
  })

  it("is false for this computer or https", () => {
    expect(isPlainRemote(DEFAULT_ANKI_URL)).toBe(false)
    expect(isPlainRemote("http://localhost:8765")).toBe(false)
    expect(isPlainRemote("http://[::1]:8765")).toBe(false)
    expect(isPlainRemote("https://anki.example.org")).toBe(false)
  })
})
