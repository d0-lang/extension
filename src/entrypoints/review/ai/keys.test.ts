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

  it("steps through the cards with Shift, and leaves other keys to the browser", () => {
    expect(aiAction(key("KeyJ", { shiftKey: true }))).toEqual({ kind: "word", step: 1 })
    expect(aiAction(key("KeyJ"))).toBeUndefined()
    expect(aiAction(key("KeyC", { ctrlKey: true }))).toBeUndefined()
  })
})
