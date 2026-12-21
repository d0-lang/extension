import { describe, expect, it } from "vitest"
import {
  entriesForLemma,
  isAllowedAudioUrl,
  isValidSplit,
  linkSense,
  partsCovering,
  playableAudio,
  splitBySegments,
  splitWord,
} from "./entries"

const entry = (
  lemma: string,
  senses: Array<{ glosses: Array<string>; see?: Array<string> }>,
  pos = "NOUN",
) => ({
  lemma,
  pos,
  senses,
})

const links = (text: string, see: Array<string>) =>
  linkSense(text, see).parts.flatMap(({ target }) => (target === undefined ? [] : [target]))

describe("entriesForLemma", () => {
  it("drops other lemmas and ignores case", () => {
    const entries = [
      entry("mat", []),
      entry("Mata", [], "PROPN"),
      entry("mata", []),
      entry("matać", [], "VERB"),
    ]
    expect(entriesForLemma(entries, "mata").map(({ lemma }) => lemma)).toEqual(["Mata", "mata"])
  })

  it("can leave nothing", () => {
    expect(entriesForLemma([entry("mat", [])], "mata")).toEqual([])
  })
})

describe("linkSense", () => {
  it("leaves text without see as one part", () => {
    expect(linkSense("king [chess]", [])).toEqual({
      parts: [{ text: "king [chess]", target: undefined }],
      unfound: [],
    })
  })

  it("finds a target inside a merged sense", () => {
    expect(linkSense("king; synonym of państwo; queen", ["państwo"])).toEqual({
      parts: [
        { text: "king; synonym of ", target: undefined },
        { text: "państwo", target: "państwo" },
        { text: "; queen", target: undefined },
      ],
      unfound: [],
    })
  })

  it("finds two targets split by a slash", () => {
    const { parts, unfound } = linkSense("synonym of zwyczajny /ordynarny", ["zwyczajny", "ordynarny"])
    expect(parts.map(({ text }) => text).join("")).toBe("synonym of zwyczajny /ordynarny")
    expect(parts.flatMap(({ target }) => target ?? [])).toEqual(["zwyczajny", "ordynarny"])
    expect(unfound).toEqual([])
  })

  it("does not match inside a longer word, including next to a non-ASCII letter", () => {
    expect(links("synonym of matka", ["mat", "x"])).toEqual([])
    expect(links("państwo", ["pa", "x"])).toEqual([])
    expect(links("państwo", ["stwo", "x"])).toEqual([])
  })

  it("links the whole text when its only target is not in it", () => {
    expect(linkSense("synonym of rodzice", ["rodzic"])).toEqual({
      parts: [{ text: "synonym of rodzice", target: "rodzic" }],
      unfound: [],
    })
  })

  it("returns missing targets when there are several", () => {
    expect(linkSense("synonym of zwyczajny", ["zwyczajny", "ordynarny"])).toEqual({
      parts: [
        { text: "synonym of ", target: undefined },
        { text: "zwyczajny", target: "zwyczajny" },
      ],
      unfound: ["ordynarny"],
    })
  })

  it("links every occurrence", () => {
    expect(links("synonym of dziób (a); synonym of dziób (b)", ["dziób"])).toEqual(["dziób", "dziób"])
  })

  it("links with the see spelling when the text differs in case", () => {
    expect(linkSense("Państwo", ["państwo"]).parts).toEqual([{ text: "Państwo", target: "państwo" }])
  })

  it("matches multi-word targets across any separator", () => {
    expect(links("synonym of wychodzić za mąż (“to marry”)", ["wychodzić za mąż"])).toEqual([
      "wychodzić za mąż",
    ])
    expect(linkSense("synonym of śmigus-dyngus", ["śmigus-dyngus"]).parts).toEqual([
      { text: "synonym of ", target: undefined },
      { text: "śmigus-dyngus", target: "śmigus-dyngus" },
    ])
  })

  it("matches multi-word targets, longest first", () => {
    expect(links("synonym of mimo to", ["mimo", "mimo to"])).toEqual(["mimo to"])
    expect(linkSense("synonym of mimo to", ["mimo", "mimo to"]).unfound).toEqual(["mimo"])
  })

  it("treats punctuation in a target as a separator", () => {
    expect(links("see a.b and axb", ["a.b"])).toEqual(["a.b"])
  })

  it("matches a target without its bracketed part", () => {
    expect(linkSense("divdabis (-is) → nogrimt: pilnīgi iegrimt", ["nogrimt (nogrimstu, nogrimu)"])).toEqual({
      parts: [
        { text: "divdabis (-is) → ", target: undefined },
        { text: "nogrimt", target: "nogrimt (nogrimstu, nogrimu)" },
        { text: ": pilnīgi iegrimt", target: undefined },
      ],
      unfound: [],
    })
    expect(linkSense("synonym of Hund", ["(der) Hund"]).parts).toEqual([
      { text: "synonym of ", target: undefined },
      { text: "Hund", target: "(der) Hund" },
    ])
  })

  it("prefers the whole target when the text has its bracketed part", () => {
    expect(linkSense("see likt (lieku, liku) and likt", ["likt (lieku, liku)"]).parts).toEqual([
      { text: "see ", target: undefined },
      { text: "likt (lieku, liku", target: "likt (lieku, liku)" },
      { text: ") and ", target: undefined },
      { text: "likt", target: "likt (lieku, liku)" },
    ])
  })

  it("prefers a whole target over another one's bare run of the same length", () => {
    expect(linkSense("likt", ["likt (lieku, liku)", "likt"])).toEqual({
      parts: [{ text: "likt", target: "likt" }],
      unfound: ["likt (lieku, liku)"],
    })
  })

  it("counts a target found without its bracketed part as found", () => {
    expect(
      linkSense("nogrimt; likt", ["nogrimt (nogrimstu, nogrimu)", "likt (lieku, liku)", "kāpt"]),
    ).toEqual({
      parts: [
        { text: "nogrimt", target: "nogrimt (nogrimstu, nogrimu)" },
        { text: "; ", target: undefined },
        { text: "likt", target: "likt (lieku, liku)" },
      ],
      unfound: ["kāpt"],
    })
  })

  it("ignores blank and repeated targets", () => {
    expect(linkSense("text", ["", " ", "-", "x", "X"]).parts).toEqual([{ text: "text", target: "x" }])
  })
})

