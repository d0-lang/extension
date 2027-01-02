/**
 * Marks written into the page's text, like the accent of `руки́`, and the text without them. Whatever reads the page
 * reads it as its author wrote it, so a mark never reaches a server, and offsets stay right once one is added.
 */

/** A letter with the marks that follow it. */
export const LETTER = /\P{M}\p{M}*|\p{M}+/gu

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

/** The author's letter, in the case the page's styles show `shown` in, like all capitals. */
const inCaseOf = (shown: string, { from, to }: MarkedLetter): string =>
  shown === to ? from : shown === shown.toUpperCase() ? from.toUpperCase() : from.toLowerCase()

/**
 * `selected`, the text the browser gives for a selection over `range`, without the marks written into it. It can differ
 * from the page's text in spaces and capitals, so a letter is found by which copy of it is marked. The others are the
 * author's.
 */
export const withoutMarks = (selected: string, range: Range): string => {
  let page = ""
  const marked = new Map<number, MarkedLetter>()
  for (const text of textsIn(range.commonAncestorContainer).filter((part) => range.intersectsNode(part))) {
    const start = text === range.startContainer ? range.startOffset : 0
    const end = text === range.endContainer ? range.endOffset : text.data.length
    for (const letter of markedLetters(text)) {
      const at = toPage(text, letter.at)
      if (at >= start && at < end) {
        marked.set(page.length + at - start, letter)
      }
    }
    page += text.data.slice(start, end)
  }
  if (marked.size === 0) {
    return selected
  }
  /** Says which copy each letter is, when called on them in order. */
  const counter = () => {
    const seen = new Map<string, number>()
    return (letter: string): string => {
      const shape = letter.toLowerCase()
      const copy = (seen.get(shape) ?? 0) + 1
      seen.set(shape, copy)
      return `${shape}${copy}`
    }
  }
  const copyInPage = counter()
  const copies = new Map<string, MarkedLetter>()
  for (const { 0: letter, index } of page.matchAll(LETTER)) {
    const copy = copyInPage(letter)
    const own = marked.get(index)
    if (own !== undefined) {
      copies.set(copy, own)
    }
  }
  const copyInSelected = counter()
  return selected.replace(LETTER, (shown) => {
    const own = copies.get(copyInSelected(shown))
    return own === undefined ? shown : inCaseOf(shown, own)
  })
}
