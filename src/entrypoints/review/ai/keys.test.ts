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

  it("goes back with Esc, and moves through the skipped words to flip Keep with Space", () => {
    expect(aiAction(key("Escape"))).toEqual({ kind: "back" })
    expect(aiAction(key("ArrowDown"))).toEqual({ kind: "move", step: 1 })
    expect(aiAction(key("KeyK"))).toEqual({ kind: "move", step: -1 })
    expect(aiAction(key("Space"))).toEqual({ kind: "keep" })
    expect(aiAction(key("Digit1"))).toBeUndefined()
  })

  it("steps through the cards with Shift, and leaves other keys to the browser", () => {
    expect(aiAction(key("KeyJ", { shiftKey: true }))).toEqual({ kind: "word", step: 1 })
    expect(aiAction(key("KeyC", { ctrlKey: true }))).toBeUndefined()
  })
})
