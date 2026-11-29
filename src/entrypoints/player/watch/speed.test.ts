import { describe, expect, it } from "vitest"
import { MAX_SPEED, MIN_SPEED, Speed, speedBy, speedLabel, SPEED_STEP } from "./speed.svelte"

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

describe("Speed", () => {
  /** A speed whose stored one arrives when told to. */
  const held = () => {
    let arrive = (_: number) => {}
    const saved: Array<number> = []
    const speed = new Speed(
      () => new Promise((done) => (arrive = done)),
      async (value) => void saved.push(value),
    )
    return { speed, saved, arrive: (value: number) => arrive(value) }
  }

  it("takes the speed the player was last at, without saving it again", async () => {
    const { speed, saved, arrive } = held()
    const loading = speed.load()
    arrive(1.5)
    await loading
    expect([speed.value, saved]).toEqual([1.5, []])
  })

  it("keeps and saves a speed set before the stored one arrives", async () => {
    const { speed, saved, arrive } = held()
    const loading = speed.load()
    speed.set(1.05)
    arrive(1.5)
    await loading
    expect([speed.value, saved]).toEqual([1.05, [1.05]])
  })
})
