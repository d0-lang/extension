import { errAsync, okAsync, ResultAsync } from "neverthrow"
import { describe, expect, it } from "vitest"
import { SubtitleChoice } from "./choice.svelte"
import type { FileTrack, loadSubtitles } from "./subtitles"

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

/** A choice whose reads end when told to, in any order, and fail when told to. */
const held = () => {
  const reads: Array<(fails: boolean) => void> = []
  const slow: typeof loadSubtitles = (file, chosen) =>
    ResultAsync.fromPromise(
      new Promise<FileTrack>((done, fail) => {
        reads.push((fails) =>
          fails ? fail() : done({ file, name: file.name, lang: chosen ?? "en", cues: [], fast: false }),
        )
      }),
      () => ({ kind: "empty" as const }),
    )
  // Named with a language, so adding them reads nothing.
  const [a, b] = [file("a.en.srt"), file("b.en.srt")]
  const problems: Array<string | undefined> = []
  const choice = new SubtitleChoice((problem) => problems.push(problem), slow)
  choice.add([a, b], true)
  const end = async (read: number, fails = false) => {
    reads[read]!(fails)
    await new Promise((done) => setTimeout(done))
  }
  return { choice, a, b, end, problems }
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

  it("reads a file still being read again when its language changes, and turns it on", async () => {
    const { choice, b, end } = held()
    choice.turnOff()
    void choice.pick(b)
    void choice.setLanguage(b, "de")
    await end(1)
    await end(0)
    expect([choice.track?.file, choice.track?.lang, choice.off]).toEqual([b, "de", false])
  })

  it("drops a read that ends after a newer one of the same file", async () => {
    const { choice, a, end } = held()
    void choice.pick(a)
    await end(0)
    void choice.setLanguage(a, "de")
    void choice.setLanguage(a, "fr")
    await end(2)
    await end(1)
    expect(choice.track?.lang).toBe("fr")
  })

  it("keeps the file being picked when the language of the one showing changes", async () => {
    const { choice, a, b, end } = held()
    void choice.pick(a)
    await end(0)
    void choice.pick(b)
    void choice.setLanguage(a, "de")
    await end(1)
    expect(choice.track?.file).toBe(b)
  })

  it("gives the file showing its new language once the pick it waited on fails, still saying why", async () => {
    const { choice, a, b, end, problems } = held()
    void choice.pick(a)
    await end(0)
    void choice.pick(b)
    void choice.setLanguage(a, "de")
    await end(1, true)
    await end(2)
    expect([choice.track?.file, choice.track?.lang]).toEqual([a, "de"])
    expect(problems.at(-1)).toContain(b.name)
  })

  it("gives the file showing its new language once the file it waited on is removed", async () => {
    const { choice, a, b, end } = held()
    void choice.pick(a)
    await end(0)
    void choice.pick(b)
    void choice.setLanguage(a, "de")
    choice.remove(b)
    await end(2)
    expect([choice.track?.file, choice.track?.lang]).toEqual([a, "de"])
  })

  it("shows a translation, drops it when its file is removed or shows as the subtitles", async () => {
    const [de, en] = [file("film.de.srt"), file("film.en.srt")]
    const { choice } = await opened(de, en)
    await choice.pickTranslation(en)
    expect(choice.translation?.file).toBe(en)
    choice.remove(en)
    expect(choice.translation).toBeUndefined()
    choice.add([en], false)
    await choice.pickTranslation(en)
    await choice.pick(en)
    expect(choice.translation).toBeUndefined()
  })

  it("adds a translation file without changing the subtitles", async () => {
    const { choice } = await opened(file("film.de.srt"))
    const en = file("film.en.srt")
    await choice.addTranslation([en])
    expect(choice.files.map(({ name }) => name)).toEqual(["film.de.srt", "film.en.srt"])
    expect([choice.track?.name, choice.translation?.file]).toEqual(["film.de.srt", en])
  })

  it("drops the translation when another video's subtitles start the list over", async () => {
    const { choice } = await opened(file("film.de.srt"), file("film.en.srt"))
    await choice.pickTranslation(choice.files[1])
    choice.add([file("other.de.srt")], true)
    expect(choice.translation).toBeUndefined()
  })

  it("reads the translation again in the language set for it", async () => {
    const { choice } = await opened(file("film.de.srt"), file("film.en.srt"))
    const en = choice.files[1]!
    await choice.pickTranslation(en)
    await choice.setLanguage(en, "fr")
    await new Promise((done) => setTimeout(done))
    expect(choice.translation?.lang).toBe("fr")
  })

  it("shifts the translation against the subtitles, for its file alone", async () => {
    const timed: typeof loadSubtitles = (file) =>
      okAsync({
        file,
        name: file.name,
        lang: "en",
        cues: [{ startMs: 0, endMs: 1000, text: "One" }],
        fast: false,
      })
    const choice = new SubtitleChoice(() => {}, timed)
    const [de, en, fr] = [file("film.de.srt"), file("film.en.srt"), file("film.fr.srt")]
    choice.add([de, en, fr], true)
    await choice.pick(de)
    await choice.pickTranslation(en)
    choice.translationShiftMs = 500
    expect(choice.shownTranslation?.cues[0]).toMatchObject({ startMs: 500, endMs: 1500 })
    expect(choice.shiftMs).toBe(0)
    await choice.pickTranslation(fr)
    expect(choice.translationShiftMs).toBe(0)
  })

  it("drops the translation showing when its file is removed while another is on its way", async () => {
    const { choice, a, b, end } = held()
    void choice.pickTranslation(a)
    await end(0)
    void choice.pickTranslation(b)
    choice.remove(a)
    expect(choice.translation).toBeUndefined()
    await end(1)
    expect(choice.translation?.file).toBe(b)
  })

  it("drops a translation that became the subtitles while it was read", async () => {
    const { choice, b, end } = held()
    void choice.pickTranslation(b)
    void choice.pick(b)
    await end(1)
    await end(0)
    expect(choice.track?.file).toBe(b)
    expect(choice.translation).toBeUndefined()
  })

  it("gives the translation kept its new language once the one it waited on fails, still saying why", async () => {
    const { choice, a, b, end, problems } = held()
    void choice.pickTranslation(a)
    await end(0)
    void choice.pickTranslation(b)
    void choice.setLanguage(a, "de")
    await end(1, true)
    await end(2)
    expect([choice.translation?.file, choice.translation?.lang]).toEqual([a, "de"])
    expect(problems.at(-1)).toContain(b.name)
  })

  it("gives the translation kept its new language once the file it waited on is removed", async () => {
    const { choice, a, b, end } = held()
    void choice.pickTranslation(a)
    await end(0)
    void choice.pickTranslation(b)
    void choice.setLanguage(a, "de")
    choice.remove(b)
    await end(2)
    expect([choice.translation?.file, choice.translation?.lang]).toEqual([a, "de"])
  })

  it("keeps the translation on its way when the one showing becomes the subtitles", async () => {
    const { choice, a, b, end } = held()
    void choice.pickTranslation(a)
    await end(0)
    void choice.pickTranslation(b)
    void choice.pick(a)
    await end(2)
    expect(choice.translation).toBeUndefined()
    await end(1)
    expect([choice.track?.file, choice.translation?.file]).toEqual([a, b])
  })

  it("drops the translation when another file of its name replaces it", async () => {
    const { choice } = await opened(file("film.de.srt"), file("film.en.srt"))
    await choice.pickTranslation(choice.files[1])
    choice.add([file("film.en.srt")], false)
    expect(choice.translation).toBeUndefined()
  })
})
