import { errAsync, okAsync } from "neverthrow"
import { describe, expect, it } from "vitest"
import { SubtitleChoice } from "./choice.svelte"
import type { loadSubtitles } from "./subtitles"

const load: typeof loadSubtitles = (file, chosen) =>
  file.name.startsWith("bad")
    ? errAsync({ kind: "empty" })
    : okAsync({ file, name: file.name, lang: chosen ?? "en", cues: [], fast: false })

const file = (name: string, text = "") => new File([text], name, { lastModified: 0 })

const opened = async (...files: Array<File>) => {
  const problems: Array<string | undefined> = []
  const choice = new SubtitleChoice((problem) => problems.push(problem), load)
  choice.add(files, true)
  await choice.pick(files[0]!)
  return { choice, problems }
}

describe("SubtitleChoice", () => {
  it("adds files to the list, one replacing another of its name, or starts over", async () => {
    const [a, b, newer] = [file("a.srt"), file("b.srt"), file("a.srt", "new")]
    const { choice } = await opened(a)
    choice.add([b], false)
    expect(choice.files).toEqual([a, b])
    choice.add([newer], false)
    expect(choice.files).toEqual([newer, b])
    choice.add([b], true)
    expect(choice.files).toEqual([b])
  })

  it("turns the subtitles off when the file showing is removed, and not for another", async () => {
    const [a, b] = [file("a.srt"), file("b.srt")]
    const { choice } = await opened(a, b)
    choice.remove(b)
    expect([choice.track?.file, choice.off]).toEqual([a, false])
    choice.add([b], false)
    choice.remove(a)
    expect([choice.track, choice.off]).toEqual([undefined, true])
    choice.remove(b)
    expect([choice.files, choice.off]).toEqual([[], false])
  })

  it("keeps a shift for its file, and not for another of the same name", async () => {
    const a = file("a.srt")
    const { choice } = await opened(a)
    choice.shiftMs = 500
    await choice.pick(file("b.srt"))
    expect(choice.shiftMs).toBe(0)
    await choice.pick(file("a.srt"))
    expect(choice.shiftMs).toBe(500)
    await choice.pick(file("a.srt", "another film's"))
    expect(choice.shiftMs).toBe(0)
  })

  it("reads the file showing again in the language set for it, and goes back to its own", async () => {
    const a = file("a.srt")
    const { choice } = await opened(a)
    await choice.setLanguage(a, "de")
    expect([choice.track?.lang, choice.languageOf(a)]).toEqual(["de", "de"])
    await choice.setLanguage(a, undefined)
    expect([choice.track?.lang, choice.chosenLanguage(a)]).toEqual(["en", undefined])
  })

  it("sets the language of a file not showing without showing it", async () => {
    const [a, b] = [file("a.srt"), file("b.srt")]
    const { choice } = await opened(a, b)
    choice.turnOff()
    await choice.setLanguage(b, "de")
    expect([choice.track?.file, choice.off, choice.languageOf(b)]).toEqual([a, true, "de"])
  })

  it("knows the language of a file never shown, and keeps it after another shows", async () => {
    const [a, b] = [file("a.srt"), file("b.srt")]
    const { choice, problems } = await opened(a, b, file("bad.srt"))
    expect([choice.languageOf(a), choice.languageOf(b)]).toEqual(["en", "en"])
    await choice.pick(b)
    expect(choice.languageOf(a)).toBe("en")
    expect(problems.filter(Boolean)).toEqual([])
  })

  it("says what is wrong with a file and keeps the one showing", async () => {
    const a = file("a.srt")
    const { choice, problems } = await opened(a)
    await choice.pick(file("bad.srt"))
    expect(problems.at(-1)).toContain("bad.srt")
    expect(choice.track?.file).toBe(a)
  })
})
