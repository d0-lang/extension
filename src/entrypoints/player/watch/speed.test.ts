import { describe, expect, it } from "vitest"
import { MAX_SPEED, MIN_SPEED, speedBy, speedLabel, SPEED_STEP } from "./speed"

describe("speedBy", () => {
  it("moves by the step, and no further than the slowest or the fastest", () => {
    expect(speedBy(1, -SPEED_STEP)).toBe(0.95)
    expect(speedBy(MAX_SPEED, SPEED_STEP)).toBe(MAX_SPEED)
    expect(speedBy(MIN_SPEED, -SPEED_STEP)).toBe(MIN_SPEED)
  })
})

describe("speedBy there and back", () => {
  it("ends at the usual speed exactly", () => {
    let speed = 1
    for (const by of [...Array(7).fill(-SPEED_STEP), ...Array(7).fill(SPEED_STEP)]) {
      speed = speedBy(speed, by)
    }
    expect(speed).toBe(1)
  })
})

describe("speedLabel", () => {
  it("says the speed without trailing zeros", () => {
    expect(speedLabel(1)).toBe("1×")
    expect(speedLabel(1.25)).toBe("1.25×")
    expect(speedLabel(0.5)).toBe("0.5×")
  })
})
