import { describe, expect, it } from "vitest"
import { rounded } from "./card"

describe("rounded", () => {
  it("cuts each corner by the radius and curves through it", () => {
    const square = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ] as const
    expect(rounded(square, 2)).toBe(
      "M0,2Q0,0 2,0" + "L8,0Q10,0 10,2" + "L10,8Q10,10 8,10" + "L2,10Q0,10 0,8" + "Z",
    )
  })
})
