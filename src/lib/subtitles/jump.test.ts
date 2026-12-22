import { describe, expect, it } from "vitest"
import type { Cue } from "./cues"
import { jumpOf, jumpTime } from "./jump"

const cue = (text: string, startMs: number, endMs: number): Cue => ({ startMs, endMs, text })
const cues = [cue("Raz", 1000, 2000), cue("Dwa", 2000, 3000), cue("Trzy", 9000, 10_000)]

describe("jumpTime", () => {
  it("leads from the line showing to the one before, itself and the next", () => {
    expect(jumpTime(cues, 2500, -1)).toBe(1005)
    expect(jumpTime(cues, 2500, 0)).toBe(2005)
    expect(jumpTime(cues, 2500, 1)).toBe(9005)
  })

  it("goes on back from where a jump landed", () => {
    expect(jumpTime(cues, 2005, -1)).toBe(1005)
  })

  it("takes a line held after it ended as the one showing", () => {
    expect(jumpTime(cues, 4000, -1)).toBe(1005)
    expect(jumpTime(cues, 4000, 0)).toBe(2005)
  })

  it("goes back to the last line said once none shows", () => {
    expect(jumpTime(cues, 8000, -1)).toBe(2005)
    expect(jumpTime(cues, 8000, 0)).toBe(2005)
    expect(jumpTime(cues, 8000, 1)).toBe(9005)
  })

  it("leads nowhere past either end", () => {
    expect(jumpTime(cues, 1500, -1)).toBeUndefined()
    expect(jumpTime(cues, 9500, 1)).toBeUndefined()
    expect(jumpTime(cues, 500, -1)).toBeUndefined()
    expect(jumpTime(cues, 500, 0)).toBeUndefined()
    expect(jumpTime(cues, 500, 1)).toBe(1005)
    expect(jumpTime([], 500, 1)).toBeUndefined()
  })
})

describe("jumpOf", () => {
  const press = (code: string, init: Partial<KeyboardEvent> = {}) =>
    jumpOf({
      code,
      repeat: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      shiftKey: false,
      ...init,
    } as KeyboardEvent)

  it("knows A, S and D by where they are", () => {
    expect(press("KeyA")).toBe(-1)
    expect(press("KeyS")).toBe(0)
    expect(press("KeyD")).toBe(1)
    expect(press("KeyF")).toBeUndefined()
  })

  it("leaves held keys and ones with a modifier", () => {
    expect(press("KeyA", { repeat: true })).toBeUndefined()
    expect(press("KeyS", { ctrlKey: true })).toBeUndefined()
    expect(press("KeyD", { altKey: true })).toBeUndefined()
  })
})
