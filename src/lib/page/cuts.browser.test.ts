import { afterEach, describe, expect, it } from "vitest"
import type { ContentScriptContext } from "wxt/utils/content-script-context"
import type { LookupSegment } from "$lib/dict/types"
import type { LookupReply } from "$lib/messages"
import { createCuts, wordsOf } from "./cuts"
import type { WordHit } from "./pick"
import { sentenceAround } from "./sentence"

const page = new AbortController()
const ctx = {
  addEventListener: (target: EventTarget, type: string, listener: EventListener, options: object) =>
    target.addEventListener(type, listener, { ...options, signal: page.signal }),
} as unknown as ContentScriptContext

afterEach(() => document.body.replaceChildren())

/** The letters `[from, to)` of the page's text, which is all in text nodes next to each other. */
const over = (from: number, to: number) => {
  const range = document.createRange()
  const text = document.querySelector("p")!.firstChild!
  range.setStart(text, from)
  range.setEnd(text, to)
  return range
}

const hitOver = (word: string, range: Range): WordHit => ({
  ...{ word, range, element: null },
  anchor: { top: 0, bottom: 0, left: 0, right: 0 },
})

const render = (html: string) => {
  document.body.innerHTML = `<p lang="ja" style="font-size: 26px">${html}</p>`
}

/** Moves or presses the pointer `share` of the way across the box of `range`. */
const point = (range: Range, share = 0.5, type = "pointermove") => {
  const { left, width, top, height } = range.getBoundingClientRect()
  const at = { clientX: left + width * share, clientY: top + height / 2 }
  document.body.dispatchEvent(new PointerEvent(type, { ...at, bubbles: true }))
}

const reply = (segments: Array<LookupSegment>, match?: string): LookupReply => ({
  ...{ ok: true, languages: [], paused: [], tried: [], server: undefined, sources: [], labels: {} },
  lang: "ja_en",
  entries: [0, 1, 2].map((index) => ({
    ...{ lemma: "x", pos: "X", senses: [{ glosses: ["x"] }] },
    ...(index === 0 && match !== undefined ? { match: [match] } : {}),
  })),
  segments,
})

describe("wordsOf", () => {
  const entries = ["か", "いる", "ます", "phrase"].map((lemma) => ({
    lemma,
    pos: "X",
    senses: [],
    match: ["いますか"],
  }))
  const segments = (...numbers: Array<number | undefined>) => [
    { text: "い", entries: [1], word: numbers[0] },
    { text: "ます", entries: [2], word: numbers[1] },
    { text: "か", entries: [0], word: numbers[2] },
  ]

  it("gives each word its letters, its entries and those in no segment", () => {
    const words = wordsOf(entries, segments(undefined, undefined, 1))
    expect(words.map(({ from, to }) => [from, to])).toEqual([
      [0, 3],
      [3, 4],
    ])
    expect(words.map((word) => word.entries.map(({ lemma }) => lemma))).toEqual([
      ["いる", "ます", "phrase"],
      ["か", "phrase"],
    ])
    expect(words[0]!.segments).toEqual([
      { text: "い", entries: [0] },
      { text: "ます", entries: [1] },
    ])
    expect(words[0]!.entries[0]!.match).toBeUndefined()
  })

  it("has none without numbers or when they skip or go back, and leaves out a word without entries", () => {
    expect(wordsOf(entries, segments())).toEqual([])
    expect(wordsOf(entries, segments(0, 0, 2))).toEqual([])
    expect(wordsOf(entries, segments(0, 1, 0))).toEqual([])
    expect(wordsOf(entries, segments(1, 1, 2))).toEqual([])
    const words = wordsOf(entries, [{ text: "は" }, { text: "まだ", entries: [0], word: 1 }])
    expect(words.map(({ from, to }) => [from, to])).toEqual([[1, 3]])
  })
})

