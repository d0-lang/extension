import { describe, expect, it } from "vitest"
import type { Track } from "../track"
import { requestFor } from "./fetch"

const from = (url: string): Track => ({
  videoId: "XwI2ku2_7rU",
  url,
  lang: "ja",
  translatedFrom: undefined,
  asr: false,
  cues: [],
  fast: false,
  long: false,
  json3: { events: [] },
})

const BASE = "https://www.youtube.com/api/timedtext?v=XwI2ku2_7rU&signature=abc&pot=token&fmt=json3"

describe("requestFor", () => {
  it("asks for the other language with the same token", () => {
    const url = new URL(requestFor(from(`${BASE}&lang=ja`), { lang: "zh", name: "", label: "Chinese" }))
    expect(url.searchParams.get("lang")).toBe("zh")
    expect(url.searchParams.get("pot")).toBe("token")
    expect(url.searchParams.get("signature")).toBe("abc")
  })

  it("names the track when the creator named it, and drops the name otherwise", () => {
    const named = new URL(
      requestFor(from(`${BASE}&lang=ja`), { lang: "en", name: "CC", label: "English - CC" }),
    )
    expect(named.searchParams.get("name")).toBe("CC")
    const plain = new URL(
      requestFor(from(`${BASE}&lang=en&name=CC`), { lang: "zh", name: "", label: "Chinese" }),
    )
    expect(plain.searchParams.has("name")).toBe(false)
  })

  it("asks for the creator's track rather than auto captions or a translation", () => {
    const url = new URL(
      requestFor(from(`${BASE}&lang=ja&kind=asr&tlang=en`), { lang: "zh", name: "", label: "Chinese" }),
    )
    expect(url.searchParams.has("kind")).toBe(false)
    expect(url.searchParams.has("tlang")).toBe(false)
  })
})
