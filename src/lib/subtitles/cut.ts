/** Cutting a word's span where a mark starts or ends inside it. */
import { splitMarked } from "$lib/page/marked"

/** A range's start or end, as an offset into a text node. */
type Point = { range: Range; start: boolean; text: Text; offset: number }

/** A word's span that holds nothing but its text, so it can be cut without taking a reading or a style apart. */
const isPlainWord = (text: Text): boolean =>
  text.parentElement?.dataset.word !== undefined && text.parentElement.childNodes.length === 1

const pointsOf = (ranges: ReadonlyArray<Range>): Array<Point> =>
  ranges.flatMap((range) =>
    [
      { range, start: true, node: range.startContainer, offset: range.startOffset },
      { range, start: false, node: range.endContainer, offset: range.endOffset },
    ].flatMap(({ node, ...point }) => (node instanceof Text ? [{ ...point, text: node }] : [])),
  )

/** Cuts `text`'s span at `offsets`, in order, into spans like it. Each piece with the offset it started at. */
const cut = (text: Text, offsets: ReadonlyArray<number>): Array<{ text: Text; from: number }> => {
  const pieces = [{ text, from: 0 }]
  let span = text.parentElement!
  for (const offset of offsets) {
    const last = pieces.at(-1)!
    const rest = splitMarked(last.text, offset - last.from)
    const next = span.cloneNode(false) as HTMLElement
    delete next.dataset.mark
    // The cursor stays on the first piece.
    delete next.dataset.cursor
    next.append(rest)
    span.after(next)
    span = next
    pieces.push({ text: rest, from: offset })
  }
  return pieces
}

/**
 * Cuts each word's span where one of `ranges` starts or ends inside it, so the ranges cover whole spans. The
 * segmenter can join the end of one word to the start of the next, like the く of `光らせてく` and the だ after it.
 * The ranges keep covering the same characters. A word with a reading over it or in two styles stays whole.
 */
export const cutAtRanges = (ranges: ReadonlyArray<Range>) => {
  const points = pointsOf(ranges)
  const texts = new Set(
    points
      .filter(({ text, offset }) => offset > 0 && offset < text.length && isPlainWord(text))
      .map(({ text }) => text),
  )
  for (const text of texts) {
    const here = points.filter((point) => point.text === text)
    const offsets = [...new Set(here.map(({ offset }) => offset))]
      .filter((offset) => offset > 0 && offset < text.length)
      .sort((a, b) => a - b)
    const pieces = cut(text, offsets)
    // Every point in the text is set again, as moving a piece to its own span moves the points in it out of it.
    for (const { range, start, offset } of here) {
      // A start at a cut opens the piece after it, and an end there closes the piece before it.
      const piece = pieces.findLast(({ from }) => (start ? from <= offset : from < offset)) ?? pieces[0]!
      if (start) {
        range.setStart(piece.text, offset - piece.from)
      } else {
        range.setEnd(piece.text, offset - piece.from)
      }
    }
  }
}