describe("isValidSplit", () => {
  const segments = [{ text: "Arbeit", entries: [0] }, { text: "s" }, { text: "amt", entries: [1, 2] }]
  const three = [entry("Arbeit", []), entry("Amt", []), entry("Amt", [])]

  it("accepts a split that spells the word", () => {
    expect(isValidSplit(segments, "Arbeitsamt", three)).toBe(true)
  })

  it("rejects texts that do not join to the word as sent", () => {
    expect(isValidSplit(segments, "arbeitsamt", three)).toBe(false)
  })

  it("rejects an index out of range or claimed twice", () => {
    expect(isValidSplit(segments, "Arbeitsamt", three.slice(0, 2))).toBe(false)
    expect(
      isValidSplit(
        [
          { text: "ab", entries: [0] },
          { text: "c", entries: [0] },
        ],
        "abc",
        three.slice(0, 1),
      ),
    ).toBe(false)
  })

  describe("for a word the tokenizer cut short", () => {
    const studying = [
      { ...entry("勉強する", [], "VERB"), match: ["勉強しています"] },
      entry("勉強", []),
      entry("する", [], "VERB"),
      entry("ている", [], "AUX"),
      entry("ます", [], "AUX"),
    ]
    const pieces = [
      { text: "勉強", entries: [1] },
      { text: "し", entries: [2] },
      { text: "てい", entries: [3] },
      { text: "ます", entries: [4] },
    ]

    it("accepts a split of the first entry's match", () => {
      expect(splitWord(pieces, studying, "勉強")).toBe("勉強しています")
      expect(isValidSplit(pieces, "勉強", studying)).toBe(true)
    })

    it("accepts a split of the piece as sent", () => {
      expect(splitWord([{ text: "勉強", entries: [1] }], studying, "勉強")).toBe("勉強")
      expect(isValidSplit([{ text: "勉強", entries: [1] }], "勉強", studying)).toBe(true)
    })

    it("rejects a split of neither the match nor the word", () => {
      expect(splitWord(pieces.slice(0, 3), studying, "勉強")).toBeUndefined()
      expect(isValidSplit(pieces.slice(0, 3), "勉強", studying)).toBe(false)
    })

    it("does not take the match when it does not contain the word", () => {
      expect(isValidSplit(pieces, "食", studying)).toBe(false)
    })

    it("does not take a match on a later entry", () => {
      const later = [entry("勉強", []), ...studying]
      expect(isValidSplit(pieces, "勉強", later)).toBe(false)
    })

    it("does not take a match of two strings, which is a phrase", () => {
      const phrase = [{ ...studying[0]!, match: ["勉強しています", "毎日"] }, ...studying.slice(1)]
      expect(isValidSplit(pieces, "勉強", phrase)).toBe(false)
      expect(isValidSplit([{ text: "勉", entries: [1] }, { text: "強" }], "勉強", phrase)).toBe(true)
    })
  })

  it("keeps a split of the word inside a phrase of one string", () => {
    const phrase = [
      { ...entry("pour que", [], "SCONJ"), match: ["pour qu'il"] },
      entry("il", [], "PRON"),
      entry("que", [], "SCONJ"),
    ]
    const pieces = [
      { text: "qu'", entries: [2] },
      { text: "il", entries: [1] },
    ]
    expect(splitWord(pieces, phrase, "qu'il")).toBe("qu'il")
    expect(isValidSplit(pieces, "qu'il", phrase)).toBe(true)
  })
})

