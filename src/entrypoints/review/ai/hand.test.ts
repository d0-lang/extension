import { describe, expect, it } from "vitest"
import { flight, inHand, lean, tossLeft, tossWait } from "./hand"

/** The hand after each card sent of `count`. */
const hands = (count: number) => Array.from({ length: count + 1 }, (_, sent) => inHand(count - sent, count))

describe("inHand", () => {
  it("shows every card of a small pile, and loses one for each sent", () => {
    expect(hands(3)).toEqual([3, 2, 1, 0])
    expect(inHand(0, 0)).toBe(0)
  })

  it("thins evenly with a big pile, and is empty only once all are sent", () => {
    const shown = hands(100)
    expect(shown[0]).toBe(5)
    expect(shown[20]).toBe(4)
    expect(shown[60]).toBe(2)
    expect(shown[99]).toBe(1)
    expect(shown[100]).toBe(0)
  })
})

describe("lean", () => {
  it("fans the cards evenly about the middle", () => {
    expect([0, 1, 2].map((index) => lean(index, 3))).toEqual([-13, 0, 13])
    expect(lean(0, 1)).toBe(0)
  })
})

describe("flight", () => {
  it("starts as the card stands, and ends out of sight", () => {
    expect(flight(13, 0)).toEqual({ transform: "rotate(13deg) translateY(0px)", opacity: 1 })
    expect(flight(13, 1).opacity).toBe(0)
  })
})

describe("tossWait and tossLeft", () => {
  it("lets a card go at once when the one before left a while ago", () => {
    expect(tossWait(1000, 900)).toBe(0)
  })

  it("keeps cards taken together apart, and never waits longer than a full hand takes", () => {
    expect(tossWait(1000, 1000)).toBe(35)
    expect(tossWait(1000, 1035)).toBe(70)
    expect(tossWait(1000, 5000)).toBe(140)
  })

  it("says how long until the last one is gone", () => {
    expect(tossLeft(1000, 1100)).toBe(320)
    expect(tossLeft(1000, -Infinity)).toBe(0)
  })
})
