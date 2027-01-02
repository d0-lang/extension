import geist from "@fontsource-variable/geist/files/geist-cyrillic-wght-normal.woff2?url"
import { afterEach, describe, expect, it } from "vitest"
import { keepMarks, forgetMarks, showKeptMarks } from "../subtitles/kept-marks"
import { cutAtRanges } from "../subtitles/cut"
import { plainContent, plainText, withoutMarks } from "./marked"
import { sentenceAround } from "./sentence"
import { indexIn, rangeIn, runAround } from "./text"
import { lettersToMark, markWord } from "./word-marks"

afterEach(() => {
  forgetMarks()
  document.body.replaceChildren()
})

/** Drawn in a font known to put the accent over its letter. */
const render = (html: string, font = "Liberation Sans, Arial, sans-serif") => {
  document.body.innerHTML = `<p style="font: 20px ${font}">${html}</p>`
  return document.querySelector("p")!
}

/** The `copy`th `word` of `element`, as a click on it gives it. */
const over = (element: Element, word: string, copy = 1): Range => {
  const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  const run = runAround(texts.nextNode() as Text, 1000)
  let at = -1
  for (let found = 0; found < copy; found++) {
    at = run.text.indexOf(word, at + 1)
  }
  return rangeIn(run, at, at + word.length)!
}

describe("lettersToMark", () => {
  it("finds the letters that get a mark", () => {
    expect(lettersToMark("Руки", "Руки́")).toEqual([{ at: 3, from: "и", to: "и́" }])
    expect(lettersToMark("ЕЩЕ", "ЕЩЁ")).toEqual([{ at: 2, from: "Е", to: "Ё" }])
    expect(lettersToMark("كتب", "كُتُب")).toEqual([
      { at: 0, from: "ك", to: "كُ" },
      { at: 1, from: "ت", to: "تُ" },
    ])
    expect(lettersToMark("мой", "мой")).toEqual([])
  })

  it("takes only the same word, with marks added and none taken off", () => {
    expect(lettersToMark("руки", "рука́")).toBeUndefined()
    expect(lettersToMark("руки", "ру́ки!")).toBeUndefined()
    expect(lettersToMark("Руки", "руки́")).toBeUndefined()
    expect(lettersToMark("за́мок", "замо́к")).toBeUndefined()
    expect(lettersToMark("ещё", "еще")).toBeUndefined()
    expect(lettersToMark("руки", `руки${"́".repeat(40)}`)).toBeUndefined()
    // A circle around the letter, which is no accent.
    expect(lettersToMark("руки", "руки⃝")).toBeUndefined()
  })
})

