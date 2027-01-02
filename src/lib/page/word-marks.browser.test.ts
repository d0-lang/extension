import geist from "@fontsource-variable/geist/files/geist-cyrillic-wght-normal.woff2?url"
import { afterEach, describe, expect, it } from "vitest"
import { keepMarks, forgetMarks, showKeptMarks } from "../subtitles/kept-marks"
import { cutAtRanges } from "../subtitles/cut"
import { selectedText } from "./pick"
import { sentenceAround } from "./sentence"
import { rangeIn, runAround } from "./text"
import { markWord, markedLetters, withoutMarks } from "./word-marks"

afterEach(() => {
  forgetMarks()
  document.body.replaceChildren()
})

/** What a lookup reads of `text`. */
const plain = (text: string | Node): string =>
  withoutMarks(typeof text === "string" ? text : text.textContent!).text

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

describe("markedLetters", () => {
  it("gives the word's letters with their marks", () => {
    expect(markedLetters("Руки", "Руки́")).toEqual(["Р", "у", "к", "и́"])
    expect(markedLetters("ЕЩЕ", "ЕЩЁ")).toEqual(["Е", "Щ", "Ё"])
    expect(markedLetters("كتب", "كُتُب")).toEqual(["كُ", "تُ", "ب"])
    expect(markedLetters("мой", "мой")).toEqual(["м", "о", "й"])
  })

  it("takes only the same word, with marks added and none taken off", () => {
    expect(markedLetters("руки", "рука́")).toBeUndefined()
    expect(markedLetters("руки", "ру́ки!")).toBeUndefined()
    expect(markedLetters("Руки", "руки́")).toBeUndefined()
    expect(markedLetters("за́мок", "замо́к")).toBeUndefined()
    expect(markedLetters("ещё", "еще")).toBeUndefined()
    expect(markedLetters("руки", `руки${"́".repeat(40)}`)).toBeUndefined()
    // A circle around the letter, which is no accent.
    expect(markedLetters("руки", "руки⃝")).toBeUndefined()
  })
})