describe("createCuts", () => {
  it("tells the letter pointed at in either half of it, else the one pressed, else the first", () => {
    render("彼はまだ来ない")
    const cuts = createCuts(ctx)
    const hit = { word: "はま", range: over(1, 3) }
    expect(cuts.pointedLetter(hit)).toBe(0)
    for (const share of [0.1, 0.9]) {
      point(over(1, 2), share)
      expect(cuts.pointedLetter(hit)).toBe(0)
      point(over(2, 3), share)
      expect(cuts.pointedLetter(hit)).toBe(1)
    }
    point(over(2, 3), 0.5, "pointerdown")
    // On its way to the context menu's item.
    point(over(5, 6))
    expect(cuts.pointedLetter(hit)).toBe(1)
  })

  it("takes the nearest letter just outside them, and for a press on a reading above", () => {
    render("彼はまだ来ない")
    const cuts = createCuts(ctx)
    const hit = { word: "はま", range: over(1, 3) }
    const { right, top, width, height } = over(2, 3).getBoundingClientRect()
    const at = (type: string, x: number, y: number) =>
      document.body.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, bubbles: true }))
    at("pointermove", right - width / 2, top - 1.5)
    expect(cuts.pointedLetter(hit)).toBe(1)
    at("pointermove", right - width / 2, top - height / 2)
    expect(cuts.pointedLetter(hit)).toBe(0)
    at("pointerdown", right - width / 2, top - height / 2)
    expect(cuts.pointedLetter(hit)).toBe(1)
  })

  it("takes the first letter for a word picked by key, but not for Alt", () => {
    render("彼はまだ来ない")
    const cuts = createCuts(ctx)
    const hit = { word: "はま", range: over(1, 3) }
    const press = (code: string) => window.dispatchEvent(new KeyboardEvent("keydown", { code }))
    point(over(2, 3), 0.5, "pointerdown")
    press("ArrowUp")
    expect(cuts.pointedLetter(hit)).toBe(0)
    press("AltLeft")
    expect(cuts.pointedLetter(hit)).toBe(1)
    press("ArrowUp")
    point(over(2, 3))
    expect(cuts.pointedLetter(hit)).toBe(1)
  })

  it("counts a character of two units as two", () => {
    render("𠮟られた")
    const cuts = createCuts(ctx)
    point(over(3, 4))
    expect(cuts.pointedLetter({ word: "𠮟られ", range: over(0, 4) })).toBe(3)
  })

  it("counts letters across ruby, without the readings", () => {
    render("<ruby>勉<rt>べん</rt>強<rt>きょう</rt></ruby>する")
    const [first, , second] = document.querySelector("ruby")!.childNodes
    const range = document.createRange()
    range.setStart(first!, 0)
    range.setEnd(second!, 1)
    const last = document.createRange()
    last.selectNodeContents(second!)
    const cuts = createCuts(ctx)
    point(last)
    expect(cuts.pointedLetter({ word: "勉強", range })).toBe(1)
  })

  it("trades a piece for its word, which can reach out of it either way", () => {
    render("今、家にいますか。")
    const cuts = createCuts(ctx)
    const hit = hitOver("すか", over(6, 8))
    const context = sentenceAround(hit.range, hit.word, "ja")
    expect(cuts.corrected(hit, 0)).toBe(hit)
    const segments = [
      { text: "い", entries: [0] },
      { text: "ます", entries: [1] },
      { text: "か", entries: [2], word: 1 },
    ]
    cuts.learn(hit, reply(segments, "いますか"), context)
    const found = [0, 1].map((letter) => cuts.corrected(hit, letter))
    expect(found.map(({ word, range }) => [word, String(range)])).toEqual([
      ["います", "います"],
      ["か", "か"],
    ])
    expect(found[1]!.anchor.left).toBeCloseTo(over(7, 8).getBoundingClientRect().left)
    const answer = cuts.answerTo(found[1]!)
    expect(answer?.ok && answer.entries).toHaveLength(1)
    expect(cuts.answerTo(hit)).toBeUndefined()
    // Another piece is not the one learned, and neither is this one once it is answered as one word.
    const other = hitOver("家", over(2, 3))
    expect(cuts.corrected(other, 0)).toBe(other)
    cuts.learn(hit, reply([{ text: "いますか", entries: [0] }], "いますか"), context)
    expect(cuts.corrected(hit, 0).range).toBe(hit.range)
  })

  it("forgets a piece whose text the page replaced", () => {
    render("はまだ来ない")
    const cuts = createCuts(ctx)
    const hit = hitOver("はま", over(0, 2))
    const segments = [
      { text: "は", entries: [0] },
      { text: "まだ", entries: [1], word: 1 },
    ]
    cuts.learn(hit, reply(segments, "はまだ"), sentenceAround(hit.range, hit.word, "ja"))
    expect(cuts.corrected(hit, 0).word).toBe("は")
    ;(document.querySelector("p")!.firstChild as Text).data = "学生です"
    const next = hitOver("学生", over(0, 2))
    expect(cuts.corrected(next, 0)).toBe(next)
  })
})
