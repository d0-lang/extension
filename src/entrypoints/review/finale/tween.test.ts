import { afterEach, describe, expect, it, vi } from "vitest"
import { at, bezier, poseAt, tween } from "./tween"

describe("bezier", () => {
  it("starts at 0 and ends at 1", () => {
    const ease = bezier(0.2, 0.8, 0.3, 1)
    expect(ease(0)).toBeCloseTo(0)
    expect(ease(1)).toBeCloseTo(1)
  })

  it("matches a straight line for linear control points", () => {
    expect(bezier(0.25, 0.25, 0.75, 0.75)(0.4)).toBeCloseTo(0.4)
  })

  it("is ahead of linear for an ease-out", () => {
    expect(bezier(0, 0, 0.58, 1)(0.3)).toBeGreaterThan(0.3)
  })
})

describe("poseAt", () => {
  const keys = [at(0, [100, 100, 100], 0, 0, 0), at(0.5, [50, 50, 50], 10, -10), at(1, [0, 0, 0], 20, -20)]

  it("gives the keys at their own times", () => {
    expect(poseAt(keys, 0)).toMatchObject({ bottom: 100, x: 0, opacity: 0 })
    expect(poseAt(keys, 0.5)).toMatchObject({ bottom: 50, x: 10, opacity: 1 })
    expect(poseAt(keys, 1)).toMatchObject({ bottom: 0, x: 20, y: -20 })
  })

  it("goes between the two keys around the time", () => {
    expect(poseAt(keys, 0.75)).toMatchObject({ top: 25, height: 25, x: 15, y: -15 })
  })

  it("follows the easing of the key it leaves", () => {
    const eased = [at(0, [0, 0, 0], 0, 0, 1, (t) => t * t), at(1, [0, 0, 0], 100, 0)]
    expect(poseAt(eased, 0.5).x).toBe(25)
  })
})

describe("tween", () => {
  const keys = [at(0, [0, 0, 0], 0, 0), at(1, [0, 0, 0], 10, 0)]

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("rejects when a frame fails to draw, instead of never ending", async () => {
    vi.stubGlobal("requestAnimationFrame", (step: FrameRequestCallback) =>
      setTimeout(() => step(performance.now())),
    )
    const draw = () => {
      throw new Error("no stage")
    }
    await expect(tween(keys, 50, draw, new AbortController().signal)).rejects.toThrow("no stage")
  })
})
