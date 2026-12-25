import { describe, expect, it } from "vitest"
import type { LookupReply } from "$lib/messages"
import {
  missText,
  pausedNote,
  shownLanguage,
  openedReply,
  steppedLanguage,
  steppedTab,
  wholeOnTop,
} from "./reply"

const entry = (lemma: string) => ({ lemma, pos: "X", senses: [{ glosses: [lemma] }] })

const reply = (
  lemmas: Array<string>,
  segments: Array<{ text: string; entries?: Array<number>; word?: number | undefined }>,
): LookupReply => ({
  ok: true,
  languages: [],
  paused: [],
  tried: [],
  lang: "xx_en",
  server: undefined,
  sources: [],
  labels: {},
  entries: lemmas.map(entry),
  segments,
})

const split = (
  lemmas: Array<string>,
  segments: Array<{ text: string; entries?: Array<number> }>,
  word: string,
) => openedReply(reply(lemmas, segments), word, false, undefined, undefined).split!

const lemmasOf = (parts: ReturnType<typeof split>["parts"]) =>
  parts.map((part) => part.entries.map((e) => e.lemma))

describe("the split of openedReply", () => {
  it("opens on the segment with the lowest entry index, keeping written order", () => {
    const shown = split(
      ["-pend-", "ni-", "-na-", "-ku-"],
      [
        { text: "ni", entries: [1] },
        { text: "na", entries: [2] },
        { text: "ku", entries: [3] },
        { text: "pend", entries: [0] },
        { text: "a" },
      ],
      "ninakupenda",
    )
    expect(shown.parts.map((part) => part.text)).toEqual(["ni", "na", "ku", "pend", "a"])
    expect(shown.opens).toBe(3)
  })

  it("opens on the first segment when entries come in segment order", () => {
    const shown = split(
      ["Rettung", "Fonds"],
      [{ text: "Rettung", entries: [0] }, { text: "s" }, { text: "fonds", entries: [1] }],
      "Rettungsfonds",
    )
    expect(shown.opens).toBe(0)
  })

  it("puts the whole word's entries on top of the main segment", () => {
    // `送る` is in no segment, so it belongs to the whole word; `送り` outranks `お`.
    const shown = split(
      ["送る", "送り", "お"],
      [
        { text: "お", entries: [2] },
        { text: "送り", entries: [1] },
      ],
      "お送り",
    )
    expect(shown.opens).toBe(1)
    expect(lemmasOf(shown.parts)).toEqual([["お"], ["送る", "送り"]])
  })

  it("opens on the first segment when no segment has entries", () => {
    const shown = split(["Haupt"], [{ text: "Haupt" }, { text: "bahnhof" }], "Hauptbahnhof")
    expect(shown.opens).toBe(0)
    expect(lemmasOf(shown.parts)).toEqual([["Haupt"], []])
  })

  describe("with the first entry matched as one string", () => {
    const matched = (
      match: string,
      segments: Array<{ text: string; entries?: Array<number> }>,
      word: string,
    ) => {
      const result = reply(["first", "second"], segments)
      if (!result.ok) {
        throw new Error("unreachable")
      }
      const [first, ...rest] = result.entries
      return openedReply(
        { ...result, entries: [{ ...first!, match: [match] }, ...rest] },
        word,
        false,
        undefined,
        undefined,
      ).split!
    }

    it("marks the parts the clicked piece covers when the segments split the match", () => {
      const shown = matched(
        "l'après-midi",
        [
          { text: "l'", entries: [1] },
          { text: "après-midi", entries: [0] },
        ],
        "midi",
      )
      expect(shown.clicked).toEqual([1])
    })

    it("marks nothing when the segments split the word inside a phrase", () => {
      const shown = matched(
        "pour qu'il",
        [
          { text: "qu'", entries: [1] },
          { text: "il", entries: [0] },
        ],
        "qu'il",
      )
      expect(shown.parts.map((part) => part.text)).toEqual(["qu'", "il"])
      expect(shown.clicked).toEqual([])
    })
  })
})

describe("wholeOnTop", () => {
  const oSend = () =>
    split(
      ["送る", "送り", "お"],
      [
        { text: "お", entries: [2] },
        { text: "送り", entries: [1] },
      ],
      "お送り",
    )

  it("sets the whole word's entries apart on the main segment only", () => {
    const shown = oSend()
    expect(wholeOnTop(shown, 1)).toBe(1)
    expect(wholeOnTop(shown, 0)).toBe(0)
  })

  it("leaves them alone when the tab holds nothing else", () => {
    const shown = split(["Haupt"], [{ text: "Haupt" }, { text: "bahnhof" }], "Hauptbahnhof")
    expect(wholeOnTop(shown, 0)).toBe(0)
  })
})

