/** The marks looked-up words got in subtitles, written again when their cue comes back, as after a rewind. */
import { lettersOf, markWord } from "../page/word-marks"

/** Each cue looked up in, as it showed, by its text. */
const kept = new Map<string, string>()

/**
 * The same for a cue with and without marks, and however its lines are joined. Only marks apart from their letter
 * count as marks, so `мой` and `мои` stay two cues, and `ё`, which can be written for `е`.
 */
const keyOf = (cue: HTMLElement): string => {
  const text = cue.textContent.normalize("NFC").replace(/[\s\p{M}]/gu, "")
  return `${cue.closest<HTMLElement>("[lang]")?.lang} ${text.replaceAll("ё", "е").replaceAll("Ё", "Е")}`
}

/** Keeps the marks of the cue `range` is in. Nothing outside subtitles. */
export const keepMarks = (range: Range) => {
  const cue = range.startContainer.parentElement?.closest<HTMLElement>("[data-cue]")
  if (cue != null) {
    kept.set(keyOf(cue), cue.textContent.replace(/\s/gu, ""))
  }
}

/** Writes the marks kept for the cues in `root`. They have to be in the page, for their font. */
export const showKeptMarks = (root: HTMLElement) => {
  for (const cue of kept.size === 0 ? [] : root.querySelectorAll<HTMLElement>("[data-cue]")) {
    const marked = kept.get(keyOf(cue))
    if (marked !== undefined) {
      const range = document.createRange()
      range.selectNodeContents(cue)
      const letters = lettersOf(marked)
      const spaced = lettersOf(cue.textContent).map((letter) =>
        /\s/.test(letter) ? letter : (letters.shift() ?? ""),
      )
      markWord(range, cue.textContent, spaced.join(""))
    }
  }
}

export const forgetMarks = () => kept.clear()
