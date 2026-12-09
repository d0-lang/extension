import { readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { isFast, type Cue } from "$lib/subtitles/cues"
import { cuesOf, LINE_WIDTH, width } from "./cues"
import { parseJson3, type Json3 } from "./json3"

type Seg = { utf8: string; tOffsetMs?: number; isSpeakerChange?: number }

/** Auto captions as YouTube sends them: one event per line, each word timed from the line's start. */
const asr = (...lines: Array<Array<[text: string, ms: number, speakerChange?: boolean]>>): Json3 => ({
  events: lines.flatMap((words, index) => {
    const start = words[0]![1]
    const line = {
      tStartMs: start,
      dDurationMs: 5000,
      segs: words.map(([utf8, ms, speakerChange]): Seg => ({
        utf8,
        tOffsetMs: ms - start,
        ...(speakerChange === true && { isSpeakerChange: 1 }),
      })),
    }
    // Each line after the first also comes with the break that rolls the one before it up.
    return index === 0
      ? [line]
      : [{ tStartMs: start, dDurationMs: 0, aAppend: 1, segs: [{ utf8: "\n" }] }, line]
  }),
})

const creator = (...events: Array<[text: string, startMs: number, endMs: number]>): Json3 => ({
  events: events.map(([utf8, startMs, endMs]) => ({
    tStartMs: startMs,
    dDurationMs: endMs - startMs,
    segs: [{ utf8 }],
  })),
})

/** Words spoken 300 ms apart from `startMs`, each with its own spacing, as auto captions give it. */
const spoken = (text: string, startMs = 0): Array<[string, number]> =>
  text.split(/(?= )/u).map((word, index) => [word, startMs + index * 300])

const texts = (cues: ReadonlyArray<Cue>) => cues.map(({ text }) => text)

describe("cuesOf for auto captions", () => {
  it("cuts after a sentence once the cue is long enough", () => {
    const json3 = asr(spoken("Die Intelligenz gerät außer Kontrolle. Sie löst einen Atomkrieg aus."))
    expect(texts(cuesOf(json3, true))).toEqual([
      "Die Intelligenz gerät außer Kontrolle.",
      "Sie löst einen Atomkrieg aus.",
    ])
  })

  it("keeps a short sentence with the next", () => {
    expect(texts(cuesOf(asr(spoken("Hallo. Wie geht es dir heute so?")), true))).toEqual([
      "Hallo. Wie geht es dir heute so?",
    ])
  })

  it("cuts at a speaker change and drops the marker", () => {
    const json3 = asr([
      ["Czy", 0],
      [">> widzowie", 300, true],
      [" znajdź", 600],
    ])
    expect(texts(cuesOf(json3, true))).toEqual(["Czy", "widzowie znajdź"])
  })

  it("cuts at a long pause even in a short cue", () => {
    expect(texts(cuesOf(asr([...spoken("Nie wiem"), ...spoken(" Na lekarstwach", 5000)]), true))).toEqual([
      "Nie wiem",
      "Na lekarstwach",
    ])
  })

  it("cuts at a pause once the cue is long enough", () => {
    const json3 = asr([
      ...spoken("tötet in kurzer Zeit einen großen Teil"),
      ...spoken(" und widmet dann", 4000),
    ])
    expect(texts(cuesOf(json3, true))).toEqual(["tötet in kurzer Zeit einen großen Teil", "und widmet dann"])
  })

  it("keeps a short word with the word after it across a pause", () => {
    const json3 = asr([...spoken("il a mangé le dernier morceau de la"), ...spoken(" tarte", 4000)])
    expect(texts(cuesOf(json3, true))).toEqual(["il a mangé le dernier morceau de la tarte"])
  })

  it("puts a space between lines, but not between Japanese ones", () => {
    expect(texts(cuesOf(asr(spoken("gerät völlig"), spoken("außer Kontrolle", 600)), true))).toEqual([
      "gerät völlig außer Kontrolle",
    ])
    const japanese = asr(
      [
        ["今日", 0],
        ["は", 300],
      ],
      [["リレー", 600]],
    )
    expect(texts(cuesOf(japanese, true))).toEqual(["今日はリレー"])
  })

  it("puts no space after a Japanese line of one character", () => {
    expect(texts(cuesOf(asr([["今日", 0]], [["は", 300]], [["晴れ", 600]]), true))).toEqual(["今日は晴れ"])
  })

  it("cuts a cue that grows too wide after its clause", () => {
    const json3 = asr(
      spoken(
        "Heute, mehr als 40 Jahre später, warnen einige KI-Forscher vor einem Risiko, das zumindest in einem Punkt an diese Geschichte erinnert",
      ),
    )
    expect(texts(cuesOf(json3, true))).toEqual([
      "Heute, mehr als 40 Jahre später, warnen\neinige KI-Forscher vor einem Risiko,",
      "das zumindest in einem Punkt\nan diese Geschichte erinnert",
    ])
  })

  it("keeps a Japanese particle with its word across a pause", () => {
    const json3 = asr([
      ["こんにちは今日の動画は", 0],
      ["リレー", 300],
      ["に", 2000],
      ["つい", 2100],
      ["て", 2200],
    ])
    expect(texts(cuesOf(json3, true))).toEqual(["こんにちは今日の動画はリレーについて"])
  })

  it("keeps a Japanese compound together across a pause", () => {
    const json3 = asr([
      ["輸入消費税とかの", 0],
      ["経理", 300],
      ["関係", 2000],
    ])
    expect(texts(cuesOf(json3, true))).toEqual(["輸入消費税とかの経理関係"])
  })

  it("keeps a word whole that auto captions cut in two", () => {
    const json3 = asr([
      ["今回の動画ではリレーの仕組みとその", 0],
      ["使い", 300],
      ["方", 2000],
      ["を", 2300],
    ])
    expect(texts(cuesOf(json3, true))).toEqual(["今回の動画ではリレーの仕組みとその使い方を"])
  })

  it("ends a polite Japanese sentence", () => {
    const json3 = asr([
      ["今日はリレーの仕組みについての動画", 0],
      ["です", 300],
      ["制御盤", 600],
    ])
    expect(texts(cuesOf(json3, true))).toEqual(["今日はリレーの仕組みについての動画です", "制御盤"])
  })

  it("drops sounds and bleeps, cutting where they were", () => {
    const json3 = asr([
      ...spoken("模型を作っていき"),
      [" [音楽]", 900],
      ["ます", 6000],
      ...spoken(" Co to", 7000),
      [" [ __ ]", 7600],
      [" jest", 7900],
    ])
    expect(texts(cuesOf(json3, true))).toEqual(["模型を作っていき", "ます Co to jest"])
  })

  it("puts punctuation sent as a piece of its own right after its word, even at a line's start", () => {
    const json3 = asr(
      [
        ["field", 0],
        ["—", 200],
        ["that", 300],
        [" is", 500],
      ],
      [
        [",", 700],
        [" in", 800],
        [" short", 1000],
      ],
    )
    expect(texts(cuesOf(json3, true))).toEqual(["field—that is, in short"])
  })

  it("keeps punctuation with its word across a pause", () => {
    const json3 = asr([...spoken("Quick recipes and simple ingredients"), [".", 3000]])
    expect(texts(cuesOf(json3, true))).toEqual(["Quick recipes and simple ingredients."])
  })

  it("shows a cue until the next one, or a while after its last word", () => {
    const json3 = asr([
      ...spoken("Nie wiem, co mam teraz na to powiedzieć."),
      ...spoken(" Na lekarstwach.", 2400),
      ...spoken(" No tak", 10_000),
    ])
    expect(cuesOf(json3, true).map(({ startMs, endMs }) => [startMs, endMs])).toEqual([
      [0, 2400],
      [2400, 4700],
      [10_000, 12_300],
    ])
  })
})

describe("cuesOf for auto captions without word timings", () => {
  it("cuts YouTube's cues into short ones, timing each word by where it sits", () => {
    const json3 = creator([
      "Wczoraj wieczorem gotowaliśmy dla całej rodziny.\nPotem zjedliśmy ciasto przy świecach.",
      0,
      8000,
    ])
    expect(cuesOf(json3, true)).toEqual([
      { startMs: 0, endMs: 4558, text: "Wczoraj wieczorem gotowaliśmy\ndla całej rodziny." },
      { startMs: 4558, endMs: 9163, text: "Potem zjedliśmy ciasto przy świecach." },
    ])
  })

  it("spreads a cue's words only until the next cue starts", () => {
    const json3 = creator(
      ["Wczoraj wieczorem gotowaliśmy dla całej rodziny.\nPotem zjedliśmy ciasto przy świecach.", 0, 8000],
      ["Było miło.", 2000, 4000],
    )
    expect(cuesOf(json3, true)[1]!.startMs).toBeLessThan(2000)
  })

  it("cuts at a new speaker and drops the marker", () => {
    const json3 = creator([">> Tak, tak.\n>> Dobrze.", 0, 4000])
    expect(texts(cuesOf(json3, true))).toEqual(["Tak, tak.", "Dobrze."])
  })

  it("leaves out a cue that only describes a sound", () => {
    const json3 = creator(
      ["(Helle Klänge)", 0, 1000],
      [">> (Applaus)", 1000, 2000],
      ["Künstliche Intelligenz (KI)", 2000, 4000],
    )
    expect(texts(cuesOf(json3, true))).toEqual(["Künstliche Intelligenz (KI)"])
  })

  it("cuts at a new speaker in a wide script too", () => {
    const json3 = creator(["今日は\n>> はい", 0, 4000])
    expect(texts(cuesOf(json3, true))).toEqual(["今日は", "はい"])
  })

  it("drops a sound with spaces in it whole", () => {
    const json3 = creator(["Ala [ __ ] ma kota", 0, 4000], ["[Muzyka]", 4000, 6000])
    expect(texts(cuesOf(json3, true))).toEqual(["Ala ma kota"])
  })

  it("splits a wide script into its words", () => {
    const json3 = creator(["今日はいい天気ですね。明日は雨が降るそうです。週末は晴れるといいですね", 0, 6000])
    for (const { text } of cuesOf(json3, true)) {
      for (const line of text.split("\n")) {
        expect(width(line), text).toBeLessThanOrEqual(LINE_WIDTH)
      }
    }
  })
})

describe("cuesOf for creator captions", () => {
  it("keeps each cue and its lines", () => {
    const json3 = creator(
      [" Sie löst eigenständig \n einen Atomkrieg aus, ", 2960, 5080],
      ["制御盤や\n電気機器", 5200, 8000],
    )
    expect(cuesOf(json3, false)).toEqual([
      { startMs: 2960, endMs: 5080, text: "Sie löst eigenständig\neinen Atomkrieg aus," },
      { startMs: 5200, endMs: 8000, text: "制御盤や\n電気機器" },
    ])
  })

  it("drops the padding of no-break spaces", () => {
    expect(texts(cuesOf(creator(["Дуже добре,\u00a0\nдякую.\u00a0\u00a0", 0, 1000]), false))).toEqual([
      "Дуже добре,\nдякую.",
    ])
  })

  it("drops sounds, and cues that only describe one", () => {
    const json3 = creator(
      ["[Music]", 0, 1000],
      ["(Helle Klänge)", 1000, 2000],
      ["♪ Künstliche Intelligenz (KI) ♪", 2000, 3000],
    )
    expect(texts(cuesOf(json3, false))).toEqual(["Künstliche Intelligenz (KI)"])
  })

  it("ends a cue where the next starts", () => {
    const cues = cuesOf(creator(["Raz", 0, 3000], ["Dwa", 2000, 4000]), false)
    expect(cues.map(({ startMs, endMs }) => [startMs, endMs])).toEqual([
      [0, 2000],
      [2000, 4000],
    ])
  })

  it("skips events without text", () => {
    expect(
      cuesOf({ events: [{ tStartMs: 0, dDurationMs: 9000 }, ...creator([" \n ", 0, 1000]).events] }, false),
    ).toEqual([])
  })
})

describe("cuesOf on recorded tracks", () => {
  const directory = new URL("./fixtures/", import.meta.url)
  const tracks = readdirSync(directory).map((name) => {
    const json3 = parseJson3(JSON.parse(readFileSync(new URL(name, directory), "utf8")))!
    const asr = name.includes(".asr.")
    return { name, asr, json3 }
  })
  /** All the letters in a track, to compare without spacing, speaker markers or sounds. */
  const letters = (text: string) => text.replace(/\s|>>|\[[^\]]*\]|♪|\([^)]*\)/gu, "")

  it.each(tracks)("$name shows cues in order, one at a time", ({ json3, asr }) => {
    const cues = cuesOf(json3, asr)
    expect(cues.length).toBeGreaterThan(0)
    for (const [index, cue] of cues.entries()) {
      expect(cue.startMs).toBeLessThan(cue.endMs)
      expect(cue.endMs).toBeLessThanOrEqual(cues[index + 1]?.startMs ?? Infinity)
    }
  })

  it.each(tracks)("$name keeps every word", ({ json3, asr }) => {
    const source = json3.events
      .filter(({ aAppend }) => aAppend !== 1)
      .flatMap(({ segs = [] }) => segs.map(({ utf8 }) => utf8))
      .join("")
    expect(letters(texts(cuesOf(json3, asr)).join(""))).toBe(letters(source))
  })

  it.each(tracks.filter(({ asr }) => asr))("$name fits each cue in two lines", ({ json3 }) => {
    for (const { text } of cuesOf(json3, true)) {
      const lines = text.split("\n")
      expect(lines.length, text).toBeLessThanOrEqual(2)
      for (const line of lines) {
        expect(width(line), text).toBeLessThanOrEqual(LINE_WIDTH)
      }
    }
  })
})

