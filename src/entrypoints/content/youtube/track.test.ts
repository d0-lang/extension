import { describe, expect, it } from "vitest"
import { trackOf, withLines } from "./track"

const BASE = "https://www.youtube.com/api/timedtext?v=XwI2ku2_7rU&pot=token&fmt=json3"

const creatorBody = JSON.stringify({
  events: [{ tStartMs: 0, dDurationMs: 1000, segs: [{ utf8: "こんにちは" }] }],
})
const asrBody = JSON.stringify({
  events: [
    {
      tStartMs: 0,
      dDurationMs: 3000,
      segs: [{ utf8: "こんにちは" }, { utf8: "今日", tOffsetMs: 500 }],
    },
  ],
})

describe("trackOf", () => {
  it("reads a creator track", () => {
    expect(trackOf({ url: `${BASE}&lang=ja`, body: creatorBody })).toEqual({
      videoId: "XwI2ku2_7rU",
      url: `${BASE}&lang=ja`,
      lang: "ja",
      translatedFrom: undefined,
      asr: false,
      long: false,
      cues: [{ startMs: 0, endMs: 1000, text: "こんにちは" }],
      fast: false,
      json3: JSON.parse(creatorBody),
    })
  })

  it("cuts an auto track", () => {
    const track = trackOf({ url: `${BASE}&kind=asr&lang=ja`, body: asrBody })
    expect(track?.asr).toBe(true)
    expect(track?.cues.map(({ text }) => text)).toEqual(["こんにちは今日"])
  })

  it("reads a translation as the language it was translated into", () => {
    const track = trackOf({ url: `${BASE}&kind=asr&lang=ja&tlang=pl`, body: creatorBody })
    expect(track).toMatchObject({ lang: "pl", translatedFrom: "ja", asr: true })
  })

  it("leaves out answers that are not a track", () => {
    expect(trackOf({ url: `${BASE}&lang=ja`, body: "<html>" })).toBeUndefined()
    expect(trackOf({ url: `${BASE}&lang=ja`, body: '{"events":"none"}' })).toBeUndefined()
    expect(trackOf({ url: BASE, body: creatorBody })).toBeUndefined()
    expect(trackOf({ url: "not a url", body: creatorBody })).toBeUndefined()
  })
})

describe("withLines", () => {
  const longBody = JSON.stringify({
    events: [
      {
        tStartMs: 0,
        dDurationMs: 9000,
        segs: "Ala ma kota, a kot ma Alę, a Ola ma psa, który biega po ogrodzie cały dzień i szczeka."
          .split(/(?= )/u)
          .map((utf8, index) => ({ utf8, tOffsetMs: index * 300 })),
      },
    ],
  })

  it("cuts auto captions again, once for each track", () => {
    const track = trackOf({ url: `${BASE}&kind=asr&lang=pl`, body: longBody })!
    const long = withLines(track, true)
    expect(long.cues).toHaveLength(1)
    expect(track.cues).toHaveLength(2)
    expect(withLines(track, true)).toBe(long)
    expect(withLines(track, false)).toBe(track)
  })

  it("leaves a creator track as it is", () => {
    const track = trackOf({ url: `${BASE}&lang=ja`, body: creatorBody })!
    expect(withLines(track, true)).toBe(track)
  })
})
