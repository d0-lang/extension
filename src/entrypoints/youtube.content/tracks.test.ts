import { describe, expect, it } from "vitest"
import { captionTracksOf, creatorTracks } from "./tracks"

const URL_BASE = "https://www.youtube.com/api/timedtext?v=XwI2ku2_7rU"

describe("creatorTracks", () => {
  it("keeps the creator's tracks and leaves out auto captions", () => {
    expect(
      creatorTracks([
        { languageCode: "zh", baseUrl: `${URL_BASE}&lang=zh`, name: { simpleText: "Chinese" } },
        {
          languageCode: "ja",
          kind: "asr",
          baseUrl: `${URL_BASE}&lang=ja&kind=asr`,
          name: { simpleText: "Japanese (auto-generated)" },
        },
        { languageCode: "en", baseUrl: `${URL_BASE}&lang=en&name=CC`, name: { simpleText: "English - CC" } },
      ]),
    ).toEqual([
      { lang: "zh", name: "", label: "Chinese" },
      { lang: "en", name: "CC", label: "English - CC" },
    ])
  })

  it("names a track by its language when it has no label", () => {
    expect(creatorTracks([{ languageCode: "de" }])).toEqual([{ lang: "de", name: "", label: "de" }])
  })

  it("leaves out what is not a track", () => {
    expect(creatorTracks([null, 3, { languageCode: "" }])).toEqual([])
    expect(creatorTracks(undefined)).toEqual([])
  })
})

describe("captionTracksOf", () => {
  it("reads the video, its channel and its tracks", () => {
    expect(
      captionTracksOf({
        videoDetails: { videoId: "XwI2ku2_7rU", channelId: "UCGhudK3AIG152KrfURCSb2Q" },
        captions: { playerCaptionsTracklistRenderer: { captionTracks: [{ languageCode: "ja" }] } },
      }),
    ).toEqual({
      videoId: "XwI2ku2_7rU",
      channelId: "UCGhudK3AIG152KrfURCSb2Q",
      tracks: [{ lang: "ja", name: "", label: "ja" }],
    })
  })

  it("has no tracks for a video without captions", () => {
    expect(captionTracksOf({ videoDetails: { videoId: "XwI2ku2_7rU" } })).toEqual({
      videoId: "XwI2ku2_7rU",
      channelId: undefined,
      tracks: [],
    })
  })

  it("is unset without a video", () => {
    expect(captionTracksOf(undefined)).toBeUndefined()
    expect(captionTracksOf({ videoDetails: {} })).toBeUndefined()
  })
})
