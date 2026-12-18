// @vitest-environment happy-dom
import { describe, expect, it } from "vitest"
import { aiAction } from "./keys"

const key = (code: string, extra: KeyboardEventInit = {}) => new KeyboardEvent("keydown", { code, ...extra })

describe("aiAction", () => {
  it("goes on with Enter, sends all with Ctrl + Enter, and edits with E", () => {
    expect(aiAction(key("Enter"))).toEqual({ kind: "go" })
    expect(aiAction(key("NumpadEnter", { ctrlKey: true }))).toEqual({ kind: "all" })
    expect(aiAction(key("KeyE"))).toEqual({ kind: "edit" })
  })

  it("goes back with Esc, and flips Keep on a skipped word with its number", () => {
    expect(aiAction(key("Escape"))).toEqual({ kind: "back" })
    expect(aiAction(key("Digit1"))).toEqual({ kind: "keep", index: 0 })
    expect(aiAction(key("Numpad9"))).toEqual({ kind: "keep", index: 8 })
    expect(aiAction(key("Digit0"))).toBeUndefined()
  })

  it("steps through the cards with Shift, and leaves other keys to the browser", () => {
    expect(aiAction(key("KeyJ", { shiftKey: true }))).toEqual({ kind: "word", step: 1 })
    expect(aiAction(key("KeyJ"))).toBeUndefined()
    expect(aiAction(key("KeyC", { ctrlKey: true }))).toBeUndefined()
  })
})
