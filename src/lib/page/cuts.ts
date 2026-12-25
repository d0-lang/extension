/**
 * Trades a piece of text the browser cut across several words for the one word that was pointed at. Browsers have no
 * dictionary to cut Japanese or Chinese by, so `はま` can be a piece of `は` and `まだ`. The server's answer to a piece
 * numbers its words, and holds the answer to each, so the word opens as if the browser had cut it right.
 */
import type { ContentScriptContext } from "wxt/utils/content-script-context"
import { splitWord } from "$lib/dict/entries"
import type { LookupEntry, LookupSegment } from "$lib/dict/types"
import type { LookupReply } from "$lib/messages"
import type { Sentence } from "./sentence"
import { firstText, indexIn, rangeIn, runAround, textRects } from "./text"

type Point = { x: number; y: number }

/** Some text and the range over it. */
type Hit = { word: string; range: Range }

/** A word of an answer over several: its letters `[from, to)` of their text, and what the answer has for it alone. */
type Word = { from: number; to: number; entries: Array<LookupEntry>; segments: Array<LookupSegment> }

/** The words `segments` number, without those that have no entries. None when the numbers are not one after another. */
export const wordsOf = (
  entries: ReadonlyArray<LookupEntry>,
  segments: ReadonlyArray<LookupSegment>,
): Array<Word> => {
  const numbers = segments.map(({ word }) => word ?? 0)
  const last = numbers.at(-1) ?? 0
  if (last === 0 || !numbers.every((number, index) => [0, 1].includes(number - (numbers[index - 1] ?? 0)))) {
    return []
  }
  let to = 0
  return Array.from({ length: last + 1 }, (_, number) => {
    const own = segments.filter((_, index) => numbers[index] === number)
    const others = segments.filter((segment) => !own.includes(segment)).flatMap(({ entries = [] }) => entries)
    const kept = [...entries.keys()].filter((index) => !others.includes(index))
    const from = to
    to += own.map(({ text }) => text).join("").length
    return {
      from,
      to,
      // Without `match`, which names all the words together.
      entries: kept.map((index) => ({ ...entries[index]!, match: undefined })),
      segments: own.map(({ text, entries = [] }) => ({
        text,
        entries: entries.map((index) => kept.indexOf(index)),
      })),
    }
  }).filter(({ segments }) => segments.some(({ entries }) => entries.length > 0))
}

/** The letters `[from, to)` counted from the start of `range`, so before it when negative. */
const lettersFrom = (range: Range, from: number, to: number): Range | undefined => {
  const text = firstText(range)
  if (text === undefined) {
    return undefined
  }
  const run = runAround(text, Math.max(-from, to))
  const start = indexIn(run, range.startContainer, range.startOffset)
  return start + from < 0 ? undefined : rangeIn(run, start + from, start + to)
}

/** Which letter of `hit` is at `point`, from 0. */
const letterAt = ({ word, range }: Hit, { x, y }: Point): number | undefined => {
  const letters = Array.from(word, (_, index) => lettersFrom(range, index, index + 1))
  const index = letters.findIndex(
    (letter) =>
      letter !== undefined &&
      textRects(letter).some(
        ({ left, right, top, bottom }) => x >= left && x <= right && y >= top && y <= bottom,
      ),
  )
  return index < 0 ? undefined : index
}

/** Whether both start at the same place in the page. */
export const isSamePlace = (a: Range | undefined, b: Range): boolean =>
  a?.startContainer === b.startContainer && a.startOffset === b.startOffset

export const createCuts = (ctx: ContentScriptContext) => {
  let moved: Point | undefined
  /** Where it was before it left the word for an item of the context menu. */
  let pressed: Point | undefined
  /** The last piece answered, and its words by their letters, counted from the start of the piece. */
  let piece: Range | undefined
  let words: Array<Hit & { from: number; to: number; reply: LookupReply }> = []

  const track = ({ clientX: x, clientY: y, type }: PointerEvent) => {
    moved = { x, y }
    pressed = type === "pointerdown" ? moved : pressed
  }
  ctx.addEventListener(window, "pointermove", track, { capture: true, passive: true })
  ctx.addEventListener(window, "pointerdown", track, { capture: true, passive: true })

  /** The letter of `hit` pointed at, from 0. The first when none is, as with a gamepad. */
  const pointedLetter = (hit: Hit): number =>
    (moved && letterAt(hit, moved)) ?? (pressed && letterAt(hit, pressed)) ?? 0

  return {
    pointedLetter,
    /** Remembers the words `reply` says `hit` is cut across. */
    learn: ({ word, range }: Hit, reply: LookupReply, context: Sentence | undefined) => {
      piece = range
      words = []
      if (!reply.ok || reply.segments === undefined) {
        return
      }
      const whole = splitWord(reply.segments, reply.entries, word) ?? word
      const start = whole === word ? 0 : (context?.offsetIn(whole) ?? whole.indexOf(word))
      words = wordsOf(reply.entries, reply.segments).flatMap(({ from, to, ...answer }) => {
        const own = { word: whole.slice(from, to), from: from - start, to: to - start }
        const letters = lettersFrom(range, own.from, own.to)
        return letters === undefined ? [] : [{ ...own, range: letters, reply: { ...reply, ...answer } }]
      })
    },
    /** `hit` as the word that holds `letter` of it, when it is the piece last learned. Else `hit` itself. */
    corrected: <T extends Hit>(hit: T, letter: number = pointedLetter(hit)): T => {
      const own = isSamePlace(piece, hit.range)
        ? words.find(({ from, to }) => from <= letter && letter < to)
        : undefined
      return own === undefined ? hit : { ...hit, word: own.word, range: own.range }
    },
    /** What the last piece's answer has for `hit`, when it is one of its words. */
    answerTo: (hit: Hit): LookupReply | undefined =>
      words.find(({ word, range }) => word === hit.word && isSamePlace(range, hit.range))?.reply,
    forget: () => {
      piece = undefined
      words = []
    },
  }
}