describe("cuesOf on a long track", () => {
  /**
   * Tracks are cut while the player loads the video, on the page's own thread.
   * Measured against segmenting the same text, which the cut does once anyway, so a slow machine slows both.
   * Cutting takes 4 to 10 times as long as that, and took 80 to 400 times before each word's width and score were kept.
   */
  const MAX_SLOWDOWN = 30
  const MINUTES = 60
  const FIXTURE_MINUTES = 5

  const directory = new URL("./fixtures/", import.meta.url)
  const names = readdirSync(directory).filter((name) => name.includes(".asr."))

  /** The recorded start of a track over and over, each copy later in time, since fixtures keep only five minutes. */
  const long = (name: string): Json3 => {
    const { events } = parseJson3(JSON.parse(readFileSync(new URL(name, directory), "utf8")))!
    return {
      events: Array.from({ length: MINUTES / FIXTURE_MINUTES }, (_, copy) =>
        events.map((event) => ({ ...event, tStartMs: event.tStartMs + copy * FIXTURE_MINUTES * 60_000 })),
      ).flat(),
    }
  }

  /** The fastest of a few runs, so a pause in the test runner does not fail it. */
  const fastest = (run: () => unknown): number =>
    Math.min(
      ...Array.from({ length: 5 }, () => {
        const start = performance.now()
        run()
        return performance.now() - start
      }),
    )

  it.each(names)("cuts an hour of %s in time", (name) => {
    const json3 = long(name)
    const text = json3.events.flatMap(({ segs = [] }) => segs.map(({ utf8 }) => utf8)).join("")
    const segmenter = new Intl.Segmenter(undefined, { granularity: "word" })
    const reference = fastest(() => Array.from(segmenter.segment(text)))
    expect(fastest(() => cuesOf(json3, true)) / reference).toBeLessThan(MAX_SLOWDOWN)
  })
})

describe("isFast on recorded tracks", () => {
  it.each(["fr.manual.json", "de.manual.uN1Zx-Ia-SE.json", "fr.asr.json"])("finds %s calm", (name) => {
    const json3 = parseJson3(
      JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8")),
    )!
    expect(isFast(cuesOf(json3, name.includes(".asr.")))).toBe(false)
  })
})
