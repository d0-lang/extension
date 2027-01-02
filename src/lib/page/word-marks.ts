/**
 * Writes the marks texts leave out into a looked-up word on the page, `руки` as `руки́` and `كتب` as `كُتُب`, and reads
 * the page without them, so servers and Anki get a word as its author wrote it.
 */
import { textParts } from "./text"

/** A letter with the marks that follow it. */
const LETTER = /\P{M}\p{M}*|\p{M}+/gu

const WORD = /[\p{L}\p{M}]+/gu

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

export const lettersOf = (text: string): Array<string> => text.match(LETTER) ?? []

/** The words written on this page, in lower case as the page has them, each with the letters its author wrote. */
const written = new Map<string, Array<string>>()

/**
 * `text` from the page without the marks written into it, and where each character left was in it. A word its author
 * marked the same way loses them too. `ё` for `е` stays, as it is how the word is spelled.
 */
export const withoutMarks = (text: string): { text: string; rawIndex: Array<number> } => {
  let plain = ""
  const rawIndex: Array<number> = []
  let read = 0
  const add = (part: string, length = part.length) => {
    for (let at = 0; at < part.length; at++) {
      rawIndex.push(read + at)
    }
    plain += part
    read += length
  }
  for (const { 0: word, index } of text.matchAll(WORD)) {
    const letters = written.get(word.toLowerCase())
    if (letters !== undefined) {
      add(text.slice(read, index))
      for (const [at, shown] of lettersOf(word).entries()) {
        const own = letters[at]!
        // The page's styles can show a word in capitals.
        add(shown === shown.toLowerCase() ? own : own.toUpperCase(), shown.length)
      }
    }
  }
  add(text.slice(read))
  return { text: plain, rawIndex }
}

const partsOf = (letter: string): { base: string; marks: Array<string> } => {
  const [base = "", ...marks] = letter.normalize("NFD")
  return { base, marks }
}

/** Whether `marked` is `letter` with the same marks or more. */
const isMarked = (letter: string, marked: string): boolean => {
  const own = partsOf(letter)
  const other = partsOf(marked)
  return (
    own.base === other.base &&
    other.marks.length <= Math.max(MAX_MARKS, own.marks.length) &&
    other.marks.every((mark) => /\p{Mn}/u.test(mark)) &&
    own.marks.every((mark) => other.marks.includes(mark))
  )
}

const isSame = (a: string, b: string): boolean => a.normalize("NFC") === b.normalize("NFC")

/**
 * The letters of `word` as `marked` has them, the same word with its marks. Undefined when it is anything but that,
 * as it comes from a server.
 */
export const markedLetters = (word: string, marked: string): Array<string> | undefined => {
  const own = lettersOf(word)
  const others = lettersOf(marked)
  return own.length === others.length && own.every((letter, at) => isMarked(letter, others[at]!))
    ? own.map((letter, at) => (isSame(letter, others[at]!) ? letter : others[at]!.normalize("NFC")))
    : undefined
}

/** Remembers the words of `letters`, which were written over `own`. */
const remember = (own: ReadonlyArray<string>, letters: ReadonlyArray<string>) => {
  let at = 0
  for (const word of letters.join("").split(/([^\p{L}\p{M}]+)/u)) {
    const shown = lettersOf(word)
    const plain = shown.map((letter, index) => (/\p{M}/u.test(letter) ? own[at + index]! : letter))
    if (plain.some((letter, index) => letter !== shown[index])) {
      written.set(
        word.toLowerCase(),
        plain.map((letter) => letter.toLowerCase()),
      )
    }
    at += shown.length
  }
}

/** A letter on the page, at `at` of its text node. */
type Drawn = { text: Text; at: number; shown: string; element: Element | null }

const drawnIn = (range: Range): Array<Drawn> =>
  textParts(range).flatMap(({ startContainer, startOffset, endOffset }) => {
    const text = startContainer as Text
    let at = startOffset
    return lettersOf(text.data.slice(startOffset, endOffset)).map((shown) => {
      const letter = { text, at, shown, element: text.parentElement }
      at += shown.length
      return letter
    })
  })

/** Whether the user writes in `element`, whose text is theirs. */
const isWritten = (element: Element): boolean =>
  element.ownerDocument.designMode === "on" ||
  (element instanceof HTMLElement && element.isContentEditable) ||
  element.closest("textarea, [role=textbox]") !== null

let canvas: CanvasRenderingContext2D | null | undefined

/** Whether the font of `element` draws `to` with each mark on its own letter of `from`. Many draw it on the next. */
const drawsMarks = (element: Element, from: ReadonlyArray<string>, to: ReadonlyArray<string>): boolean => {
  canvas ??= document.createElement("canvas").getContext("2d")
  if (canvas === null) {
    return false
  }
  const { fontStyle, fontWeight, fontFamily } = getComputedStyle(element)
  canvas.font = `${fontStyle} ${fontWeight} ${MEASURED_PX}px ${fontFamily}`
  const measure = (text: string) => canvas!.measureText(text)
  const isAsWide = (a: string, b: string, slack: number) =>
    Math.abs(measure(a).width - measure(b).width) <= slack
  if (from.some((letter) => JOINED.test(letter))) {
    return isAsWide(from.join(""), to.join(""), JOINED_SLACK_PX)
  }
  return from.every((letter, at) => {
    const marked = to[at]!
    const reach = measure(marked).actualBoundingBoxRight - measure(letter).actualBoundingBoxRight
    return (
      letter === marked ||
      (isAsWide(letter, marked, WIDTH_SLACK_PX) && reach >= -WIDTH_SLACK_PX && reach <= REACH_PX)
    )
  })
}

/**
 * Writes `word`, which `range` covers, as `marked` has it, until the page is reloaded or writes it again. With `word`
 * itself, or marks the page's font can't draw, it takes off those from an earlier lookup. Only characters change, never
 * elements, and ranges keep covering the same letters. Says whether the word has the marks now.
 */
export const markWord = (range: Range, word: string, marked: string): boolean => {
  const own = lettersOf(word)
  const wanted = markedLetters(word, marked)
  const drawn = drawnIn(range)
  if (
    wanted === undefined ||
    // The page may have changed since it was looked up.
    drawn.length !== own.length ||
    !drawn.every(({ shown }, at) => isMarked(own[at]!, shown)) ||
    drawn.some(({ element }) => element === null || isWritten(element))
  ) {
    return false
  }
  const fits = [...new Set(drawn.map(({ element }) => element!))].every((element) => {
    const isIn = (_: string, at: number) => drawn[at]!.element === element
    return drawsMarks(element, own.filter(isIn), wanted.filter(isIn))
  })
  const letters = fits ? wanted : own
  // From the end, so the places before a letter stay right.
  for (const [at, { text, at: start, shown }] of [...drawn.entries()].reverse()) {
    if (!isSame(shown, letters[at]!)) {
      // Not in one step, which would take a range that ends here back to where the letter starts.
      text.insertData(start, letters[at]!)
      text.deleteData(start + letters[at]!.length, shown.length)
    }
  }
  remember(own, letters)
  return fits
}
