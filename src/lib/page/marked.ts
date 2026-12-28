/**
 * Marks written into the page's text, like the accent of `руки́`, and the text without them. Whatever reads the page
 * reads it as its author wrote it, so a mark never reaches a server, and offsets stay right once one is added.
 */

/** A letter written another way: `from` is at `at` of the author's text, and the page has `to` in its place. */
export type MarkedLetter = { at: number; from: string; to: string }

/** What was written into a text node, in order, and the node's text since. */
type Written = { data: string; letters: ReadonlyArray<MarkedLetter> }

const written = new WeakMap<Text, Written>()

/** The letters marked in `text`. None once the page has written it again. */
export const markedLetters = (text: Text): ReadonlyArray<MarkedLetter> => {
  const found = written.get(text)
  if (found !== undefined && found.data !== text.data) {
    written.delete(text)
    return []
  }
  return found?.letters ?? []
}

/** The text of `text` as its author wrote it. */
export const plainData = (text: Text): string => {
  let plain = ""
  let read = 0
  for (const { from, to, at } of markedLetters(text)) {
    const before = text.data.slice(read, read + at - plain.length)
    read += before.length + to.length
    plain += before + from
  }
  return plain + text.data.slice(read)
}

/** Where `offset` of the author's text is in the node. */
export const toPage = (text: Text, offset: number): number => {
  let added = 0
  for (const { at, from, to } of markedLetters(text)) {
    if (offset <= at) {
      break
    }
    if (offset < at + from.length) {
      return at + added + Math.min(offset - at, to.length)
    }
    added += to.length - from.length
  }
  return offset + added
}

/** Where `offset` of the node is in the author's text. Inside a marked letter it is the end of the letter. */
export const toPlain = (text: Text, offset: number): number => {
  let added = 0
  for (const { at, from, to } of markedLetters(text)) {
    if (offset <= at + added) {
      break
    }
    if (offset < at + added + to.length) {
      return at + from.length
    }
    added += to.length - from.length
  }
  return offset - added
}

/**
 * Puts `next` in place of the `length` characters at `at` of the node. Not in one step, which would take a range that
 * ends there, like the one a popover is open on, back to where it starts.
 */
const swap = (text: Text, at: number, length: number, next: string) => {
  text.insertData(at, next)
  text.deleteData(at + next.length, length)
}

const keep = (text: Text, letters: ReadonlyArray<MarkedLetter>) =>
  written.set(text, { data: text.data, letters: [...letters].sort((a, b) => a.at - b.at) })

const sameLetter = (a: MarkedLetter, b: MarkedLetter): boolean =>
  a.at === b.at && a.from === b.from && a.to === b.to

/**
 * Leaves exactly `letters` marked in the part `[start, end)` of the author's text. Ranges keep covering the same
 * letters.
 */
export const writeMarks = (text: Text, start: number, end: number, letters: ReadonlyArray<MarkedLetter>) => {
  const marked = markedLetters(text)
  const stale = marked.filter(
    (old) => old.at >= start && old.at < end && !letters.some((letter) => sameLetter(letter, old)),
  )
  for (const old of stale) {
    const at = toPage(text, old.at)
    const others = markedLetters(text).filter((letter) => letter !== old)
    swap(text, at, old.to.length, old.from)
    keep(text, others)
  }
  for (const letter of letters) {
    const others = markedLetters(text)
    if (!others.some((other) => sameLetter(other, letter))) {
      swap(text, toPage(text, letter.at), letter.from.length, letter.to)
      keep(text, [...others, letter])
    }
  }
}

/** `text.splitText(offset)`, with each half keeping its marks. */
export const splitMarked = (text: Text, offset: number): Text => {
  const letters = markedLetters(text)
  const cut = toPlain(text, offset)
  const rest = text.splitText(offset)
  keep(
    text,
    letters.filter(({ at }) => at < cut),
  )
  keep(
    rest,
    letters.filter(({ at }) => at >= cut).map((letter) => ({ ...letter, at: letter.at - cut })),
  )
  return rest
}

/** The text nodes under `root`, in order. */
export const textsIn = (root: Node): Array<Text> => {
  if (root instanceof Text) {
    return [root]
  }
  const walker = (root.ownerDocument ?? document).createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const texts: Array<Text> = []
  while (walker.nextNode()) {
    texts.push(walker.currentNode as Text)
  }
  return texts
}

/** `element.textContent` as its author wrote it. */
export const plainContent = (element: Element): string => textsIn(element).map(plainData).join("")

/** `range.toString()` as its author wrote it. */
export const plainText = (range: Range): string =>
  textsIn(range.commonAncestorContainer)
    .filter((text) => range.intersectsNode(text))
    .map((text) =>
      plainData(text).slice(
        text === range.startContainer ? toPlain(text, range.startOffset) : 0,
        text === range.endContainer ? toPlain(text, range.endOffset) : undefined,
      ),
    )
    .join("")

/** `selected`, the text the browser gives for a selection over `range`, without the marks written into it. */
export const withoutMarks = (selected: string, range: Range): string => {
  let read = 0
  let plain = ""
  const letters = textsIn(range.commonAncestorContainer)
    .filter((text) => range.intersectsNode(text))
    .flatMap((text) =>
      markedLetters(text).filter(
        ({ at }) =>
          (text !== range.startContainer || at >= toPlain(text, range.startOffset)) &&
          (text !== range.endContainer || at < toPlain(text, range.endOffset)),
      ),
    )
  for (const { from, to } of letters) {
    const at = selected.indexOf(to, read)
    if (at >= 0) {
      plain += selected.slice(read, at) + from
      read = at + to.length
    }
  }
  return plain + selected.slice(read)
}