describe("steppedTab", () => {
  const rettungsfonds = () =>
    split(
      ["Rettung", "Fonds"],
      [{ text: "Rettung", entries: [0] }, { text: "s" }, { text: "fonds", entries: [1] }],
      "Rettungsfonds",
    )

  it("skips parts without entries", () => {
    expect(steppedTab(rettungsfonds(), 0, 1)).toBe(2)
    expect(steppedTab(rettungsfonds(), 2, -1)).toBe(0)
  })

  it("wraps around at the ends", () => {
    expect(steppedTab(rettungsfonds(), 2, 1)).toBe(0)
    expect(steppedTab(rettungsfonds(), 0, -1)).toBe(2)
  })

  it("goes the other way through a word written from right to left, as it is shown", () => {
    const shown = split(
      ["كتاب", "و", "ه"],
      [
        { text: "و", entries: [1] },
        { text: "كتاب", entries: [0] },
        { text: "ه", entries: [2] },
      ],
      "وكتابه",
    )
    expect(steppedTab(shown, 1, -1)).toBe(2)
    expect(steppedTab(shown, 1, 1)).toBe(0)
    expect(steppedTab(shown, 2, -1)).toBe(0)
  })

  it("is unset with only one part to pick", () => {
    const shown = split(["食べる"], [{ text: "食べ", entries: [0] }, { text: "ました" }], "食べました")
    expect(steppedTab(shown, 0, 1)).toBeUndefined()
  })
})

describe("shownLanguage", () => {
  const A = "https://a.example"
  const B = "https://b.example"
  const answered = (
    lang: string | undefined,
    server: string | undefined,
    tried: Array<string>,
  ): LookupReply => ({
    ok: true,
    languages: [],
    paused: [],
    tried,
    lang,
    server,
    sources: [],
    labels: {},
    entries: [],
  })

  it("is the route that answered", () => {
    expect(shownLanguage(answered("ja_en", B, [`ja_en ${A}`, `ja_en ${B}`]))).toBe(`ja_en ${B}`)
  })

  it("is the only route asked on a miss", () => {
    expect(shownLanguage(answered(undefined, undefined, [`ja_en ${A}`]))).toBe(`ja_en ${A}`)
  })

  it("is unset on a miss in several", () => {
    expect(shownLanguage(answered(undefined, undefined, [`ja_en ${A}`, `ja_en ${B}`]))).toBeUndefined()
  })
})

describe("steppedLanguage", () => {
  const languages = ["ja1", "ja2", "de"].map((name) => ({
    lang: "xx_en",
    url: name,
    key: name,
    name,
    serverName: name,
  }))

  it("steps to the next or previous route", () => {
    expect(steppedLanguage(languages, "ja2", 1)?.key).toBe("de")
    expect(steppedLanguage(languages, "ja2", -1)?.key).toBe("ja1")
  })

  it("wraps around at the ends", () => {
    expect(steppedLanguage(languages, "de", 1)?.key).toBe("ja1")
    expect(steppedLanguage(languages, "ja1", -1)?.key).toBe("de")
  })

  it("starts from an end when none is shown", () => {
    expect(steppedLanguage(languages, undefined, 1)?.key).toBe("ja1")
    expect(steppedLanguage(languages, undefined, -1)?.key).toBe("de")
  })
})

describe("missText", () => {
  const route = (lang: string, name: string) => ({ lang, url: name, key: name, name, serverName: name })
  const de = route("de_en", "de")

  it("names the language when only one was asked", () => {
    expect(missText("dog", [de], [de, route("fr_en", "fr")])).toBe("No German entry for dog.")
    expect(missText("dog", [], [de])).toBe("No entries for dog.")
    expect(missText("dog", [de, route("fr_en", "fr")], [de, route("fr_en", "fr")])).toBe(
      "No entries for dog.",
    )
  })

  it("adds the footer's name when the language is there more than once", () => {
    const lv = route("lv_lv", "lv→lv")
    const both = [lv, route("lv_en", "lv→en")]
    expect(missText("dog", [lv], both)).toBe("No Latvian entry for dog in lv→lv.")
    expect(missText("dog", both, both)).toBe("No Latvian entry for dog.")
  })
})

