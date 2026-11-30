import { describe, expect, it } from "vitest"
import { isFinished, resumeAt, withWatched, type Watched } from "./watched"

const watched = (name: string, position: number, duration = 1440, size = 100): Watched => ({
  name,
  size,
  position,
  duration,
  at: 0,
})

describe("resumeAt", () => {
  it("picks up where the video was left", () => {
    expect(resumeAt(watched("a.mkv", 600))).toBe(600)
  })

  it("starts over a video barely begun", () => {
    expect(resumeAt(watched("a.mkv", 4))).toBeUndefined()
  })

  it("starts over a video left in its credits", () => {
    expect(resumeAt(watched("a.mkv", 1400))).toBeUndefined()
  })
})

describe("isFinished", () => {
  it("leaves two minutes for a long video's credits, and 5% of a short one", () => {
    expect(isFinished(watched("film.mkv", 7090, 7200))).toBe(true)
    expect(isFinished(watched("film.mkv", 7000, 7200))).toBe(false)
    expect(isFinished(watched("clip.mp4", 172, 180))).toBe(true)
    expect(isFinished(watched("clip.mp4", 160, 180))).toBe(false)
  })
})

describe("withWatched", () => {
  it("puts the video first, in place of its older entry", () => {
    const list = [watched("2.mkv", 50), watched("1.mkv", 100)]
    expect(withWatched(list, watched("1.mkv", 300)).map(({ name, position }) => [name, position])).toEqual([
      ["1.mkv", 300],
      ["2.mkv", 50],
    ])
  })

  it("tells files of one name apart by size", () => {
    const list = [watched("English.mkv", 50, 1440, 1)]
    expect(withWatched(list, watched("English.mkv", 80, 1440, 2))).toHaveLength(2)
  })

  it("keeps the ten newest", () => {
    const list = Array.from({ length: 10 }, (_, index) => watched(`${index}.mkv`, 60))
    const kept = withWatched(list, watched("new.mkv", 60))
    expect(kept).toHaveLength(10)
    expect(kept.map(({ name }) => name)).toEqual(["new.mkv", ...list.slice(0, 9).map(({ name }) => name)])
  })
})
