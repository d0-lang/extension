import { describe, expect, it } from "vitest"
import { MAX_SHIFT_MS, shiftBy, shiftLabel, SHIFT_STEP_MS } from "./timing"

describe("shiftBy", () => {
  it("moves by the step, and no further than the furthest either way", () => {
    expect(shiftBy(0, -SHIFT_STEP_MS)).toBe(-100)
    expect(shiftBy(MAX_SHIFT_MS, SHIFT_STEP_MS)).toBe(MAX_SHIFT_MS)
    expect(shiftBy(-MAX_SHIFT_MS, -SHIFT_STEP_MS)).toBe(-MAX_SHIFT_MS)
  })
})

describe("shiftLabel", () => {
  it("says which way in words", () => {
    expect(shiftLabel(0)).toBe("0.0 s")
    expect(shiftLabel(1500)).toBe("1.5 s later")
    expect(shiftLabel(-100)).toBe("0.1 s earlier")
  })
})
