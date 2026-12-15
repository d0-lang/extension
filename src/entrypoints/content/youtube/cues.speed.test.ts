import { readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { cuesOf } from "./cues"
import { parseJson3, type Json3 } from "./json3"

describe("cuesOf on a long track", () => {
  /**
   * Tracks are cut while the player loads the video, on the page's own thread.
   * Measured against segmenting the same text, which the cut does once anyway, so a slow machine slows both.
   * Cutting takes 4 to 10 times as long as that, and took 80 to 400 times before each word's width and score were kept.
   */
  const MAX_SLOWDOWN = 30
  const MINUTES = 60
  const FIXTURE_MINUTES = 5

  const directory = new URL("./fixtures/", import.meta.url)
  const names = readdirSync(directory).filter((name) => name.includes(".asr."))

  /** The recorded start of a track over and over, each copy later in time, since fixtures keep only five minutes. */
  const long = (name: string): Json3 => {
    const { events } = parseJson3(JSON.parse(readFileSync(new URL(name, directory), "utf8")))!
    return {
      events: Array.from({ length: MINUTES / FIXTURE_MINUTES }, (_, copy) =>
        events.map((event) => ({ ...event, tStartMs: event.tStartMs + copy * FIXTURE_MINUTES * 60_000 })),
      ).flat(),
    }
  }

  /** The fastest of a few runs, so a pause in the test runner does not fail it. */
  const fastest = (run: () => unknown): number =>
    Math.min(
      ...Array.from({ length: 5 }, () => {
        const start = performance.now()
        run()
        return performance.now() - start
      }),
    )

  it.each(names)("cuts an hour of %s in time", (name) => {
    const json3 = long(name)
    const text = json3.events.flatMap(({ segs = [] }) => segs.map(({ utf8 }) => utf8)).join("")
    const segmenter = new Intl.Segmenter(undefined, { granularity: "word" })
    const reference = fastest(() => Array.from(segmenter.segment(text)))
    expect(fastest(() => cuesOf(json3, true)) / reference).toBeLessThan(MAX_SLOWDOWN)
  })
})
