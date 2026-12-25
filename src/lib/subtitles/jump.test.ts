import { describe, expect, it } from "vitest"
import type { Cue } from "./cues"
import { jumpTime, rewindOf } from "./jump"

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

  it("stays inside a line shorter than the step into it", () => {
    const short = [cue("Raz", 1000, 1004), cue("Dwa", 1004, 2000)]
    expect(jumpTime(short, 1500, -1)).toBe(1002)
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

describe("rewindOf", () => {
  it("plays a line again from its middle, and the one before from its start", () => {
    expect(rewindOf(cues, 2950)).toBe(0)
    expect(rewindOf(cues, 2100)).toBe(-1)
    expect(rewindOf(cues, 4000)).toBe(0)
  })
})