describe("markWord", () => {
  it("marks the word it is on, and leaves the other copies", () => {
    const line = render("Руки моют руки, а не руки.")
    expect(markWord(over(line, "руки", 1), "руки", "ру́ки")).toBe(true)
    expect(line.textContent).toBe("Руки моют ру́ки, а не руки.")
    expect(plain(line)).toBe("Руки моют руки, а не руки.")
  })

  it("keeps ranges on their words, also one that ends at the marked letter", () => {
    const line = render("без руки, но")
    const range = over(line, "руки")
    const before = over(line, "без")
    const after = over(line, "но")
    markWord(range, "руки", "руки́")
    expect([before, range, after].map(String)).toEqual(["без", "руки́", "но"])
    expect(plain(range.toString())).toBe("руки")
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
    expect(sentence.wordRange?.toString()).toBe("ру́ки")
  })

  it("does not mark twice, and takes a mark off or moves it when another answer comes", () => {
    const line = render("старый замок")
    const range = over(line, "замок")
    markWord(range, "замок", "за́мок")
    markWord(range, "замок", "за́мок")
    expect(line.textContent).toBe("старый за́мок")
    markWord(range, "замок", "замо́к")
    expect(line.textContent).toBe("старый замо́к")
    markWord(range, "замок", "замок")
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

  it("still reads the word without its marks once the page edits or copies its text", () => {
    const line = render("без руки")
    markWord(over(line, "руки"), "руки", "руки́")
    ;(line.firstChild as Text).appendData("!")
    expect(plain(line.cloneNode(true))).toBe("без руки!")
    ;(line.firstChild as Text).data = "две руки"
    markWord(over(line, "руки"), "руки", "руки́")
    expect(line.textContent).toBe("две руки́")
  })

  it("leaves a word that changed since, and text the user writes", () => {
    const line = render("без руки")
    const range = over(line, "руки")
    ;(line.firstChild as Text).data = "без ноги"
    expect(markWord(range, "руки", "руки́")).toBe(false)
    const rewritten = over(line, "ноги")
    ;(line.firstChild as Text).data = "без ноги́"
    expect(markWord(rewritten, "ноги", "ноги́")).toBe(false)
    expect(line.textContent).toBe("без ноги́")
    ;(line.firstChild as Text).data = "без ноги"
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
    expect(plain(line)).toBe("قرأت ثلاثة كتب")
  })
})

describe("a selection", () => {
  const select = (line: Element) => {
    getSelection()!.selectAllChildren(line)
    return selectedText("ru")!
  }

  it("is read without the marks written, and with the author's", () => {
    const line = render("до́ма и слова <span hidden>слова́</span>")
    markWord(over(line, "слова"), "слова", "слова́")
    expect(select(line).word).toBe("до́ма и слова")
  })

  it("is read without them in text shown in capitals", () => {
    const line = render("без руки")
    line.style.textTransform = "uppercase"
    markWord(over(line, "руки"), "руки", "руки́")
    expect(select(line).word).toBe("БЕЗ РУКИ")
  })

  it("keeps ё, which is spelling", () => {
    const line = render("все")
    markWord(over(line, "все"), "все", "всё")
    expect(select(line).word).toBe("всё")
  })

  it("is marked without the spaces it took in", () => {
    const line = render("Он  руки.")
    const range = document.createRange()
    range.setStart(line.firstChild!, 2)
    range.setEnd(line.firstChild!, 8)
    const sentence = sentenceAround(range, "руки", "ru")!
    expect(sentence).toMatchObject({ text: "Он руки.", at: 1 })
    markWord(sentence.wordRange!, "руки", "руки́")
    expect(line.textContent).toBe("Он  руки́.")
  })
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
    keepMarks(range)
    const again = cue(LINE)
    showKeptMarks(document.body)
    expect(again.textContent).toBe("без руки́")
    const other = cue(LINE.replace("без", "две"))
    showKeptMarks(document.body)
    expect(other.textContent).toBe("две руки")
  })

  it("keeps a cue apart from one that differs by й alone", () => {
    const first = cue("<span data-word>это</span> <span data-word>мой</span>")
    markWord(over(first, "это"), "это", "э́то")
    keepMarks(over(first, "мой"))
    const other = cue("<span data-word>это</span> <span data-word>мои</span>")
    showKeptMarks(document.body)
    expect(other.textContent).toBe("это мои")
  })

  it("brings back ё", () => {
    const html = "<span data-word>еще</span> <span data-word>раз</span>"
    const word = over(cue(html), "еще")
    markWord(word, "еще", "ещё")
    keepMarks(word)
    const again = cue(html)
    showKeptMarks(document.body)
    expect(again.textContent).toBe("ещё раз")
  })

  it("marks it again once the cue's lines are joined", () => {
    const first = cue(LINE.replace("</span> <span", "</span>\n<span"))
    markWord(over(first, "руки"), "руки", "руки́")
    keepMarks(over(first, "руки"))
    const joined = cue(LINE)
    showKeptMarks(document.body)
    expect(joined.textContent).toBe("без руки́")
  })

  it("does not bring back a mark that a lookup of more words took off", () => {
    const html = "<span data-word>старый</span> <span data-word>замок</span>"
    const first = cue(html)
    const word = over(first, "замок")
    markWord(word, "замок", "за́мок")
    keepMarks(word)
    const phrase = document.createRange()
    phrase.setStart(first.querySelector("span")!.firstChild!, 0)
    phrase.setEnd(word.endContainer, word.endOffset)
    markWord(phrase, "старый замок", "старый замок")
    keepMarks(phrase)
    const again = cue(html)
    showKeptMarks(document.body)
    expect(again.textContent).toBe("старый замок")
  })

  it("keeps the marks of both halves of a word cut in two", () => {
    const line = cue(`<span data-word>выруки</span>`)
    markWord(over(line, "выруки"), "выруки", "вы́руки́")
    cutAtRanges([over(line, "руки́")])
    expect([...line.children].map((word) => word.textContent)).toEqual(["вы́", "руки́"])
  })
})