describe("markWord", () => {
  it("marks the word it is on, and leaves the other copies", () => {
    const line = render("Руки моют руки, а не руки.")
    expect(markWord(over(line, "руки", 1), "руки", "ру́ки")).toBe(true)
    expect(line.textContent).toBe("Руки моют ру́ки, а не руки.")
    expect(plainContent(line)).toBe("Руки моют руки, а не руки.")
  })

  it("keeps ranges on their words, also one that ends at the marked letter", () => {
    const line = render("без руки, но")
    const range = over(line, "руки")
    const before = over(line, "без")
    const after = over(line, "но")
    markWord(range, "руки", "руки́")
    expect([before, range, after].map(String)).toEqual(["без", "руки́", "но"])
    expect(plainText(range)).toBe("руки")
  })

  it("gives the sentence, the word and later lookups the author's text", () => {
    const line = render("Он вернулся без руки, но руки не жалел.")
    const first = over(line, "руки")
    const early = sentenceAround(over(line, "руки", 2), "руки", "ru")!
    markWord(first, "руки", "руки́")
    const second = over(line, "руки", 2)
    const sentence = sentenceAround(second, "руки", "ru")!
    expect(sentence).toMatchObject({ text: "Он вернулся без руки, но руки не жалел.", at: 2 })
    // Read before the mark was written, and placed after it.
    expect(early.rangesOf(["руки", "жалел"]).map(String)).toEqual(["руки", "жалел"])
    markWord(second, "руки", "ру́ки")
    expect(line.textContent).toBe("Он вернулся без руки́, но ру́ки не жалел.")
    expect(sentence.wordRange()?.toString()).toBe("ру́ки")
    const text = line.firstChild as Text
    expect(indexIn(runAround(text, 100), text, line.textContent.indexOf("но"))).toBe(22)
  })

  it("does not mark twice, and takes a mark off or moves it when another answer comes", () => {
    const line = render("старый замок")
    const range = over(line, "замок")
    markWord(range, "замок", "за́мок")
    markWord(range, "замок", "за́мок")
    expect(line.textContent).toBe("старый за́мок")
    markWord(range, "замок", "замо́к")
    expect(line.textContent).toBe("старый замо́к")
    expect(markWord(range, "замок", undefined)).toBe(false)
    expect(line.textContent).toBe("старый замок")
    expect(range.toString()).toBe("замок")
  })

  it("marks a word cut into elements, and leaves the elements", () => {
    const line = render("без <b>ру</b><i>ки</i>.")
    const nodes = [...line.querySelectorAll("*")]
    markWord(over(line, "руки"), "руки", "руки́")
    expect(line.innerHTML).toBe("без <b>ру</b><i>ки́</i>.")
    expect([...line.querySelectorAll("*")]).toEqual(nodes)
  })

  it("forgets its marks once the page writes the text again", () => {
    const line = render("без руки")
    markWord(over(line, "руки"), "руки", "руки́")
    ;(line.firstChild as Text).data = "две руки"
    expect(plainContent(line)).toBe("две руки")
    markWord(over(line, "руки"), "руки", "руки́")
    expect(line.textContent).toBe("две руки́")
  })

  it("leaves a word that changed since, and text the user writes", () => {
    const line = render("без руки")
    const range = over(line, "руки")
    ;(line.firstChild as Text).data = "без ноги"
    expect(markWord(range, "руки", "руки́")).toBe(false)
    line.contentEditable = "true"
    expect(markWord(over(line, "ноги"), "ноги", "ноги́")).toBe(false)
    expect(line.textContent).toBe("без ноги")
  })

  it("leaves a word whose font draws the accent past its letter", async () => {
    const face = new FontFace("Geist", `url(${geist})`)
    document.fonts.add(await face.load())
    const line = render("без руки", "Geist")
    expect(markWord(over(line, "руки"), "руки", "руки́")).toBe(false)
    expect(line.textContent).toBe("без руки")
    document.fonts.delete(face)
  })

  it("marks an Arabic word whole", () => {
    const line = render("قرأت ثلاثة كتب", "'Noto Sans Arabic', 'DejaVu Sans', sans-serif")
    markWord(over(line, "كتب"), "كتب", "كُتُب")
    expect(line.textContent).toBe("قرأت ثلاثة كُتُب")
    expect(plainContent(line)).toBe("قرأت ثلاثة كتب")
  })
})

it("takes the marks out of a selection's text, and only its own", () => {
  const line = render("ру́ки и руки, ноги и руки")
  markWord(over(line, "руки", 1), "руки", "руки́")
  const range = document.createRange()
  range.selectNodeContents(line)
  expect(withoutMarks(range.toString(), range)).toBe("ру́ки и руки, ноги и руки")
  const text = line.firstChild as Text
  range.setStart(text, line.textContent.indexOf("ки́"))
  expect(withoutMarks(range.toString(), range)).toBe("ки, ноги и руки")
})

it("tells its mark in a selection from the author's, also in text shown in capitals", () => {
  const line = render("руки́ и руки")
  markWord(over(line, "руки", 2), "руки", "руки́")
  const range = document.createRange()
  range.selectNodeContents(line)
  expect(withoutMarks(range.toString(), range)).toBe("руки́ и руки")
  line.style.textTransform = "uppercase"
  expect(withoutMarks("РУКИ́ И РУКИ́", range)).toBe("РУКИ́ И РУКИ")
})

describe("subtitles", () => {
  const cue = (html: string) => {
    render(`<span data-cue>${html}</span>`)
    return document.querySelector<HTMLElement>("[data-cue]")!
  }
  const LINE = `<span data-word>без</span> <span data-word>руки</span>`

  it("marks a word again when its cue comes back, and no other cue's", () => {
    const first = cue(LINE)
    const range = over(first, "руки")
    markWord(range, "руки", "руки́")
    keepMarks(range, "руки", "руки́")
    const again = cue(LINE)
    showKeptMarks(again)
    expect(again.textContent).toBe("без руки́")
    const other = cue(LINE.replace("без", "две"))
    showKeptMarks(other)
    expect(other.textContent).toBe("две руки")
  })

  it("keeps the marks of both halves of a word cut in two", () => {
    const line = cue(`<span data-word>выруки</span>`)
    markWord(over(line, "выруки"), "выруки", "вы́руки́")
    cutAtRanges([over(line, "руки")])
    expect([...line.children].map((word) => word.textContent)).toEqual(["вы́", "руки́"])
    expect([...line.children].map(plainContent)).toEqual(["вы", "руки"])
  })
})
