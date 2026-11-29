// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest"
import { openStretch } from "./stretch"

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("openStretch", () => {
  it("stops listening to the page when closed while audio is still held back", async () => {
    let resumes = 0
    let closed = false
    // A context the browser keeps from running until the viewer does something.
    vi.stubGlobal(
      "AudioContext",
      class {
        state = "suspended"
        resume = () => {
          resumes++
          return new Promise<void>(() => {})
        }
        close = () => {
          closed = true
          return Promise.resolve()
        }
      },
    )
    const stop = new AbortController()
    const opening = openStretch(document.createElement("video"), stop.signal)
    stop.abort()
    await expect(opening).rejects.toBeDefined()
    const before = resumes
    window.dispatchEvent(new Event("keydown"))
    window.dispatchEvent(new Event("pointerdown"))
    expect([resumes - before, closed]).toEqual([0, true])
  })
})
