/** Shows a looked-up word on the page with the marks texts leave out: `руки` as `руки́`, `كتب` as `كُتُب`. */
import { plainData, writeMarks, type MarkedLetter } from "./marked"
import { firstText, indexIn, runAround } from "./text"

/** A letter with the marks that follow it. */
const LETTER = /\P{M}\p{M}*|\p{M}+/gu

/** As many as a letter ever has: an Arabic one with a hamza, a doubling and a vowel. */
const MAX_MARKS = 3

/** Letters joined to the ones beside them, which only a whole word can be measured by. */
const JOINED = /\p{Script=Arabic}/u

/** Font size to measure at, so the shares below are pixels. */
const MEASURED_PX = 100

/** How much wider or narrower a marked letter may be. More means it is drawn in another font. */
const WIDTH_SLACK_PX = 2

/** The same for a joined word, whose letters can join another way. A font that breaks it apart at a mark adds 28 or more. */
const JOINED_SLACK_PX = 20

/**
 * How far a mark may reach past the right of its letter. One centred over a narrow `і` reaches 12, and one that a font
 * without a place for it draws beside its letter, over the next, 15 and more.
 */
const REACH_PX = 13

const split = (letter: string): { base: string; marks: Array<string> } => {
  const [base = "", ...marks] = letter.normalize("NFD")
  return { base, marks }
}

/**
 * The letters of `word` that differ in `marked`, the same word with its marks. The page's own marks and capitals stay.
 * Undefined when `marked` is anything but `word` with marks added, as it comes from a server.
 */
export const lettersToMark = (word: string, marked: string): Array<MarkedLetter> | undefined => {
  const own = word.match(LETTER) ?? []
  const others = marked.match(LETTER) ?? []
  if (own.length !== others.length) {
    return undefined
  }
  const letters: Array<MarkedLetter> = []
  let at = 0
  for (const [index, from] of own.entries()) {
    const { base, marks } = split(from)
    const other = split(others[index]!)
    if (
      base.toLowerCase() !== other.base.toLowerCase() ||
      other.marks.length > Math.max(MAX_MARKS, marks.length) ||
      !other.marks.every((mark) => /\p{Mn}/u.test(mark)) ||
      !marks.every((mark) => other.marks.includes(mark))
    ) {
      return undefined
    }
    if (other.marks.length > marks.length) {
      letters.push({ at, from, to: (base + other.marks.join("")).normalize("NFC") })
    }
    at += from.length
  }
  return letters
}

let canvas: CanvasRenderingContext2D | null | undefined

/** Whether the font of `element` draws `letters` of `word` with each mark on its own letter. Many draw it on the next. */
const drawsMarks = (element: Element, word: string, letters: ReadonlyArray<MarkedLetter>): boolean => {
  canvas ??= document.createElement("canvas").getContext("2d")
  if (canvas === null) {
    return false
  }
  const { fontStyle, fontWeight, fontFamily } = getComputedStyle(element)
  canvas.font = `${fontStyle} ${fontWeight} ${MEASURED_PX}px ${fontFamily}`
  const measure = (text: string) => canvas!.measureText(text)
  const isAsWide = (from: string, to: string, slack: number) =>
    Math.abs(measure(to).width - measure(from).width) <= slack
  if (JOINED.test(word)) {
    const marked = letters.reduceRight(
      (text, { at, from, to }) => text.slice(0, at) + to + text.slice(at + from.length),
      word,
    )
    return isAsWide(word, marked, JOINED_SLACK_PX)
  }
  return letters.every(({ from, to }) => {
    const reach = measure(to).actualBoundingBoxRight - measure(from).actualBoundingBoxRight
    return isAsWide(from, to, WIDTH_SLACK_PX) && reach >= -WIDTH_SLACK_PX && reach <= REACH_PX
  })
}

/** Whether the user writes in `element`, whose text is theirs. */
const isWritten = (element: Element): boolean =>
  element.ownerDocument.designMode === "on" ||
  (element instanceof HTMLElement && element.isContentEditable) ||
  element.closest("textarea, [role=textbox]") !== null

/**
 * Writes the marks of `marked` into `word`, which `range` covers, until the page is reloaded or writes the word again.
 * Without `marked`, or with one the page's font can't draw, it takes off those from an earlier lookup. Says whether the
 * word has any now.
 */
export const markWord = (range: Range, word: string, marked: string | undefined): boolean => {
  const first = firstText(range)
  if (first === undefined || !first.isConnected) {
    return false
  }
  const run = runAround(first, word.length)
  const start = indexIn(run, range.startContainer, range.startOffset)
  const end = start + word.length
  // The page may have changed since it was looked up.
  if (run.text.slice(start, end) !== word) {
    return false
  }
  const letters = (marked === undefined ? undefined : lettersToMark(word, marked)) ?? []
  const parts = run.nodes.flatMap(({ node, start: from }) => {
    const to = from + plainData(node).length
    const element = node.parentElement
    return from < end && to > start && element !== null
      ? [
          {
            node,
            element,
            from,
            to,
            letters: letters.filter(
              ({ at, from: own }) => start + at >= from && start + at + own.length <= to,
            ),
          },
        ]
      : []
  })
  if (parts.some(({ element }) => isWritten(element))) {
    return false
  }
  const fits =
    // A letter and its own marks can be in two nodes, which then are left as they are.
    parts.flatMap((part) => part.letters).length === letters.length &&
    parts.every((part) => part.letters.length === 0 || drawsMarks(part.element, word, part.letters))
  for (const part of parts) {
    writeMarks(
      part.node,
      Math.max(start - part.from, 0),
      Math.min(end, part.to) - part.from,
      fits ? part.letters.map((letter) => ({ ...letter, at: start + letter.at - part.from })) : [],
    )
  }
  return fits && letters.length > 0
}
