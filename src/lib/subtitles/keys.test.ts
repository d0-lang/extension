import { describe, expect, it } from "vitest"
import { steerActionOf } from "./keys"

const press = (code: string, init: Partial<KeyboardEvent> = {}, state = { picking: false, open: false }) =>
  steerActionOf(
    {
      code,
      defaultPrevented: false,
      repeat: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      shiftKey: false,
      ...init,
    } as KeyboardEvent,
    state,
  )

describe("steerActionOf", () => {
  it("moves between lines until a word is picked", () => {
    expect(press("KeyA")).toEqual({ kind: "line", jump: -1 })
    expect(press("KeyS")).toEqual({ kind: "again" })
    expect(press("KeyW")).toEqual({ kind: "pick" })
    expect(press("ArrowLeft")).toBeUndefined()
    expect(press("Escape")).toBeUndefined()
  })

  it("moves between words with one picked", () => {
    const picking = { picking: true, open: false }
    expect(press("KeyA", {}, picking)).toEqual({ kind: "word", side: "left" })
    expect(press("ArrowRight", {}, picking)).toEqual({ kind: "word", side: "right" })
    expect(press("KeyW", {}, picking)).toEqual({ kind: "lookUp" })
    expect(press("Escape", {}, picking)).toEqual({ kind: "back" })
  })

  it("leaves an open popover its keys", () => {
    expect(press("KeyA", {}, { picking: false, open: true })).toBeUndefined()
    expect(press("KeyA", {}, { picking: true, open: true })).toBeUndefined()
    expect(press("ArrowLeft", {}, { picking: true, open: true })).toEqual({ kind: "word", side: "left" })
    expect(press("ArrowLeft", {}, { picking: false, open: true })).toBeUndefined()
  })

  it("repeats only between words, and leaves keys with a modifier or already taken", () => {
    expect(press("KeyA", { repeat: true })).toBeUndefined()
    expect(press("KeyA", { repeat: true }, { picking: true, open: false })).toBeDefined()
    expect(press("KeyD", { altKey: true })).toBeUndefined()
    expect(press("Escape", { defaultPrevented: true }, { picking: true, open: false })).toBeUndefined()
  })
})