describe("splitBySegments", () => {
  it("puts entries in no segment first, for the whole word", () => {
    const entries = [entry("Arbeitsamt", []), entry("Arbeit", []), entry("Amt", [])]
    const { whole, parts } = splitBySegments(entries, [
      { text: "Arbeit", entries: [1] },
      { text: "s" },
      { text: "amt", entries: [2] },
    ])
    expect(whole.map(({ lemma }) => lemma)).toEqual(["Arbeitsamt"])
    expect(parts.map(({ text, entries }) => [text, entries.map(({ lemma }) => lemma)])).toEqual([
      ["Arbeit", ["Arbeit"]],
      ["s", []],
      ["amt", ["Amt"]],
    ])
  })
})

describe("partsCovering", () => {
  const texts = ["勉強", "し", "てい", "ます"]

  it("finds the part a piece of the word sits in", () => {
    expect(partsCovering(texts, 0, 2)).toEqual([0])
    expect(partsCovering(texts, 3, 4)).toEqual([2])
  })

  it("finds every part a piece overlaps", () => {
    expect(partsCovering(texts, 1, 4)).toEqual([0, 1, 2])
  })
})

describe("isAllowedAudioUrl", () => {
  const server = "https://dict.example"

  it("allows the answering server's own host and Wikimedia", () => {
    expect(isAllowedAudioUrl("https://dict.example/audio/mutter.ogg", server)).toBe(true)
    expect(isAllowedAudioUrl("https://upload.wikimedia.org/a.ogg", undefined)).toBe(true)
  })

  it("rejects other hosts, other ports and plain http", () => {
    expect(isAllowedAudioUrl("https://tracker.example/a.ogg", server)).toBe(false)
    expect(isAllowedAudioUrl("https://dict.example:8443/a.ogg", server)).toBe(false)
    expect(isAllowedAudioUrl("http://dict.example/a.ogg", "http://dict.example")).toBe(false)
    expect(isAllowedAudioUrl("https://dict.example/a.ogg", undefined)).toBe(false)
  })
})

describe("playableAudio", () => {
  const withAudio = (audio: Array<{ url: string; source?: string }>) => ({
    ...entry("die Mutter", [{ glosses: ["mother"] }]),
    pron: { audio },
  })

  it("plays the first recording the host rule allows", () => {
    const played = {
      url: "https://upload.wikimedia.org/b.ogg",
      source: "https://commons.wikimedia.org/wiki/File:B.ogg",
    }
    expect(playableAudio(withAudio([{ url: "https://tracker.example/a.ogg" }, played]), undefined)).toEqual(
      played,
    )
  })

  it("plays nothing without an allowed recording", () => {
    expect(
      playableAudio(withAudio([{ url: "http://upload.wikimedia.org/a.ogg" }]), undefined),
    ).toBeUndefined()
    expect(playableAudio(entry("die Mutter", []), undefined)).toBeUndefined()
  })
})