describe("pausedNote", () => {
  const route = (lang: string, url: string) => ({
    lang,
    url,
    key: `${lang} ${url}`,
    name: lang,
    serverName: url,
  })

  it("links the server the paused languages share", () => {
    expect(pausedNote([route("fr_en", "https://a.example"), route("de_en", "https://a.example")])).toEqual({
      languages: "fr_en, de_en",
      servers: "its server",
      review: "https://a.example",
    })
  })

  it("links no one server when they are on several", () => {
    expect(pausedNote([route("fr_en", "https://a.example"), route("de_en", "https://b.example")])).toEqual({
      languages: "fr_en, de_en",
      servers: "their servers",
      review: undefined,
    })
  })
})

describe("openedReply on a piece cut across words", () => {
  /** `はま` of `彼はまだ来ない`, which is `は` and the start of `まだ`. */
  const hama = (numbers: [number | undefined, number | undefined] = [undefined, 1]): LookupReply => {
    const result = reply(
      ["まだ", "は"],
      [
        { text: "は", entries: [1], word: numbers[0] },
        { text: "まだ", entries: [0], word: numbers[1] },
      ],
    )
    return result.ok
      ? { ...result, entries: result.entries.map((e, i) => (i === 0 ? { ...e, match: ["はまだ"] } : e)) }
      : result
  }
  const lemmas = (result: LookupReply, letter: number | undefined, word = "はま") =>
    openedReply(result, word, false, undefined, letter).entries.map((e) => e.lemma)

  it("opens the word the clicked letter is in, alone", () => {
    const first = openedReply(hama(), "はま", false, undefined, 0)
    expect(first.entries.map((e) => e.lemma)).toEqual(["は"])
    expect(first.split).toBeUndefined()
    expect(first.span).toEqual({ from: 0, to: 1 })
    const second = openedReply(hama(), "はま", false, undefined, 1)
    // No `match` of both words left on it, which the page would mark.
    expect(second.entries).toEqual([entry("まだ")])
    expect(second.span).toEqual({ from: 1, to: 3 })
  })

  it("counts from where the piece starts in the words", () => {
    const result = reply(
      ["いる", "ます", "か"],
      [
        { text: "い", entries: [0] },
        { text: "ます", entries: [1] },
        { text: "か", entries: [2], word: 1 },
      ],
    )
    if (!result.ok) {
      throw new Error("unreachable")
    }
    const [first, ...rest] = result.entries
    const whole = { ...result, entries: [{ ...first!, match: ["いますか"] }, ...rest] }
    // The す of ます, so the word before, which keeps its own parts and shows which one the piece is in.
    const shown = openedReply(whole, "すか", false, () => 2, 0)
    expect(shown.split?.parts.map((part) => part.text)).toEqual(["い", "ます"])
    expect(shown.split?.opens).toBe(0)
    expect(shown.split?.clicked).toEqual([1])
    expect(shown.span).toEqual({ from: -2, to: 1 })
    expect(openedReply(whole, "すか", false, () => 2, 1).span).toEqual({ from: 1, to: 2 })
  })

  it("keeps the entries in no segment", () => {
    const result = hama()
    const more = result.ok ? { ...result, entries: [...result.entries, entry("phrase")] } : result
    expect(lemmas(more, 0)).toEqual(["は", "phrase"])
  })

  it("shows every word for a selection, without numbers, and when they don't count up", () => {
    const all = ["まだ", "は"]
    expect(lemmas(hama(), undefined)).toEqual(all)
    expect(lemmas(hama([undefined, undefined]), 0)).toEqual(all)
    expect(lemmas(hama([0, 2]), 0)).toEqual(all)
    expect(lemmas(hama([1, 1]), 0)).toEqual(all)
    expect(lemmas(hama([0, -1]), 0)).toEqual(all)
    expect(openedReply(hama([0, 2]), "はま", false, undefined, 0).split?.parts).toHaveLength(2)
  })

  it("shows every word when the clicked one has no entries", () => {
    const result = reply(["まだ"], [{ text: "は" }, { text: "まだ", entries: [0], word: 1 }])
    const shown = openedReply(result, "はまだ", false, undefined, 0)
    expect(shown.split?.opens).toBe(1)
    expect(shown.span).toBeUndefined()
  })
})
