import { describe, expect, it } from "vitest"
import { offered, trackIn } from "./offer"

const zh = { lang: "zh", name: "", label: "Chinese" }
const en = { lang: "en", name: "", label: "English" }
const enGb = { lang: "en-GB", name: "", label: "English (United Kingdom)" }
const ja = { lang: "ja", name: "", label: "Japanese" }

describe("offered", () => {
  it("leaves out the tracks in the subtitles' language", () => {
    expect(offered([zh, en, ja], "ja")).toEqual([zh, en])
  })

  it("counts varieties of a language as that language", () => {
    expect(offered([enGb, ja], "en-US")).toEqual([ja])
  })

  it("is empty when the creator made only the track that shows", () => {
    expect(offered([ja], "ja")).toEqual([])
  })
})

describe("trackIn", () => {
  it("finds the track in the language", () => {
    expect(trackIn([zh, en], "en")).toBe(en)
  })

  it("falls back to another variety of the language", () => {
    expect(trackIn([zh, enGb], "en")).toBe(enGb)
  })

  it("is unset for none, or a language the video has no track in", () => {
    expect(trackIn([zh, en], undefined)).toBeUndefined()
    expect(trackIn([zh, en], "de")).toBeUndefined()
  })
})
