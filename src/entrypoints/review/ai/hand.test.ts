import { describe, expect, it } from "vitest"
import { inHand, lean, tossWait } from "./hand"

describe("inHand", () => {
  it("shows every card of a small pile", () => {
    expect(inHand(3)).toEqual([0, 1, 2])
    expect(inHand(0)).toEqual([])
  })

  it("takes the top card off as one goes, and one from the pile in under the rest", () => {
    expect(inHand(7)).toEqual([2, 3, 4, 5, 6])
    expect(inHand(6)).toEqual([1, 2, 3, 4, 5])
  })
})

describe("lean", () => {
  it("fans the cards evenly about the middle", () => {
    expect([0, 1, 2].map((index) => lean(index, 3))).toEqual([-13, 0, 13])
    expect(lean(0, 1)).toBe(0)
  })
})

describe("tossWait", () => {
  it("lets a card go at once when the one before left a while ago", () => {
    expect(tossWait(1000, 900)).toBe(0)
  })

  it("keeps cards taken together apart, and never waits longer than a full hand takes", () => {
    expect(tossWait(1000, 1000)).toBe(50)
    expect(tossWait(1000, 1050)).toBe(100)
    expect(tossWait(1000, 5000)).toBe(200)
  })
})
