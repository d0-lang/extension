/** The marks looked-up words got in subtitles, written again when their cue comes back, as after a rewind. */
import { plainContent, plainData, textsIn } from "../page/marked"
import { indexIn, rangeIn, type TextRun } from "../page/text"
import { markWord } from "../page/word-marks"

/** By cue, then by where the word starts in it. */
const kept = new Map<string, Map<number, { word: string; marked: string }>>()

const keyOf = (cue: HTMLElement): string =>
  JSON.stringify([cue.closest<HTMLElement>("[lang]")?.lang, plainContent(cue)])

/** All the text of `cue`, also of the rows that are hidden once it is the cue before. */
const runOf = (cue: HTMLElement): TextRun => {
  let text = ""
  const nodes = textsIn(cue).map((node) => {
    const start = text.length
    text += plainData(node)
    return { node, start }
  })
  return { text, nodes }
}

/** Keeps `marked` for `word`, which `range` covers, or without it forgets what was kept. Nothing outside subtitles. */
export const keepMarks = (range: Range, word: string, marked: string | undefined) => {
  const cue = range.startContainer.parentElement?.closest<HTMLElement>("[data-cue]")
  if (cue == null) {
    return
  }
  const key = keyOf(cue)
  const words = kept.get(key) ?? new Map<number, { word: string; marked: string }>()
  const at = indexIn(runOf(cue), range.startContainer, range.startOffset)
  if (marked === undefined) {
    words.delete(at)
  } else {
    words.set(at, { word, marked })
  }
  kept.set(key, words)
}

/** Writes the marks kept for `cue` into it. It has to be in the page, for its font. */
export const showKeptMarks = (cue: HTMLElement) => {
  if (kept.size === 0) {
    return
  }
  for (const [at, { word, marked }] of kept.get(keyOf(cue)) ?? []) {
    const range = rangeIn(runOf(cue), at, at + word.length)
    if (range !== undefined) {
      markWord(range, word, marked)
    }
  }
}

export const forgetMarks = () => kept.clear()
