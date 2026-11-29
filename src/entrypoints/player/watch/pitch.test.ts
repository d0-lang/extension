import { afterEach, describe, expect, it, vi } from "vitest"
import { PitchCorrection, type Corrected } from "./pitch"

afterEach(() => {
  vi.restoreAllMocks()
})

/** A correction whose library starts or fails when told to. */
const held = () => {
  const followed: Array<number> = []
  let opened = 0
  let closed = false
  let start = () => {}
  let fail = () => {}
  const pitch = new PitchCorrection({} as HTMLVideoElement, () => {
    opened++
    return new Promise<Corrected>((resolve, reject) => {
      start = () => resolve({ follow: (speed) => followed.push(speed), close: () => void (closed = true) })
      fail = () => reject(new Error("blocked"))
    })
  })
  return {
    pitch,
    followed,
    opened: () => opened,
    closed: () => closed,
    start: () => start(),
    fail: () => fail(),
  }
}

const settle = () => new Promise((done) => setTimeout(done))

describe("PitchCorrection", () => {
  it("loads nothing at the usual speed", async () => {
    const { pitch, opened } = held()
    await pitch.follow(1)
    expect(opened()).toBe(0)
  })

  it("starts once, and takes the speed as it is by then", async () => {
    const { pitch, opened, followed, start } = held()
    void pitch.follow(0.75)
    void pitch.follow(0.9)
    start()
    await settle()
    expect([opened(), new Set(followed)]).toEqual([1, new Set([0.9])])
    await pitch.follow(1)
    expect(followed.at(-1)).toBe(1)
  })

  it("leaves the browser's correction when the library cannot start", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {})
    const { pitch, opened, followed, fail } = held()
    void pitch.follow(0.75)
    fail()
    await settle()
    await pitch.follow(0.5)
    expect([opened(), followed]).toEqual([1, []])
  })

  it("closes what was still starting", async () => {
    const { pitch, followed, closed, start } = held()
    void pitch.follow(0.75)
    pitch.close()
    start()
    await settle()
    expect([closed(), followed]).toEqual([true, []])
  })
})
